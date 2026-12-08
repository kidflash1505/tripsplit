import { useCallback, useEffect, useRef, useState } from 'react';
import { RouteSyncController } from '../lib/routeSyncState';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  createTripStop,
  deleteTripLeg,
  deleteTripStop,
  fetchTripRoute,
  reorderTripStops,
  updateTripStop,
  upsertTripLeg,
} from '../services/routeService';
import type {
  CreateTripStopInput,
  TripLeg,
  TripStop,
  UpdateTripStopInput,
  UpsertTripLegInput,
} from '../types/trip';

const REALTIME_DEBOUNCE_MS = 300;

export interface UseTripRouteParams {
  tripId: string | null;
  canReadRoute: boolean;
  userId: string;
  onMembersMaybeChanged?: () => Promise<unknown>;
}

export interface UseTripRouteResult {
  stops: TripStop[];
  legs: TripLeg[];
  isLoading: boolean;
  error: string | null;
  isMutating: boolean;
  refreshRoute: (options?: { silent?: boolean }) => Promise<void>;
  addStop: (input: CreateTripStopInput) => Promise<string>;
  editStop: (stopId: string, input: UpdateTripStopInput) => Promise<void>;
  removeStop: (stopId: string) => Promise<{ reindexed: boolean }>;
  reorderStops: (orderedStopIds: string[]) => Promise<void>;
  saveLeg: (input: UpsertTripLegInput, existingLegId?: string | null) => Promise<string>;
  removeLeg: (legId: string) => Promise<void>;
}

interface ScopedRouteState {
  tripId: string | null;
  stops: TripStop[];
  legs: TripLeg[];
}

export function useTripRoute({
  tripId,
  canReadRoute,
  userId,
  onMembersMaybeChanged,
}: UseTripRouteParams): UseTripRouteResult {
  const [routeState, setRouteState] = useState<ScopedRouteState>({
    tripId,
    stops: [],
    legs: [],
  });
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(tripId && canReadRoute));
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState<boolean>(false);

  const syncRef = useRef<RouteSyncController | null>(null);
  if (!syncRef.current) {
    syncRef.current = new RouteSyncController();
  }
  syncRef.current.syncContext(tripId, canReadRoute);

  const visibleStops =
    canReadRoute && tripId && routeState.tripId === tripId ? routeState.stops : [];
  const visibleLegs =
    canReadRoute && tripId && routeState.tripId === tripId ? routeState.legs : [];

  const stopsRef = useRef<TripStop[]>(visibleStops);
  stopsRef.current = visibleStops;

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

  const refreshRoute = useCallback(
    async (options?: { silent?: boolean }): Promise<void> => {
      const sync = syncRef.current;
      if (!sync) return;

      const requestedTripId = tripId;
      const requestedCanRead = canReadRoute;
      const seq = sync.beginFetch(requestedTripId, requestedCanRead);

      if (seq === null) {
        if (
          (!requestedTripId || !requestedCanRead) &&
          sync.activeTripId === requestedTripId &&
          sync.canReadRoute === requestedCanRead
        ) {
          clearRealtimeDebounce();
          setRouteState({ tripId: requestedTripId, stops: [], legs: [] });
          setError(null);
          setIsLoading(false);
        }
        return;
      }

      clearRealtimeDebounce();
      if (!options?.silent) {
        setIsLoading(true);
      }
      setError(null);

      try {
        const routeData = await fetchTripRoute(requestedTripId as string);
        if (!sync.canApplyFetchResult(seq, requestedTripId as string)) {
          return;
        }
        setRouteState({
          tripId: requestedTripId,
          stops: routeData.stops,
          legs: routeData.legs,
        });
      } catch (err) {
        if (!sync.canApplyFetchResult(seq, requestedTripId as string)) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Unable to load route itinerary.');
      } finally {
        if (sync.canApplyFetchResult(seq, requestedTripId as string)) {
          setIsLoading(false);
        }
      }
    },
    [tripId, canReadRoute, clearRealtimeDebounce],
  );

  useEffect(() => {
    const sync = syncRef.current;
    setRouteState({ tripId, stops: [], legs: [] });
    setError(null);
    setIsMutating(false);

    if (!tripId || !canReadRoute) {
      sync?.invalidateFetches();
      setIsLoading(false);
      return;
    }

    void refreshRoute();

    return () => {
      clearRealtimeDebounce();
      sync?.invalidateFetches();
    };
  }, [tripId, canReadRoute, refreshRoute, clearRealtimeDebounce]);

  useEffect(() => {
    const sync = syncRef.current;
    if (!sync || !tripId || !canReadRoute || !isSupabaseConfigured || !supabase) {
      return;
    }

    const client = supabase;
    const subscribedTripId = tripId;
    const { nonce, topic } = sync.beginSubscription(subscribedTripId);

    const scheduleRouteRefresh = () => {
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
          void refreshRoute({ silent: true });
        }
      }, REALTIME_DEBOUNCE_MS);
    };

    const routeChannel = client
      .channel(topic)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trip_stops',
          filter: `trip_id=eq.${subscribedTripId}`,
        },
        scheduleRouteRefresh,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trip_legs',
          filter: `trip_id=eq.${subscribedTripId}`,
        },
        scheduleRouteRefresh,
      )
      .subscribe();

    return () => {
      sync.endSubscription(nonce);
      clearRealtimeDebounce();
      void client.removeChannel(routeChannel);
    };
  }, [tripId, canReadRoute, refreshRoute, clearRealtimeDebounce]);

  const runRouteMutation = useCallback(
    async <T,>(
      action: (targetTripId: string, currentStops: TripStop[]) => Promise<T>,
    ): Promise<T> => {
      const sync = syncRef.current;
      if (!sync) {
        throw new Error('Route workspace is not initialized.');
      }
      const capturedTripId = tripId;
      const capturedCanRead = canReadRoute;
      const capturedStops = stopsRef.current;
      const token = sync.beginMutation(capturedTripId, capturedCanRead);

      setIsMutating(true);
      try {
        return await action(capturedTripId as string, capturedStops);
      } finally {
        if (sync.finishMutation(token)) {
          setIsMutating(false);
        }
      }
    },
    [tripId, canReadRoute],
  );

  const addStop = useCallback(
    async (input: CreateTripStopInput): Promise<string> => {
      return runRouteMutation(async (targetTripId, currentStops) => {
        const createdId = await createTripStop(targetTripId, userId, input, currentStops);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshRoute({ silent: true });
        }
        return createdId;
      });
    },
    [userId, refreshRoute, runRouteMutation],
  );

  const editStop = useCallback(
    async (stopId: string, input: UpdateTripStopInput): Promise<void> => {
      await runRouteMutation(async (targetTripId, currentStops) => {
        await updateTripStop(targetTripId, stopId, input, currentStops);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshRoute({ silent: true });
        }
      });
    },
    [refreshRoute, runRouteMutation],
  );

  const removeStop = useCallback(
    async (stopId: string): Promise<{ reindexed: boolean }> => {
      return runRouteMutation(async (targetTripId) => {
        const result = await deleteTripStop(targetTripId, stopId);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await Promise.all([
            refreshRoute({ silent: true }),
            onMembersMaybeChanged ? onMembersMaybeChanged() : Promise.resolve(),
          ]);
        }
        return result;
      });
    },
    [refreshRoute, onMembersMaybeChanged, runRouteMutation],
  );

  const reorderStops = useCallback(
    async (orderedStopIds: string[]): Promise<void> => {
      await runRouteMutation(async (targetTripId) => {
        await reorderTripStops(targetTripId, orderedStopIds);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshRoute({ silent: true });
        }
      });
    },
    [refreshRoute, runRouteMutation],
  );

  const saveLeg = useCallback(
    async (input: UpsertTripLegInput, existingLegId?: string | null): Promise<string> => {
      return runRouteMutation(async (targetTripId, currentStops) => {
        const legId = await upsertTripLeg(
          targetTripId,
          input,
          existingLegId ?? null,
          currentStops,
        );
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshRoute({ silent: true });
        }
        return legId;
      });
    },
    [refreshRoute, runRouteMutation],
  );

  const removeLeg = useCallback(
    async (legId: string): Promise<void> => {
      await runRouteMutation(async (targetTripId) => {
        await deleteTripLeg(targetTripId, legId);
        if (syncRef.current?.shouldRefreshAfterMutation(targetTripId)) {
          await refreshRoute({ silent: true });
        }
      });
    },
    [refreshRoute, runRouteMutation],
  );

  return {
    stops: visibleStops,
    legs: visibleLegs,
    isLoading,
    error,
    isMutating,
    refreshRoute,
    addStop,
    editStop,
    removeStop,
    reorderStops,
    saveLeg,
    removeLeg,
  };
}
