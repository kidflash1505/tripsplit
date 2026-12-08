import {
  canChangeExpensePayer,
  canCreateExpense,
  canManageExpenseRecord,
  evaluateMemberExpenseEligibility,
  evaluateTripMembersExpenseEligibility,
  formatLocalDateIso,
  getDefaultExpenseDateForTrip,
  getExpenseEditRestriction,
  isValidReceiptUrl,
} from '../src/lib/expenseAttendance.ts';
import type {
  Expense,
  ExpenseWithParticipants,
  TripMember,
  TripStop,
} from '../src/types/trip.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed (${message}): expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function makeStop(overrides: Partial<TripStop> & Pick<TripStop, 'id' | 'stopOrder' | 'name'>): TripStop {
  return {
    tripId: 'trip-1',
    arrivalDate: '2026-07-01',
    departureDate: '2026-07-05',
    location: 'Europe',
    notes: '',
    createdBy: 'user-owner',
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
    ...overrides,
  };
}

function makeMember(overrides: Partial<TripMember> & Pick<TripMember, 'id' | 'displayName'>): TripMember {
  return {
    tripId: 'trip-1',
    userId: `user-${overrides.id}`,
    invitedEmail: null,
    avatarUrl: null,
    role: 'member',
    membershipStatus: 'active',
    joinDate: null,
    leaveDate: null,
    joinStopId: null,
    leaveStopId: null,
    joinedAt: '2026-06-01T00:00:00Z',
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
    isMidTripJoiner: false,
    isEarlyLeaver: false,
    ...overrides,
  };
}

function makeExpense(overrides?: Partial<ExpenseWithParticipants>): ExpenseWithParticipants {
  return {
    id: 'exp-1',
    tripId: 'trip-1',
    stopId: null,
    title: 'Group Dinner',
    amountMinor: 6000,
    currency: 'USD',
    category: 'food',
    paidByMemberId: 'mem-owner',
    expenseDate: '2026-07-04',
    splitType: 'equal',
    notes: '',
    receiptUrl: null,
    createdBy: 'user-owner',
    createdAt: '2026-07-04T19:00:00Z',
    updatedAt: '2026-07-04T19:00:00Z',
    participants: [
      {
        id: 'ep-1',
        tripId: 'trip-1',
        expenseId: 'exp-1',
        memberId: 'mem-owner',
        shareMinor: 3000,
        createdAt: '2026-07-04T19:00:00Z',
        updatedAt: '2026-07-04T19:00:00Z',
      },
      {
        id: 'ep-2',
        tripId: 'trip-1',
        expenseId: 'exp-1',
        memberId: 'mem-a',
        shareMinor: 3000,
        createdAt: '2026-07-04T19:00:00Z',
        updatedAt: '2026-07-04T19:00:00Z',
      },
    ],
    ...overrides,
  };
}

const routeStops: TripStop[] = [
  makeStop({ id: 'stop-1', stopOrder: 1, name: 'Paris', arrivalDate: '2026-07-01', departureDate: '2026-07-04' }),
  makeStop({ id: 'stop-2', stopOrder: 2, name: 'Lyon', arrivalDate: '2026-07-04', departureDate: '2026-07-07' }),
  makeStop({ id: 'stop-3', stopOrder: 3, name: 'Nice', arrivalDate: '2026-07-07', departureDate: '2026-07-10' }),
];

const tests: Array<{ name: string; fn: () => void }> = [];

function runTest(name: string, fn: () => void): void {
  tests.push({ name, fn });
}

runTest('Full-trip member with open/null dates is eligible across dates and stops', () => {
  const fullMember = makeMember({ id: 'mem-full', displayName: 'Full Member' });
  const unscoped = evaluateMemberExpenseEligibility(fullMember, '2026-07-04', null, routeStops);
  const scoped = evaluateMemberExpenseEligibility(fullMember, '2026-07-01', 'stop-1', routeStops);

  assertEqual(unscoped.status, 'eligible', 'unscoped eligible');
  assertEqual(scoped.status, 'eligible', 'scoped eligible');
});

runTest('Null/open start or end date respects whichever date bound is set', () => {
  const openStartMember = makeMember({
    id: 'mem-open-start',
    displayName: 'Open Start',
    joinDate: null,
    leaveDate: '2026-07-05',
  });
  assertEqual(
    evaluateMemberExpenseEligibility(openStartMember, '2026-06-25', null, routeStops).status,
    'eligible',
    'null joinDate allows earlier dates',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(openStartMember, '2026-07-06', null, routeStops).status,
    'ineligible',
    'leaveDate rejects later dates',
  );

  const openEndMember = makeMember({
    id: 'mem-open-end',
    displayName: 'Open End',
    joinDate: '2026-07-05',
    leaveDate: null,
  });
  assertEqual(
    evaluateMemberExpenseEligibility(openEndMember, '2026-07-04', null, routeStops).status,
    'ineligible',
    'joinDate rejects earlier dates',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(openEndMember, '2026-07-20', null, routeStops).status,
    'eligible',
    'null leaveDate allows later dates',
  );
});

runTest('Mid-trip joiner and early leaver date bounds reject out-of-window expenses', () => {
  const midJoiner = makeMember({
    id: 'mem-mid',
    displayName: 'Mid Joiner',
    joinDate: '2026-07-04',
    leaveDate: '2026-07-10',
  });
  assertEqual(
    evaluateMemberExpenseEligibility(midJoiner, '2026-07-03', null, routeStops).status,
    'ineligible',
    'before join_date is ineligible',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(midJoiner, '2026-07-04', null, routeStops).status,
    'eligible',
    'on join_date is eligible',
  );

  const earlyLeaver = makeMember({
    id: 'mem-early',
    displayName: 'Early Leaver',
    joinDate: '2026-07-01',
    leaveDate: '2026-07-07',
  });
  assertEqual(
    evaluateMemberExpenseEligibility(earlyLeaver, '2026-07-08', null, routeStops).status,
    'ineligible',
    'after leave_date is ineligible',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(earlyLeaver, '2026-07-07', null, routeStops).status,
    'eligible',
    'on leave_date is eligible',
  );
});

runTest('Join-stop and leave-stop restrictions enforce stop_order when stop_id is selected', () => {
  const stopBound = makeMember({
    id: 'mem-stop',
    displayName: 'Lyon Only',
    joinStopId: 'stop-2',
    leaveStopId: 'stop-2',
  });

  assertEqual(
    evaluateMemberExpenseEligibility(stopBound, '2026-07-04', 'stop-1', routeStops).status,
    'ineligible',
    'stop 1 precedes join stop 2',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(stopBound, '2026-07-04', 'stop-2', routeStops).status,
    'eligible',
    'stop 2 matches join/leave stop 2',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(stopBound, '2026-07-07', 'stop-3', routeStops).status,
    'ineligible',
    'stop 3 follows leave stop 2',
  );
});

runTest('Stop-transition boundary ambiguity triggers requires_stop when unscoped, and resolves cleanly with stop_id', () => {
  const joinLyon = makeMember({
    id: 'mem-join-lyon',
    displayName: 'Joins at Lyon',
    joinStopId: 'stop-2',
  });

  const boundaryUnscoped = evaluateMemberExpenseEligibility(joinLyon, '2026-07-04', null, routeStops);
  assertEqual(boundaryUnscoped.status, 'requires_stop', 'overlapping join transition requires explicit stop');
  assertEqual(
    evaluateMemberExpenseEligibility(joinLyon, '2026-07-04', 'stop-1', routeStops).status,
    'ineligible',
    'explicitly Paris on 2026-07-04 excludes Lyon joiner',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(joinLyon, '2026-07-04', 'stop-2', routeStops).status,
    'eligible',
    'explicitly Lyon on 2026-07-04 includes Lyon joiner',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(joinLyon, '2026-07-05', null, routeStops).status,
    'eligible',
    'non-overlapping 2026-07-05 allows unscoped expense',
  );

  const leaveLyon = makeMember({
    id: 'mem-leave-lyon',
    displayName: 'Leaves at Lyon',
    leaveStopId: 'stop-2',
  });
  assertEqual(
    evaluateMemberExpenseEligibility(leaveLyon, '2026-07-07', null, routeStops).status,
    'requires_stop',
    'overlapping leave transition requires explicit stop',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(leaveLyon, '2026-07-07', 'stop-2', routeStops).status,
    'eligible',
    'explicitly Lyon on 2026-07-07 includes Lyon leaver',
  );
  assertEqual(
    evaluateMemberExpenseEligibility(leaveLyon, '2026-07-07', 'stop-3', routeStops).status,
    'ineligible',
    'explicitly Nice on 2026-07-07 excludes Lyon leaver',
  );
});

runTest('Removed and invited members are always ineligible', () => {
  const invited = makeMember({
    id: 'mem-inv',
    userId: null,
    invitedEmail: 'friend@example.com',
    displayName: 'Invited Friend',
    membershipStatus: 'invited',
  });
  const removed = makeMember({
    id: 'mem-rem',
    displayName: 'Removed Traveler',
    membershipStatus: 'removed',
  });

  const summary = evaluateTripMembersExpenseEligibility(
    [invited, removed, makeMember({ id: 'mem-act', displayName: 'Active' })],
    '2026-07-05',
    null,
    routeStops,
  );
  assertEqual(summary.eligibleMembers.length, 1, 'only active member eligible');
  assertEqual(summary.activePayers.length, 1, 'only active member available as payer');
  assertEqual(summary.ineligibleMembers.length, 2, 'invited & removed reported as ineligible');
});

runTest('C2: Historical participant restriction blocks narrowed active windows, deleted stops, requires_stop, and removed members while keeping shares intact', () => {
  // 1. Active participant whose attendance window was narrowed after equal & exact expenses were recorded
  const narrowedActive = makeMember({
    id: 'mem-a',
    role: 'member',
    displayName: 'Narrowed Mate',
    membershipStatus: 'active',
    joinDate: '2026-07-06',
  });
  const equalExpense = makeExpense({ expenseDate: '2026-07-04', splitType: 'equal' });
  const narrowedRes = getExpenseEditRestriction(
    equalExpense,
    [makeMember({ id: 'mem-owner', role: 'owner', displayName: 'Owner' }), narrowedActive],
    routeStops,
  );
  assertEqual(narrowedRes.canEdit, false, 'edit locked when active participant attendance narrowed');
  assertEqual(narrowedRes.blockedParticipants.length, 1, 'identifies narrowed active participant');
  assertEqual(narrowedRes.blockedParticipants[0].kind, 'ineligible_attendance', 'classified as ineligible_attendance');
  assertEqual(narrowedRes.blockedParticipants[0].participant.shareMinor, 3000, 'previous equal share preserved');

  // 2. Active participant bound to joinStopId = 'stop-2', after expense stop was deleted (stopId = null on overlapping 2026-07-04) -> requires_stop
  const exactExpenseWithDeletedStop = makeExpense({
    expenseDate: '2026-07-04',
    stopId: null,
    splitType: 'exact',
    participants: [
      {
        id: 'ep-1',
        tripId: 'trip-1',
        expenseId: 'exp-1',
        memberId: 'mem-owner',
        shareMinor: 4200,
        createdAt: '2026-07-04T19:00:00Z',
        updatedAt: '2026-07-04T19:00:00Z',
      },
      {
        id: 'ep-2',
        tripId: 'trip-1',
        expenseId: 'exp-1',
        memberId: 'mem-a',
        shareMinor: 1800,
        createdAt: '2026-07-04T19:00:00Z',
        updatedAt: '2026-07-04T19:00:00Z',
      },
    ],
  });
  const stopRequiredActive = makeMember({
    id: 'mem-a',
    displayName: 'Lyon Joiner',
    membershipStatus: 'active',
    joinStopId: 'stop-2',
  });
  const stopReqRes = getExpenseEditRestriction(
    exactExpenseWithDeletedStop,
    [makeMember({ id: 'mem-owner', role: 'owner', displayName: 'Owner' }), stopRequiredActive],
    routeStops,
  );
  assertEqual(stopReqRes.canEdit, false, 'edit locked when deleted stop turns active participant into requires_stop');
  assertEqual(stopReqRes.requiresStopParticipants.length, 1, 'requires_stop bucket populated');
  assertEqual(stopReqRes.requiresStopParticipants[0].participant.shareMinor, 1800, 'previous exact share preserved');

  // 3. Deleted joinStopId no longer in stops array
  const missingJoinStopMember = makeMember({
    id: 'mem-a',
    displayName: 'Orphaned Stop Member',
    membershipStatus: 'active',
    joinStopId: 'stop-deleted',
  });
  const deletedStopRes = getExpenseEditRestriction(
    equalExpense,
    [makeMember({ id: 'mem-owner', role: 'owner', displayName: 'Owner' }), missingJoinStopMember],
    routeStops,
  );
  assertEqual(deletedStopRes.canEdit, false, 'edit locked when assigned joinStopId is deleted/missing');

  // 4. Removed participant
  const removedRes = getExpenseEditRestriction(
    equalExpense,
    [
      makeMember({ id: 'mem-owner', role: 'owner', displayName: 'Owner' }),
      makeMember({ id: 'mem-a', displayName: 'Removed Mate', membershipStatus: 'removed' }),
    ],
    routeStops,
  );
  assertEqual(removedRes.canEdit, false, 'edit locked when participant is removed');
  assertEqual(removedRes.nonActiveParticipants.length, 1, 'identifies removed participant');

  // 5. All participants eligible
  const cleanRes = getExpenseEditRestriction(
    equalExpense,
    [
      makeMember({ id: 'mem-owner', role: 'owner', displayName: 'Owner' }),
      makeMember({ id: 'mem-a', displayName: 'Active Mate', membershipStatus: 'active' }),
    ],
    routeStops,
  );
  assertEqual(cleanRes.canEdit, true, 'edit unlocked when all participants remain eligible');
});

runTest('Permission helpers match RLS rules (canCreateExpense, canManageExpenseRecord, canChangeExpensePayer) & local date formatting', () => {
  assertEqual(canCreateExpense('active'), true, 'active can create');
  assertEqual(canCreateExpense('invited'), false, 'invited cannot create');
  assertEqual(canCreateExpense('removed'), false, 'removed cannot create');

  const baseExpense: Expense = makeExpense({
    createdBy: 'user-creator',
    paidByMemberId: 'mem-payer',
  });

  assertEqual(
    canManageExpenseRecord('owner', 'active', 'user-other', 'mem-other', baseExpense),
    true,
    'owner can manage any trip expense',
  );
  assertEqual(
    canManageExpenseRecord('admin', 'active', 'user-other', 'mem-other', baseExpense),
    true,
    'admin can manage any trip expense',
  );
  assertEqual(
    canManageExpenseRecord('member', 'active', 'user-creator', 'mem-other', baseExpense),
    true,
    'creator member can manage their expense',
  );
  assertEqual(
    canManageExpenseRecord('member', 'active', 'user-other', 'mem-payer', baseExpense),
    true,
    'payer member can manage expense they paid',
  );
  assertEqual(
    canManageExpenseRecord('member', 'active', 'user-other', 'mem-other', baseExpense),
    false,
    'unrelated regular member cannot edit/delete',
  );
  assertEqual(
    canManageExpenseRecord('owner', 'removed', 'user-owner', 'mem-owner', baseExpense),
    false,
    'non-active member cannot manage',
  );

  // H2: Payer reassignment permissions matching expenses_update_authorized WITH CHECK
  assertEqual(
    canChangeExpensePayer('owner', 'active', 'user-other', baseExpense),
    true,
    'owner can reassign paid_by_member_id',
  );
  assertEqual(
    canChangeExpensePayer('admin', 'active', 'user-other', baseExpense),
    true,
    'admin can reassign paid_by_member_id',
  );
  assertEqual(
    canChangeExpensePayer('member', 'active', 'user-creator', baseExpense),
    true,
    'creator member can reassign paid_by_member_id',
  );
  assertEqual(
    canChangeExpensePayer('member', 'active', 'user-payer-not-creator', baseExpense),
    false,
    'non-creator regular-member payer CANNOT reassign paid_by_member_id away from self',
  );

  // Local date formatting independent of UTC ISO rollover
  const lateLocal = new Date(2026, 6, 4, 23, 30, 0);
  assertEqual(formatLocalDateIso(lateLocal), '2026-07-04', 'uses local calendar components');
  assertEqual(
    getDefaultExpenseDateForTrip('2026-07-01', '2026-07-10', lateLocal),
    '2026-07-04',
    'in-range local today selected',
  );
  assertEqual(
    getDefaultExpenseDateForTrip('2026-07-05', '2026-07-10', lateLocal),
    '2026-07-05',
    'out-of-range defaults to trip startDate',
  );

  assertEqual(isValidReceiptUrl('https://example.com/r.png'), true, 'https valid');
  assertEqual(isValidReceiptUrl('javascript:alert(1)'), false, 'javascript URL rejected');
});

let passed = 0;
let firstFailure: unknown = null;
for (let i = 0; i < tests.length; i += 1) {
  const t = tests[i];
  try {
    t.fn();
    passed += 1;
    console.log(`PASS [${i + 1}/${tests.length}]: ${t.name}`);
  } catch (err) {
    if (firstFailure === null) {
      firstFailure = err;
    }
    console.error(`FAIL [${i + 1}/${tests.length}]: ${t.name}`);
    console.error(err);
  }
}

if (firstFailure !== null) {
  throw firstFailure instanceof Error ? firstFailure : new Error(String(firstFailure));
}

console.log(`\nAll ${passed} expense attendance & permission tests passed.`);
