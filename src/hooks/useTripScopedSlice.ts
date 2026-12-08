import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  resolveVisibleTripSlice,
  TripScopedSyncController,
  type ScopedTripSlice,
} from '../lib/tripSyncState';

const REALTIME_DEBOUNCE_MS = 300;

export interface UseTripScopedSliceOptions<T> {
  tripId: string | null;
  canRead: boolean;
  topicPrefix: string;
  realtimeTables: readonly string[];
  concurrentMutationMessage: string;
  loadErrorFallback: string;
  fetcher: (tripId: string) => Promise<T[]>;
}

export interface UseTripScopedSliceResult<T> {
  items: T[];
  isLoading: boolean;
  error: string | null;
  isMutating: boolean;
  refresh: (options?: { silent?: boolean }) => Promise<void>;
  runMutation: <R>(action: (targetTripId: string) => Promise<R>) => Promise<R>;
  shouldRefreshAfterMutation: (targetTripId: string) => boolean;
}

export function useTripScopedSlice<T>({
  tripId,
  canRead,
  topicPrefix,
  realtimeTables,
  concurrentMutationMessage,
  loadErrorFallback,
  fetcher,
}: UseTripScopedSliceOptions<T>): UseTripScopedSliceResult<T> {
  const [slice, setSlice] = useState<ScopedTripSlice<T>>({
    tripId,
    items: [],
    isLoading: Boolean(tripId && canRead),
    error: null,
    mutatingTripId: null,
  });

  const syncRef = useRef<TripScopedSyncController | null>(null);
  if (!syncRef.current) {
    syncRef.current = new TripScopedSyncController(topicPrefix, concurrentMutationMessage);
  }
  syncRef.current.syncContext(tripId, canRead);

  const visible = resolveVisibleTripSlice(slice, tripId, canRead);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const tablesKey = realtimeTables.join(',');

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

  const refresh = useCallback(
    async (options?: { silent?: boolean }): Promise<void> => {
      const sync = syncRef.current;
      if (!sync) return;

      const requestedTripId = tripId;
      const requestedCanRead = canRead;
      const seq = sync.beginFetch(requestedTripId, requestedCanRead);

      if (seq === null) {
        if (
          (!requestedTripId || !requestedCanRead) &&
          sync.activeTripId === requestedTripId &&
          sync.canRead === requestedCanRead
        ) {
          clearDebounce();
          setSlice({
            tripId: requestedTripId,
            items: [],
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
          items: prev.tripId === requestedTripId ? prev.items : [],
          isLoading: true,
          error: null,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      } else {
        setSlice((prev) =>
          prev.tripId === requestedTripId
            ? { ...prev, error: null }
            : {
                tripId: requestedTripId,
                items: [],
                isLoading: false,
                error: null,
                mutatingTripId: null,
              },
        );
      }

      try {
        const fetched = await fetcherRef.current(requestedTripId as string);
        if (!sync.canApplyFetchResult(seq, requestedTripId as string)) {
          return;
        }
        setSlice((prev) => ({
          tripId: requestedTripId,
          items: fetched,
          isLoading: false,
          error: null,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      } catch (err) {
        if (!sync.canApplyFetchResult(seq, requestedTripId as string)) {
          return;
        }
        const message = err instanceof Error ? err.message : loadErrorFallback;
        setSlice((prev) => ({
          tripId: requestedTripId,
          items: prev.tripId === requestedTripId ? prev.items : [],
          isLoading: false,
          error: message,
          mutatingTripId: prev.tripId === requestedTripId ? prev.mutatingTripId : null,
        }));
      }
    },
    [tripId, canRead, clearDebounce, loadErrorFallback],
  );

  useEffect(() => {
    const sync = syncRef.current;
    if (!tripId || !canRead) {
      sync?.invalidateFetches();
      clearDebounce();
      setSlice({
        tripId,
        items: [],
        isLoading: false,
        error: null,
        mutatingTripId: null,
      });
      return;
    }

    setSlice({
      tripId,
      items: [],
      isLoading: true,
      error: null,
      mutatingTripId: null,
    });

    void refresh();

    return () => {
      clearDebounce();
      sync?.invalidateFetches();
    };
  }, [tripId, canRead, refresh, clearDebounce]);

  useEffect(() => {
    const sync = syncRef.current;
    if (!sync || !tripId || !canRead || !isSupabaseConfigured || !supabase) {
      return;
    }

    const client = supabase;
    const subscribedTripId = tripId;
    const { nonce, topic } = sync.beginSubscription(subscribedTripId);
    const tables = tablesKey.split(',').filter(Boolean);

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
          void refresh({ silent: true });
        }
      }, REALTIME_DEBOUNCE_MS);
    };

    let channel = client.channel(topic);
    for (const table of tables) {
      channel = channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `trip_id=eq.${subscribedTripId}`,
        },
        scheduleRefresh,
      );
    }
    channel.subscribe();

    return () => {
      sync.endSubscription(nonce);
      clearDebounce();
      void client.removeChannel(channel);
    };
  }, [tripId, canRead, tablesKey, refresh, clearDebounce]);

  const runMutation = useCallback(
    async <R,>(action: (targetTripId: string) => Promise<R>): Promise<R> => {
      const sync = syncRef.current;
      if (!sync) {
        throw new Error('Trip workspace state is not initialized.');
      }
      const capturedTripId = tripId;
      const capturedCanRead = canRead;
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
            prev.mutatingTripId === capturedTripId ? { ...prev, mutatingTripId: null } : prev,
          );
        }
      }
    },
    [tripId, canRead],
  );

  const shouldRefreshAfterMutation = useCallback(
    (targetTripId: string) => Boolean(syncRef.current?.shouldRefreshAfterMutation(targetTripId)),
    [],
  );

  return {
    items: visible.items,
    isLoading: visible.isLoading,
    error: visible.error,
    isMutating: visible.isMutating,
    refresh,
    runMutation,
    shouldRefreshAfterMutation,
  };
}
