import { useCallback } from 'react';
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
import { useTripScopedSlice } from './useTripScopedSlice';

const EXPENSE_REALTIME_TABLES = ['expenses', 'expense_participants'] as const;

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
  const {
    items: expenses,
    isLoading,
    error,
    isMutating,
    refresh: refreshExpenses,
    runMutation,
    shouldRefreshAfterMutation,
  } = useTripScopedSlice<ExpenseWithParticipants>({
    tripId,
    canRead: canReadExpenses,
    topicPrefix: 'tripsplit-expenses',
    realtimeTables: EXPENSE_REALTIME_TABLES,
    concurrentMutationMessage:
      'Another expense update is already in progress. Please wait a moment.',
    loadErrorFallback: 'Unable to load trip expenses.',
    fetcher: fetchTripExpenses,
  });

  const addExpense = useCallback(
    async (input: CreateExpenseInput): Promise<string> => {
      return runMutation(async (targetTripId) => {
        const createdId = await createTripExpense(targetTripId, input);
        if (shouldRefreshAfterMutation(targetTripId)) {
          await refreshExpenses({ silent: true });
        }
        return createdId;
      });
    },
    [refreshExpenses, runMutation, shouldRefreshAfterMutation],
  );

  const editExpense = useCallback(
    async (expenseId: string, input: UpdateExpenseInput): Promise<string> => {
      return runMutation(async (targetTripId) => {
        const updatedId = await updateTripExpense(expenseId, input);
        if (shouldRefreshAfterMutation(targetTripId)) {
          await refreshExpenses({ silent: true });
        }
        return updatedId;
      });
    },
    [refreshExpenses, runMutation, shouldRefreshAfterMutation],
  );

  const removeExpense = useCallback(
    async (expenseId: string): Promise<void> => {
      await runMutation(async (targetTripId) => {
        await deleteTripExpense(targetTripId, expenseId);
        if (shouldRefreshAfterMutation(targetTripId)) {
          await refreshExpenses({ silent: true });
        }
      });
    },
    [refreshExpenses, runMutation, shouldRefreshAfterMutation],
  );

  return {
    expenses,
    isLoading,
    error,
    isMutating,
    refreshExpenses,
    addExpense,
    editExpense,
    removeExpense,
  };
}
