import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExpenseSyncController,
  resolveVisibleExpenseState,
  type ScopedExpenseSlice,
} from '../lib/expenseSyncState';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  createTripExpense,
  deleteTripExpense,
  fetchTripExpenses,
  updateTripExpense,
} from '../services/expensesService';
import type {
  CreateExpenseInput,
  ExpenseWithParticipants,
  UpdateExpenseInput,
} from '../types/trip';

const REALTIME_DEBOUNCE_MS = 300;

export interface UseTripExpensesParams {
  tripId: string | null;
  canReadExpenses: boolean;
}

export interface UseTripExpensesResult {
  expenses: ExpenseWithParticipants[];
  isLoading: boolean;
  error: string | null;
  isMutating: boolean;
  refreshExpenses: (options?: { silent?: boolean }) => Promise<void>;
  addExpense: (input: CreateExpenseInput) => Promise<string>;
  editExpense: (expenseId: string, input: UpdateExpenseInput) => Promise<string>;
  removeExpense: (expenseId: string) => Promise<void>;
}

export function useTripExpenses({
  tripId,
  canReadExpenses,
}: UseTripExpensesParams): UseTripExpensesResult {
  const [expenseState, setExpenseState] = useState<ScopedExpenseSlice<ExpenseWithParticipants>>({
    tripId,
    expenses: [],
    isLoading: Boolean(tripId && canReadExpenses),
    error: null,
    mutatingTripId: null,
  });

  const syncRef = useRef<ExpenseSyncController | null>(null);
  if (!syncRef.current) {
    syncRef.current = new ExpenseSyncController();
  }
  syncRef.current.syncContext(tripId, canReadExpenses);

  const visibleState = resolveVisibleExpenseState(expenseState, tripId, canReadExpenses);
  const realtimeDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearRealtimeDebounce = useCallback(() => {
    if (realtimeDebounceTimerRef.current !== null) {
      clearTimeout(realtimeDebounceTimerRef.current);
      realtimeDebounceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const sync = syncRef.current;
    sync?.setMounted(true);
    return () => {
      sync?.setMounted(false);
      clearRealtimeDebounce();
    };
  }, [clearRealtimeDebounce]);

  const refreshExpenses = useCallback(
    async (options?: { silent?: boolean }): Promise<void> => {
      const sync = syncRef.current;
      if (!sync) return;

      const requestedTripId = tripId;
      const requestedCanRead = canReadExpenses;
      const seq = sync.beginFetch(requestedTripId, requestedCanRead);

      if (seq === null) {
        if (
          (!requestedTripId || !requestedCanRead) &&
          sync.activeTripId === requestedTripId &&
          sync.canReadExpenses === requestedCanRead
        ) {
          clearRealtimeDebounce();
          setExpenseState({
            tripId: requestedTripId,
            expenses: [],
            isLoading: false,
            error: null,
            mutatingTripId: null,
          });
        }
        return;
      }

      clearRealtimeDebounce();
      if (!options?.silent) {
        setExpenseState((prev) => ({
          tripId: requestedTripId,
          expenses: prev.tripId === requestedTripId ? prev.expenses : [],
          isLoading: true,
          error: null,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      } else {
        setExpenseState((prev) =>
          prev.tripId === requestedTripId
            ? { ...prev, error: null }
            : {
                tripId: requestedTripId,
                expenses: [],
                isLoading: false,
                error: null,
                mutatingTripId: null,
              },
        );
      }

      try {
        const fetched = await fetchTripExpenses(requestedTripId as string);
        if (!sync.canApplyFetchResult(seq, requestedTripId as string)) {
          return;
        }
        setExpenseState((prev) => ({
          tripId: requestedTripId,
          expenses: fetched,
          isLoading: false,
          error: null,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      } catch (err) {
        if (!sync.canApplyFetchResult(seq, requestedTripId as string)) {
          return;
        }
        const message = err instanceof Error ? err.message : 'Unable to load trip expenses.';
        setExpenseState((prev) => ({
          tripId: requestedTripId,
          expenses: prev.tripId === requestedTripId ? prev.expenses : [],
          isLoading: false,
          error: message,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      }
    },
    [tripId, canReadExpenses, clearRealtimeDebounce],
  );

  useEffect(() => {
    const sync = syncRef.current;

    if (!tripId || !canReadExpenses) {
      sync?.invalidateFetches();
      clearRealtimeDebounce();
      setExpenseState({
        tripId,
        expenses: [],
        isLoading: false,
        error: null,
        mutatingTripId: null,
      });
      return;
    }

    setExpenseState({
      tripId,
      expenses: [],
      isLoading: true,
      error: null,
      mutatingTripId: null,
    });

    void refreshExpenses();

    return () => {
      clearRealtimeDebounce();
      sync?.invalidateFetches();
    };
  }, [tripId, canReadExpenses, refreshExpenses, clearRealtimeDebounce]);

  useEffect(() => {
    const sync = syncRef.current;
    if (!sync || !tripId || !canReadExpenses || !isSupabaseConfigured || !supabase) {
      return;
    }

    const client = supabase;
    const subscribedTripId = tripId;
    const { nonce, topic } = sync.beginSubscription(subscribedTripId);

    const scheduleExpensesRefresh = () => {
      if (!sync.isSubscriptionCurrent(nonce, subscribedTripId)) {
        return;
      }
      clearRealtimeDebounce();
      realtimeDebounceTimerRef.current = setTimeout(() => {
        realtimeDebounceTimerRef.current = null;
        if (
          sync.isSubscriptionCurrent(nonce, subscribedTripId) &&
          sync.shouldRefreshAfterMutation(subscribedTripId)
        ) {
          void refreshExpenses({ silent: true });
        }
      }, REALTIME_DEBOUNCE_MS);
    };

    const expenseChannel = client
      .channel(topic)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'expenses',
          filter: `trip_id=eq.${subscribedTripId}`,
        },
        scheduleExpensesRefresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'expense_participants',
          filter: `trip_id=eq.${subscribedTripId}`,
        },
        scheduleExpensesRefresh,
      )
      .subscribe();

    return () => {
      sync.endSubscription(nonce);
      clearRealtimeDebounce();
      void client.removeChannel(expenseChannel);
    };
  }, [tripId, canReadExpenses, refreshExpenses, clearRealtimeDebounce]);

  const runExpenseMutation = useCallback(
    async <T,>(action: (targetTripId: string) => Promise<T>): Promise<T> => {
      const sync = syncRef.current;
      if (!sync) {
        throw new Error('Expense workspace is not initialized.');
      }
      const capturedTripId = tripId;
      const capturedCanRead = canReadExpenses;
      const token = sync.beginMutation(capturedTripId, capturedCanRead);

      setExpenseState((prev) => ({
        ...prev,
        tripId: prev.tripId === capturedTripId ? prev.tripId : capturedTripId,
        mutatingTripId: capturedTripId,
      }));
      try {
        return await action(capturedTripId as string);
      } finally {
        if (sync.finishMutation(token)) {
          setExpenseState((prev) =>
            prev.mutatingTripId === capturedTripId ? { ...prev, mutatingTripId: null } : prev,
          );
        }
      }
    },
    [tripId, canReadExpenses],
  );

  const addExpense = useCallback(
    async (input: CreateExpenseInput): Promise<string> => {
      return runExpenseMutation(async (targetTripId) => {
        const createdId = await createTripExpense(targetTripId, input);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshExpenses({ silent: true });
        }
        return createdId;
      });
    },
    [refreshExpenses, runExpenseMutation],
  );

  const editExpense = useCallback(
    async (expenseId: string, input: UpdateExpenseInput): Promise<string> => {
      return runExpenseMutation(async (targetTripId) => {
        const updatedId = await updateTripExpense(expenseId, input);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshExpenses({ silent: true });
        }
        return updatedId;
      });
    },
    [refreshExpenses, runExpenseMutation],
  );

  const removeExpense = useCallback(
    async (expenseId: string): Promise<void> => {
      await runExpenseMutation(async (targetTripId) => {
        await deleteTripExpense(targetTripId, expenseId);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshExpenses({ silent: true });
        }
      });
    },
    [refreshExpenses, runExpenseMutation],
  );

  return {
    expenses: visibleState.expenses,
    isLoading: visibleState.isLoading,
    error: visibleState.error,
    isMutating: visibleState.isMutating,
    refreshExpenses,
    addExpense,
    editExpense,
    removeExpense,
  };
}
