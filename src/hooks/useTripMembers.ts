import { useCallback, useEffect, useRef, useState } from 'react';
import {
  acceptTripInvitation,
  inviteTripMember,
  leaveTripMembership,
  reinstateTripMember,
  removeTripMember,
  updateTripMemberAttendance,
  updateTripMemberRole,
} from '../services/membersService';
import type {
  InviteTripMemberInput,
  ReinstateMemberOptions,
  Trip,
  TripMember,
  TripStop,
  UpdateMemberAttendanceInput,
} from '../types/trip';

export interface UseTripMembersParams {
  activeTrip: Trip | null;
  currentUserEmail?: string;
  stops: TripStop[];
  refreshTrips: (options?: { selectTripId?: string; silent?: boolean }) => Promise<Trip[]>;
}

export interface UseTripMembersResult {
  isMutating: boolean;
  busyMemberId: string | null;
  acceptingTripId: string | null;
  inviteMember: (input: InviteTripMemberInput) => Promise<void>;
  acceptInvite: (tripId: string) => Promise<void>;
  changeMemberRole: (memberId: string, nextRole: 'admin' | 'member') => Promise<void>;
  updateMemberAttendance: (memberId: string, input: UpdateMemberAttendanceInput) => Promise<void>;
  removeMember: (member: TripMember) => Promise<void>;
  reinstateMember: (member: TripMember, options?: ReinstateMemberOptions) => Promise<void>;
  leaveCurrentTrip: (leaveDate?: string | null) => Promise<void>;
}

export function useTripMembers({
  activeTrip,
  currentUserEmail,
  stops,
  refreshTrips,
}: UseTripMembersParams): UseTripMembersResult {
  const [isMutating, setIsMutating] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [acceptingTripId, setAcceptingTripId] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const mutationInFlightRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const runMutation = useCallback(
    async <T,>(
      options: { memberId?: string | null; acceptTripId?: string | null },
      action: () => Promise<T>,
    ): Promise<T> => {
      if (mutationInFlightRef.current) {
        throw new Error('Another membership update is in progress. Please wait a moment.');
      }

      mutationInFlightRef.current = true;
      setIsMutating(true);
      setBusyMemberId(options.memberId ?? null);
      setAcceptingTripId(options.acceptTripId ?? null);

      try {
        return await action();
      } finally {
        mutationInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsMutating(false);
          setBusyMemberId(null);
          setAcceptingTripId(null);
        }
      }
    },
    [],
  );

  const inviteMember = useCallback(
    async (input: InviteTripMemberInput): Promise<void> => {
      if (!activeTrip) {
        throw new Error('Select a trip before inviting members.');
      }

      await runMutation({}, async () => {
        await inviteTripMember(activeTrip.id, input, {
          existingMembers: activeTrip.members,
          currentUserEmail,
          stops,
        });
        await refreshTrips({ silent: true });
      });
    },
    [activeTrip, currentUserEmail, stops, refreshTrips, runMutation],
  );

  const acceptInvite = useCallback(
    async (tripId: string): Promise<void> => {
      await runMutation({ acceptTripId: tripId }, async () => {
        await acceptTripInvitation(tripId);
        await refreshTrips({ selectTripId: tripId, silent: true });
      });
    },
    [refreshTrips, runMutation],
  );

  const changeMemberRole = useCallback(
    async (memberId: string, nextRole: 'admin' | 'member'): Promise<void> => {
      if (!activeTrip) {
        throw new Error('Select a trip first.');
      }

      await runMutation({ memberId }, async () => {
        await updateTripMemberRole(activeTrip.id, memberId, nextRole);
        await refreshTrips({ silent: true });
      });
    },
    [activeTrip, refreshTrips, runMutation],
  );

  const updateMemberAttendance = useCallback(
    async (memberId: string, input: UpdateMemberAttendanceInput): Promise<void> => {
      if (!activeTrip) {
        throw new Error('Select a trip first.');
      }

      await runMutation({ memberId }, async () => {
        await updateTripMemberAttendance(activeTrip.id, memberId, input, stops);
        await refreshTrips({ silent: true });
      });
    },
    [activeTrip, stops, refreshTrips, runMutation],
  );

  const removeMember = useCallback(
    async (member: TripMember): Promise<void> => {
      if (!activeTrip) {
        throw new Error('Select a trip first.');
      }

      await runMutation({ memberId: member.id }, async () => {
        await removeTripMember(activeTrip.id, member);
        await refreshTrips({ silent: true });
      });
    },
    [activeTrip, refreshTrips, runMutation],
  );

  const reinstateMember = useCallback(
    async (member: TripMember, options?: ReinstateMemberOptions): Promise<void> => {
      if (!activeTrip) {
        throw new Error('Select a trip first.');
      }

      await runMutation({ memberId: member.id }, async () => {
        await reinstateTripMember(activeTrip.id, member, stops, options);
        await refreshTrips({ silent: true });
      });
    },
    [activeTrip, stops, refreshTrips, runMutation],
  );

  const leaveCurrentTrip = useCallback(
    async (leaveDate?: string | null): Promise<void> => {
      if (!activeTrip) {
        throw new Error('Select a trip first.');
      }

      await runMutation({}, async () => {
        await leaveTripMembership(activeTrip.id, leaveDate);
        await refreshTrips({ silent: true });
      });
    },
    [activeTrip, refreshTrips, runMutation],
  );

  return {
    isMutating,
    busyMemberId,
    acceptingTripId,
    inviteMember,
    acceptInvite,
    changeMemberRole,
    updateMemberAttendance,
    removeMember,
    reinstateMember,
    leaveCurrentTrip,
  };
}
