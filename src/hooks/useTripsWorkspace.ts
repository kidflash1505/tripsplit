import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchCurrentUserProfile, updateCurrentUserProfile } from '../services/profileService';
import {
  createTrip,
  fetchUserTripsWithMembers,
  updateTrip,
  updateTripStatus,
} from '../services/tripsService';
import type {
  CreateTripInput,
  Profile,
  Trip,
  TripStatus,
  UpdateProfileInput,
  UpdateTripInput,
} from '../types/trip';

const ACTIVE_TRIP_STORAGE_PREFIX = 'tripsplit:active-trip:';
const REALTIME_DEBOUNCE_MS = 300;

function readStoredActiveTripId(userId: string): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(`${ACTIVE_TRIP_STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

function writeStoredActiveTripId(userId: string, tripId: string | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const key = `${ACTIVE_TRIP_STORAGE_PREFIX}${userId}`;
    if (tripId) {
      window.localStorage.setItem(key, tripId);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function resolveNextActiveTripId(
  fetchedTrips: Trip[],
  userId: string,
  preferredTripId: string | null,
): string | null {
  if (fetchedTrips.length === 0) {
    return null;
  }

  if (preferredTripId && fetchedTrips.some((trip) => trip.id === preferredTripId)) {
    return preferredTripId;
  }

  const storedTripId = readStoredActiveTripId(userId);
  if (storedTripId && fetchedTrips.some((trip) => trip.id === storedTripId)) {
    return storedTripId;
  }

  const firstActiveTrip = fetchedTrips.find(
    (trip) => trip.currentUserMembershipStatus === 'active' || trip.ownerId === userId,
  );
  return firstActiveTrip?.id ?? fetchedTrips[0].id;
}

export interface UseTripsWorkspaceResult {
  profile: Profile | null;
  isProfileLoading: boolean;
  profileError: string | null;
  trips: Trip[];
  isTripsLoading: boolean;
  tripsError: string | null;
  activeTripId: string | null;
  activeTrip: Trip | null;
  selectTrip: (tripId: string) => void;
  refreshProfile: () => Promise<void>;
  refreshTrips: (options?: { selectTripId?: string; silent?: boolean }) => Promise<Trip[]>;
  retryAll: () => Promise<void>;
  createNewTrip: (input: CreateTripInput) => Promise<Trip | null>;
  editTrip: (tripId: string, input: UpdateTripInput) => Promise<Trip | null>;
  setTripStatus: (tripId: string, status: TripStatus) => Promise<Trip | null>;
  updateProfile: (input: UpdateProfileInput) => Promise<Profile>;
}

export function useTripsWorkspace(user: User): UseTripsWorkspaceResult {
  const userId = user.id;

  const userEmailRef = useRef<string | undefined>(user.email ?? undefined);
  userEmailRef.current = user.email ?? undefined;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState<boolean>(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [trips, setTrips] = useState<Trip[]>([]);
  const [isTripsLoading, setIsTripsLoading] = useState<boolean>(true);
  const [tripsError, setTripsError] = useState<string | null>(null);

  const [activeTripId, setActiveTripId] = useState<string | null>(() =>
    readStoredActiveTripId(userId),
  );

  const activeTripIdRef = useRef<string | null>(activeTripId);
  activeTripIdRef.current = activeTripId;

  const isMountedRef = useRef<boolean>(true);
  const profileReqSeqRef = useRef<number>(0);
  const tripsReqSeqRef = useRef<number>(0);
  const realtimeDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearRealtimeDebounce = useCallback(() => {
    if (realtimeDebounceTimerRef.current !== null) {
      clearTimeout(realtimeDebounceTimerRef.current);
      realtimeDebounceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearRealtimeDebounce();
    };
  }, [clearRealtimeDebounce]);

  const selectTrip = useCallback(
    (tripId: string) => {
      setActiveTripId(tripId);
      activeTripIdRef.current = tripId;
      writeStoredActiveTripId(userId, tripId);
    },
    [userId],
  );

  const refreshProfile = useCallback(async (): Promise<void> => {
    const seq = ++profileReqSeqRef.current;
    setIsProfileLoading(true);
    setProfileError(null);

    try {
      const loadedProfile = await fetchCurrentUserProfile(userId);
      if (!isMountedRef.current || seq !== profileReqSeqRef.current) {
        return;
      }
      setProfile(loadedProfile);
    } catch (err) {
      if (!isMountedRef.current || seq !== profileReqSeqRef.current) {
        return;
      }
      setProfileError(err instanceof Error ? err.message : 'Failed to load profile.');
    } finally {
      if (isMountedRef.current && seq === profileReqSeqRef.current) {
        setIsProfileLoading(false);
      }
    }
  }, [userId]);

  const refreshTrips = useCallback(
    async (options?: { selectTripId?: string; silent?: boolean }): Promise<Trip[]> => {
      clearRealtimeDebounce();
      const seq = ++tripsReqSeqRef.current;
      if (!options?.silent) {
        setIsTripsLoading(true);
      }
      setTripsError(null);

      try {
        const fetchedTrips = await fetchUserTripsWithMembers(userId, userEmailRef.current);
        if (!isMountedRef.current || seq !== tripsReqSeqRef.current) {
          return fetchedTrips;
        }

        const nextActiveId = resolveNextActiveTripId(
          fetchedTrips,
          userId,
          options?.selectTripId ?? activeTripIdRef.current,
        );

        setTrips(fetchedTrips);
        setActiveTripId(nextActiveId);
        activeTripIdRef.current = nextActiveId;
        writeStoredActiveTripId(userId, nextActiveId);
        return fetchedTrips;
      } catch (err) {
        if (!isMountedRef.current || seq !== tripsReqSeqRef.current) {
          return [];
        }
        setTripsError(err instanceof Error ? err.message : 'Failed to load trips.');
        return [];
      } finally {
        if (isMountedRef.current && seq === tripsReqSeqRef.current) {
          setIsTripsLoading(false);
        }
      }
    },
    [userId, clearRealtimeDebounce],
  );

  const retryAll = useCallback(async (): Promise<void> => {
    await Promise.all([refreshProfile(), refreshTrips()]);
  }, [refreshProfile, refreshTrips]);

  useEffect(() => {
    setProfile(null);
    setTrips([]);
    const stored = readStoredActiveTripId(userId);
    setActiveTripId(stored);
    activeTripIdRef.current = stored;

    void refreshProfile();
    void refreshTrips();

    return () => {
      clearRealtimeDebounce();
      profileReqSeqRef.current += 1;
      tripsReqSeqRef.current += 1;
    };
  }, [userId, refreshProfile, refreshTrips, clearRealtimeDebounce]);

  // Single debounced Realtime channel for RLS-scoped trip and membership changes.
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    const client = supabase;

    const scheduleTripsRefresh = () => {
      clearRealtimeDebounce();
      realtimeDebounceTimerRef.current = setTimeout(() => {
        realtimeDebounceTimerRef.current = null;
        if (isMountedRef.current) {
          void refreshTrips({ silent: true });
        }
      }, REALTIME_DEBOUNCE_MS);
    };

    const workspaceChannel = client
      .channel(`tripsplit-workspace-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'trips' },
        scheduleTripsRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'trip_members' },
        scheduleTripsRefresh,
      )
      .subscribe();

    return () => {
      clearRealtimeDebounce();
      void client.removeChannel(workspaceChannel);
    };
  }, [userId, refreshTrips, clearRealtimeDebounce]);

  const createNewTrip = useCallback(
    async (input: CreateTripInput): Promise<Trip | null> => {
      const createdTripId = await createTrip(userId, input);
      setActiveTripId(createdTripId);
      activeTripIdRef.current = createdTripId;
      writeStoredActiveTripId(userId, createdTripId);
      clearRealtimeDebounce();

      const updatedTrips = await refreshTrips({ selectTripId: createdTripId, silent: true });
      return updatedTrips.find((trip) => trip.id === createdTripId) ?? null;
    },
    [userId, refreshTrips, clearRealtimeDebounce],
  );

  const editTrip = useCallback(
    async (tripId: string, input: UpdateTripInput): Promise<Trip | null> => {
      await updateTrip(tripId, input);
      clearRealtimeDebounce();
      const updatedTrips = await refreshTrips({ selectTripId: tripId, silent: true });
      return updatedTrips.find((trip) => trip.id === tripId) ?? null;
    },
    [refreshTrips, clearRealtimeDebounce],
  );

  const setTripStatus = useCallback(
    async (tripId: string, status: TripStatus): Promise<Trip | null> => {
      await updateTripStatus(tripId, status);
      clearRealtimeDebounce();
      const updatedTrips = await refreshTrips({ selectTripId: tripId, silent: true });
      return updatedTrips.find((trip) => trip.id === tripId) ?? null;
    },
    [refreshTrips, clearRealtimeDebounce],
  );

  const updateProfile = useCallback(
    async (input: UpdateProfileInput): Promise<Profile> => {
      const updatedProfile = await updateCurrentUserProfile(userId, input);
      if (isMountedRef.current) {
        setProfile(updatedProfile);
        setProfileError(null);
      }
      return updatedProfile;
    },
    [userId],
  );

  const activeTrip = useMemo(
    () => trips.find((trip) => trip.id === activeTripId) ?? null,
    [trips, activeTripId],
  );

  return {
    profile,
    isProfileLoading,
    profileError,
    trips,
    isTripsLoading,
    tripsError,
    activeTripId,
    activeTrip,
    selectTrip,
    refreshProfile,
    refreshTrips,
    retryAll,
    createNewTrip,
    editTrip,
    setTripStatus,
    updateProfile,
  };
}
