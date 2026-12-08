import { useCallback } from 'react';
import {
  createTripSettlement,
  fetchTripSettlements,
  reverseTripSettlement,
  updateTripSettlementStatus,
} from '../services/settlementsService';
import type { CreateSettlementInput, SettlementRecord } from '../types/trip';
import { useTripScopedSlice } from './useTripScopedSlice';

const SETTLEMENT_REALTIME_TABLES = ['settlements'] as const;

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
  const {
    items: settlements,
    isLoading,
    error,
    isMutating,
    refresh: refreshSettlements,
    runMutation,
    shouldRefreshAfterMutation,
  } = useTripScopedSlice<SettlementRecord>({
    tripId,
    canRead: canReadSettlements,
    topicPrefix: 'tripsplit-settlements',
    realtimeTables: SETTLEMENT_REALTIME_TABLES,
    concurrentMutationMessage:
      'Another settlement update is already in progress. Please wait a moment.',
    loadErrorFallback: 'Unable to load settlements.',
    fetcher: fetchTripSettlements,
  });

  const recordSettlement = useCallback(
    async (input: CreateSettlementInput): Promise<string> => {
      return runMutation(async (targetTripId) => {
        const activeCurrency = currency ?? 'INR';
        const id = await createTripSettlement(targetTripId, userId, activeCurrency, input);
        if (shouldRefreshAfterMutation(targetTripId)) {
          await refreshSettlements({ silent: true });
        }
        return id;
      });
    },
    [currency, userId, runMutation, refreshSettlements, shouldRefreshAfterMutation],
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
        if (shouldRefreshAfterMutation(targetTripId)) {
          await refreshSettlements({ silent: true });
        }
      });
    },
    [runMutation, refreshSettlements, shouldRefreshAfterMutation],
  );

  const reverseSettlement = useCallback(
    async (original: SettlementRecord): Promise<string> => {
      return runMutation(async (targetTripId) => {
        const id = await reverseTripSettlement(targetTripId, userId, original);
        if (shouldRefreshAfterMutation(targetTripId)) {
          await refreshSettlements({ silent: true });
        }
        return id;
      });
    },
    [userId, runMutation, refreshSettlements, shouldRefreshAfterMutation],
  );

  return {
    settlements,
    isLoading,
    error,
    isMutating,
    refreshSettlements,
    recordSettlement,
    updateSettlementStatus,
    reverseSettlement,
  };
}
