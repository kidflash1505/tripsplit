import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExpenseSyncController,
  resolveVisibleExpenseState,
  type ScopedExpenseSlice,
} from '../lib/expenseSyncState';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  createTripSettlement,
  fetchTripSettlements,
  reverseTripSettlement,
  updateTripSettlementStatus,
} from '../services/settlementsService';
import type {
  CreateSettlementInput,
  SettlementRecord,
} from '../types/trip';

const REALTIME_DEBOUNCE_MS = 300;

export interface UseTripSettlementsParams {
  tripId: string | null;
  currency: string | null;
  userId: string;
  canReadSettlements: boolean;
}

export interface UseTripSettlementsResult {
  settlements: SettlementRecord[];
  isLoading: boolean;
  error: string | null;
  isMutating: boolean;
  refreshSettlements: (options?: { silent?: boolean }) => Promise<void>;
  recordSettlement: (input: CreateSettlementInput) => Promise<string>;
  updateSettlementStatus: (
    settlementId: string,
    nextStatus: 'settled' | 'cancelled',
    paymentMethod?: string,
    paymentReference?: string,
  ) => Promise<void>;
  reverseSettlement: (original: SettlementRecord) => Promise<string>;
}

export function useTripSettlements({
  tripId,
  currency,
  userId,
  canReadSettlements,
}: UseTripSettlementsParams): UseTripSettlementsResult {
  const [slice, setSlice] = useState<ScopedExpenseSlice<SettlementRecord>>({
    tripId,
    expenses: [],
    isLoading: Boolean(tripId && canReadSettlements),
    error: null,
    mutatingTripId: null,
  });

  const syncRef = useRef<ExpenseSyncController | null>(null);
  if (!syncRef.current) {
    syncRef.current = new ExpenseSyncController();
  }
  syncRef.current.syncContext(tripId, canReadSettlements);

  const visible = resolveVisibleExpenseState(slice, tripId, canReadSettlements);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const sync = syncRef.current;
    sync?.setMounted(true);
    return () => {
      sync?.setMounted(false);
      clearDebounce();
    };
  }, [clearDebounce]);

  const refreshSettlements = useCallback(
    async (options?: { silent?: boolean }): Promise<void> => {
      const sync = syncRef.current;
      if (!sync) return;

      const requestedTripId = tripId;
      const requestedCanRead = canReadSettlements;
      const seq = sync.beginFetch(requestedTripId, requestedCanRead);

      if (seq === null) {
        if (
          (!requestedTripId || !requestedCanRead) &&
          sync.activeTripId === requestedTripId &&
          sync.canReadExpenses === requestedCanRead
        ) {
          clearDebounce();
          setSlice({
            tripId: requestedTripId,
            expenses: [],
            isLoading: false,
            error: null,
            mutatingTripId: null,
          });
        }
        return;
      }

      clearDebounce();
      if (!options?.silent) {
        setSlice((prev) => ({
          tripId: requestedTripId,
          expenses: prev.tripId === requestedTripId ? prev.expenses : [],
          isLoading: true,
          error: null,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      }

      try {
        const fetched = await fetchTripSettlements(requestedTripId as string);
        if (!sync.canApplyFetchResult(seq, requestedTripId as string)) {
          return;
        }
        setSlice((prev) => ({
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
        const message = err instanceof Error ? err.message : 'Unable to load settlements.';
        setSlice((prev) => ({
          tripId: requestedTripId,
          expenses: prev.tripId === requestedTripId ? prev.expenses : [],
          isLoading: false,
          error: message,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      }
    },
    [tripId, canReadSettlements, clearDebounce],
  );

  useEffect(() => {
    const sync = syncRef.current;
    if (!tripId || !canReadSettlements) {
      sync?.invalidateFetches();
      clearDebounce();
      setSlice({
        tripId,
        expenses: [],
        isLoading: false,
        error: null,
        mutatingTripId: null,
      });
      return;
    }

    setSlice({
      tripId,
      expenses: [],
      isLoading: true,
      error: null,
      mutatingTripId: null,
    });

    void refreshSettlements();

    return () => {
      clearDebounce();
      sync?.invalidateFetches();
    };
  }, [tripId, canReadSettlements, refreshSettlements, clearDebounce]);

  useEffect(() => {
    const sync = syncRef.current;
    if (!sync || !tripId || !canReadSettlements || !isSupabaseConfigured || !supabase) {
      return;
    }

    const client = supabase;
    const subscribedTripId = tripId;
    const { nonce } = sync.beginSubscription(subscribedTripId);
    const channelTopic = `tripsplit-settlements-${subscribedTripId}-${nonce}`;

    const scheduleRefresh = () => {
      if (!sync.isSubscriptionCurrent(nonce, subscribedTripId)) {
        return;
      }
      clearDebounce();
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        if (
          sync.isSubscriptionCurrent(nonce, subscribedTripId) &&
          sync.shouldRefreshAfterMutation(subscribedTripId)
        ) {
          void refreshSettlements({ silent: true });
        }
      }, REALTIME_DEBOUNCE_MS);
    };

    const channel = client
      .channel(channelTopic)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'settlements',
          filter: `trip_id=eq.${subscribedTripId}`,
        },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      sync.endSubscription(nonce);
      clearDebounce();
      void client.removeChannel(channel);
    };
  }, [tripId, canReadSettlements, refreshSettlements, clearDebounce]);

  const runMutation = useCallback(
    async <T,>(action: (targetTripId: string) => Promise<T>): Promise<T> => {
      const sync = syncRef.current;
      if (!sync) {
        throw new Error('Settlements state is not initialized.');
      }
      const capturedTripId = tripId;
      const capturedCanRead = canReadSettlements;
      const token = sync.beginMutation(capturedTripId, capturedCanRead);

      setSlice((prev) => ({
        ...prev,
        tripId: prev.tripId === capturedTripId ? prev.tripId : capturedTripId,
        mutatingTripId: capturedTripId,
      }));
      try {
        return await action(capturedTripId as string);
      } finally {
        if (sync.finishMutation(token)) {
          setSlice((prev) =>
            prev.mutatingTripId === capturedTripId
              ? { ...prev, mutatingTripId: null }
              : prev,
          );
        }
      }
    },
    [tripId, canReadSettlements],
  );

  const recordSettlement = useCallback(
    async (input: CreateSettlementInput): Promise<string> => {
      return runMutation(async (targetTripId) => {
        const activeCurrency = currency ?? 'INR';
        const id = await createTripSettlement(targetTripId, userId, activeCurrency, input);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshSettlements({ silent: true });
        }
        return id;
      });
    },
    [currency, userId, runMutation, refreshSettlements],
  );

  const updateSettlementStatus = useCallback(
    async (
      settlementId: string,
      nextStatus: 'settled' | 'cancelled',
      paymentMethod?: string,
      paymentReference?: string,
    ): Promise<void> => {
      await runMutation(async (targetTripId) => {
        await updateTripSettlementStatus(
          settlementId,
          nextStatus,
          paymentMethod,
          paymentReference,
        );
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshSettlements({ silent: true });
        }
      });
    },
    [runMutation, refreshSettlements],
  );

  const reverseSettlement = useCallback(
    async (original: SettlementRecord): Promise<string> => {
      return runMutation(async (targetTripId) => {
        const id = await reverseTripSettlement(targetTripId, userId, original);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshSettlements({ silent: true });
        }
        return id;
      });
    },
    [userId, runMutation, refreshSettlements],
  );

  return {
    settlements: visible.expenses,
    isLoading: visible.isLoading,
    error: visible.error,
    isMutating: visible.isMutating,
    refreshSettlements,
    recordSettlement,
    updateSettlementStatus,
    reverseSettlement,
  };
}
