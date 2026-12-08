import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTrip,
  fetchUserTripsWithMembers,
  updateTrip,
  updateTripStatus,
} from '../src/services/tripsService.ts';
import {
  acceptTripInvitation,
  inviteTripMember,
  leaveTripMembership,
  reinstateTripMember,
  removeTripMember,
  updateTripMemberAttendance,
  updateTripMemberRole,
} from '../src/services/membersService.ts';
import type { SupabaseClientLike } from '../src/lib/supabaseRegistry.ts';
import type { TripMember, TripStop } from '../src/types/trip.ts';

const baseMember: TripMember = {
  id: 'm1',
  tripId: 't1',
  userId: 'u2',
  invitedEmail: 'meera@example.com',
  displayName: 'Meera',
  avatarUrl: null,
  role: 'member',
  membershipStatus: 'active',
  joinDate: '2026-12-10',
  leaveDate: '2026-12-15',
  joinStopId: null,
  leaveStopId: null,
  joinedAt: '2026-12-01T00:00:00Z',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  isMidTripJoiner: false,
  isEarlyLeaver: false,
};

const sampleStops: TripStop[] = [
  {
    id: 's1',
    tripId: 't1',
    stopOrder: 1,
    name: 'Jaipur',
    location: 'Rajasthan',
    arrivalDate: '2026-12-10',
    departureDate: '2026-12-12',
    notes: '',
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 's2',
    tripId: 't1',
    stopOrder: 2,
    name: 'Udaipur',
    location: 'Rajasthan',
    arrivalDate: '2026-12-13',
    departureDate: '2026-12-15',
    notes: '',
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:01Z',
    updatedAt: '2026-12-01T00:00:01Z',
  },
];

test('fetchUserTripsWithMembers uses single embedded join query and falls back when origin column is absent', async () => {
  const selectCalls: string[] = [];
  const client = {
    from: (table: string) => {
      assert.equal(table, 'trips');
      return {
        select: (cols: string) => {
          selectCalls.push(cols);
          return {
            order: async () => {
              if (cols.includes('origin')) {
                return { data: null, error: { code: '42703', message: 'column trips.origin does not exist' } };
              }
              return {
                data: [
                  {
                    id: 't1',
                    owner_id: 'u1',
                    title: 'Rajasthan',
                    destination: 'Jaipur',
                    description: 'Heritage',
                    cover_image_url: null,
                    emoji: '🏰',
                    start_date: '2026-12-10',
                    end_date: '2026-12-15',
                    currency: 'INR',
                    status: 'planning',
                    total_budget_minor: '500000',
                    created_at: '2026-12-01T00:00:00Z',
                    updated_at: '2026-12-01T00:00:00Z',
                    trip_members: [
                      {
                        id: 'm2',
                        trip_id: 't1',
                        user_id: null,
                        invited_email: 'guest@example.com',
                        display_name: 'Guest',
                        avatar_url: null,
                        role: 'member',
                        membership_status: 'invited',
                        join_date: '2026-12-12',
                        leave_date: null,
                        join_stop_id: null,
                        leave_stop_id: null,
                        joined_at: null,
                        created_at: '2026-12-01T00:00:02Z',
                        updated_at: '2026-12-01T00:00:02Z',
                      },
                      {
                        id: 'm1',
                        trip_id: 't1',
                        user_id: 'u1',
                        invited_email: null,
                        display_name: 'Owner',
                        avatar_url: null,
                        role: 'owner',
                        membership_status: 'active',
                        join_date: null,
                        leave_date: null,
                        join_stop_id: null,
                        leave_stop_id: null,
                        joined_at: '2026-12-01T00:00:00Z',
                        created_at: '2026-12-01T00:00:00Z',
                        updated_at: '2026-12-01T00:00:00Z',
                      },
                    ],
                  },
                ],
                error: null,
              };
            },
          };
        },
      };
    },
    rpc: async () => ({ data: null, error: null }),
  } as unknown as SupabaseClientLike;

  const trips = await fetchUserTripsWithMembers('u1', 'owner@example.com', client);
  assert.equal(selectCalls.length, 2);
  assert.equal(trips.length, 1);
  assert.equal(trips[0].members[0].role, 'owner');
  assert.equal(trips[0].members[1].isMidTripJoiner, true);
  assert.equal(trips[0].currentUserRole, 'owner');
  assert.equal(trips[0].totalBudgetMinor, 500000);
});

test('createTrip and updateTrip enforce validation and unauthorized RLS empty-row rejection', async () => {
  const client = {
    from: () => ({
      insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'new-trip' }, error: null }) }) }),
      update: () => ({ eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
    }),
    rpc: async () => ({ data: null, error: null }),
  } as unknown as SupabaseClientLike;

  await assert.rejects(
    () =>
      createTrip(
        'u1',
        {
          title: 'Bad Dates',
          destination: 'Goa',
          description: '',
          emoji: '🏖️',
          startDate: '2026-12-15',
          endDate: '2026-12-10',
          currency: 'INR',
          totalBudgetMinor: 1000,
        },
        client,
      ),
    /end date must be on or after/i,
  );

  await assert.rejects(
    () =>
      createTrip(
        'u1',
        {
          title: 'Bad Cover',
          destination: 'Goa',
          description: '',
          emoji: '🏖️',
          coverImageUrl: 'javascript:alert(1)',
          startDate: '2026-12-10',
          endDate: '2026-12-15',
          currency: 'INR',
          totalBudgetMinor: 1000,
        },
        client,
      ),
    /cover photo url/i,
  );

  const tripId = await createTrip(
    'u1',
    {
      title: 'Goa Escape',
      origin: 'Mumbai',
      destination: 'Goa',
      description: 'Beach trip',
      emoji: '🏖️',
      startDate: '2026-12-10',
      endDate: '2026-12-15',
      currency: 'inr',
      totalBudgetMinor: 200000,
    },
    client,
  );
  assert.equal(tripId, 'new-trip');

  await assert.rejects(
    () =>
      updateTrip(
        't1',
        {
          title: 'Unauthorized Edit',
          destination: 'Goa',
          description: '',
          emoji: '🏖️',
          coverImageUrl: null,
          startDate: '2026-12-10',
          endDate: '2026-12-15',
          status: 'ongoing',
          totalBudgetMinor: 1000,
        },
        client,
      ),
    /only active trip owners or admins/i,
  );

  await assert.rejects(() => updateTripStatus('t1', 'completed', client), /only active trip owners or admins/i);
});

test('membersService guards duplicates, self-invite, unauthorized role updates, removal, reinstatement, and leave_trip', async () => {
  const rpcCalls: Array<{ fn: string; args: unknown }> = [];
  let deleteCalled = false;
  const updatePayloads: Array<Record<string, unknown>> = [];

  const client = {
    from: () => ({
      insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'm-new' }, error: null }) }) }),
      update: (payload: Record<string, unknown>) => {
        updatePayloads.push(payload);
        return {
          eq: () => ({
            eq: () => ({
              eq: () => ({
                neq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: 'm1' }, error: null }) }) }),
              }),
              neq: () => ({
                neq: () => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
                select: () => ({ maybeSingle: async () => ({ data: { id: 'm1' }, error: null }) }),
              }),
            }),
          }),
        };
      },
      delete: () => {
        deleteCalled = true;
        return {
          eq: () => ({
            eq: () => ({
              eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: 'm-inv' }, error: null }) }) }),
            }),
          }),
        };
      },
    }),
    rpc: async (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      if (fn === 'accept_trip_invite' && (args as { p_trip_id: string }).p_trip_id === 'unverified') {
        return { data: null, error: { code: '42501', message: 'User must have a verified email' } };
      }
      return { data: 'm-accepted', error: null };
    },
  } as unknown as SupabaseClientLike;

  await assert.rejects(
    () =>
      inviteTripMember(
        't1',
        {
          displayName: 'Self',
          invitedEmail: 'owner@example.com',
          role: 'member',
          joinDate: null,
          leaveDate: null,
          joinStopId: null,
          leaveStopId: null,
        },
        { existingMembers: [baseMember], currentUserEmail: 'OWNER@example.com', stops: sampleStops },
        client,
      ),
    /cannot invite your own email/i,
  );

  await assert.rejects(
    () =>
      inviteTripMember(
        't1',
        {
          displayName: 'Duplicate',
          invitedEmail: 'meera@example.com',
          role: 'member',
          joinDate: null,
          leaveDate: null,
          joinStopId: null,
          leaveStopId: null,
        },
        { existingMembers: [baseMember], currentUserEmail: 'owner@example.com', stops: sampleStops },
        client,
      ),
    /already exists/i,
  );

  const invitedId = await inviteTripMember(
    't1',
    {
      displayName: 'Diya',
      invitedEmail: 'diya@example.com',
      role: 'member',
      joinDate: '2026-12-13',
      leaveDate: '2026-12-15',
      joinStopId: 's2',
      leaveStopId: 's2',
    },
    { existingMembers: [baseMember], currentUserEmail: 'owner@example.com', stops: sampleStops },
    client,
  );
  assert.equal(invitedId, 'm-new');

  await assert.rejects(() => acceptTripInvitation('unverified', client), /confirm your email/i);
  assert.equal(await acceptTripInvitation('t1', client), 'm-accepted');

  await assert.rejects(() => updateTripMemberRole('t1', 'm1', 'admin', client), /only the trip owner/i);

  await updateTripMemberAttendance(
    't1',
    'm1',
    { joinDate: '2026-12-10', leaveDate: '2026-12-14', joinStopId: 's1', leaveStopId: 's2' },
    sampleStops,
    client,
  );

  await assert.rejects(
    () => removeTripMember('t1', { ...baseMember, role: 'owner' }, client),
    /owner cannot be removed/i,
  );

  await removeTripMember('t1', { ...baseMember, id: 'm-inv', membershipStatus: 'invited' }, client);
  assert.equal(deleteCalled, true);

  await removeTripMember('t1', baseMember, client);
  assert.deepEqual(updatePayloads.at(-1), { membership_status: 'removed' });

  await reinstateTripMember(
    't1',
    { ...baseMember, membershipStatus: 'removed' },
    sampleStops,
    undefined,
    client,
  );
  assert.equal(updatePayloads.at(-1)?.membership_status, 'active');

  const leftId = await leaveTripMembership('t1', '2026-12-13', client);
  assert.equal(leftId, 'm-accepted');
  assert.deepEqual(rpcCalls[rpcCalls.length - 1], {
    fn: 'leave_trip',
    args: { p_trip_id: 't1', p_leave_date: '2026-12-13' },
  });
});
