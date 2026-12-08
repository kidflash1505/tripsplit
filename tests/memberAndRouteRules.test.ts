import { formatMinorUnits } from '../src/lib/currency.ts';
import {
  buildReinstatementAttendanceOptions,
  findStopDateConflictsWithMembers,
  isValidEmail,
  summarizeTripMembers,
  validateAttendanceWindow,
} from '../src/lib/memberRules.ts';
import {
  checkMemberStopInversionOnReorder,
  computeAffectedLegsOnInsert,
  computeAffectedLegsOnReorder,
  isMissingRpcError,
  sortTripStops,
  sumEstimatedLegCostsMinorBigInt,
} from '../src/lib/routeFormatting.ts';
import { RouteSyncController } from '../src/lib/routeSyncState.ts';
import type { TripLeg, TripMember, TripStop } from '../src/types/trip.ts';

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
    arrivalDate: '2026-06-12',
    departureDate: '2026-06-15',
    location: 'Europe',
    notes: '',
    createdBy: 'user-owner',
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
    ...overrides,
  };
}

function makeLeg(overrides: Partial<TripLeg> & Pick<TripLeg, 'id' | 'fromStopId' | 'toStopId'>): TripLeg {
  return {
    tripId: 'trip-1',
    transportMode: 'train',
    durationMinutes: 120,
    distanceKm: 250,
    estimatedCostMinor: 4500,
    carrier: null,
    bookingRef: null,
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

const tests: Array<{ name: string; fn: () => void | Promise<void> }> = [];

function test(name: string, fn: () => void | Promise<void>): void {
  tests.push({ name, fn });
}

test('L1: isValidEmail supports punycode TLDs and rejects malformed domain labels', () => {
  assertEqual(isValidEmail('maya@example.com'), true, 'standard email');
  assertEqual(isValidEmail('alex+trip@sub.domain.co.uk'), true, 'subdomain email');
  assertEqual(isValidEmail('ivan@example.xn--p1ai'), true, 'valid punycode TLD');
  assertEqual(isValidEmail('li@host.xn--fiqs8s'), true, 'valid IDN punycode TLD');

  assertEqual(isValidEmail('maya@-example.com'), false, 'leading hyphen domain label');
  assertEqual(isValidEmail('maya@example-.com'), false, 'trailing hyphen domain label');
  assertEqual(isValidEmail('maya@example..com'), false, 'empty domain label');
  assertEqual(isValidEmail('maya@example.123'), false, 'all-numeric TLD');
  assertEqual(isValidEmail('maya@example.c'), false, 'single-char TLD');
  assertEqual(isValidEmail('maya@example.xn--'), false, 'empty punycode suffix');
  assertEqual(isValidEmail('.maya@example.com'), false, 'leading dot local part');
  assertEqual(isValidEmail('maya.@example.com'), false, 'trailing dot local part');
  assertEqual(isValidEmail('maya@localhost'), false, 'missing TLD');
});

test('H2: validateAttendanceWindow enforces all 4 stop-vs-date bounds and allows NULL open dates', () => {
  const stop1 = makeStop({
    id: 's1',
    stopOrder: 1,
    name: 'Paris',
    arrivalDate: '2026-06-12',
    departureDate: '2026-06-15',
  });
  const stop2 = makeStop({
    id: 's2',
    stopOrder: 2,
    name: 'Zurich',
    arrivalDate: '2026-06-15',
    departureDate: '2026-06-19',
  });
  const stop3 = makeStop({
    id: 's3',
    stopOrder: 3,
    name: 'Rome',
    arrivalDate: '2026-06-19',
    departureDate: '2026-06-26',
  });
  const stops = [stop1, stop2, stop3];

  assertEqual(
    validateAttendanceWindow(
      { joinDate: null, leaveDate: null, joinStopId: 's1', leaveStopId: 's3' },
      stops,
    ),
    null,
    'open NULL dates with valid stop order',
  );

  assertEqual(
    validateAttendanceWindow(
      { joinDate: '2026-06-16', leaveDate: '2026-06-20', joinStopId: 's2', leaveStopId: 's3' },
      stops,
    ),
    null,
    'dates inside stop bounds',
  );

  assert(
    validateAttendanceWindow(
      { joinDate: '2026-06-17', leaveDate: null, joinStopId: 's1', leaveStopId: null },
      stops,
    )?.includes('after the departure date of join stop Paris'),
    'H2: joinDate after joinStop.departureDate rejected',
  );

  assert(
    validateAttendanceWindow(
      { joinDate: null, leaveDate: '2026-06-18', joinStopId: null, leaveStopId: 's3' },
      stops,
    )?.includes('precede the arrival date of leave stop Rome'),
    'H2: leaveDate before leaveStop.arrivalDate rejected',
  );

  assert(
    validateAttendanceWindow(
      { joinDate: null, leaveDate: '2026-06-14', joinStopId: 's2', leaveStopId: null },
      stops,
    )?.includes('precede the arrival date of join stop Zurich'),
    'leaveDate before joinStop.arrivalDate rejected',
  );

  assert(
    validateAttendanceWindow(
      { joinDate: '2026-06-21', leaveDate: null, joinStopId: null, leaveStopId: 's2' },
      stops,
    )?.includes('after the departure date of leave stop Zurich'),
    'joinDate after leaveStop.departureDate rejected',
  );

  assert(
    validateAttendanceWindow(
      { joinDate: null, leaveDate: null, joinStopId: 's3', leaveStopId: 's2' },
      stops,
    )?.includes('cannot come before join stop'),
    'leaveStop before joinStop rejected',
  );
});

test('H2: findStopDateConflictsWithMembers flags active/invited conflicts and skips removed members', () => {
  const members: TripMember[] = [
    makeMember({
      id: 'm1',
      displayName: 'Active Joiner',
      membershipStatus: 'active',
      joinStopId: 's2',
      joinDate: '2026-06-18',
      leaveDate: '2026-06-22',
    }),
    makeMember({
      id: 'm2',
      displayName: 'Invited Leaver',
      membershipStatus: 'invited',
      userId: null,
      invitedEmail: 'inv@example.com',
      leaveStopId: 's2',
      joinDate: '2026-06-12',
      leaveDate: '2026-06-16',
    }),
    makeMember({
      id: 'm3',
      displayName: 'Removed Joiner',
      membershipStatus: 'removed',
      joinStopId: 's2',
      joinDate: '2026-06-25',
      leaveDate: '2026-06-26',
    }),
  ];

  // Shifting Stop 2 to Jun 10 - Jun 15 conflicts with Active Joiner (joinDate Jun 18 > Jun 15)
  const earlyShift = findStopDateConflictsWithMembers('s2', '2026-06-10', '2026-06-15', members);
  assertEqual(earlyShift.length, 1, 'early shift detects Active Joiner only');
  assertEqual(earlyShift[0].member.id, 'm1', 'early shift blames m1');

  // Shifting Stop 2 to Jun 17 - Jun 21 conflicts with Invited Leaver (leaveDate Jun 16 < Jun 17)
  const lateShift = findStopDateConflictsWithMembers('s2', '2026-06-17', '2026-06-21', members);
  assertEqual(lateShift.length, 1, 'late shift detects Invited Leaver');
  assertEqual(lateShift[0].member.id, 'm2', 'late shift blames m2');

  // Widening Stop 2 to Jun 15 - Jun 20 keeps everyone happy
  const compatibleShift = findStopDateConflictsWithMembers('s2', '2026-06-15', '2026-06-20', members);
  assertEqual(compatibleShift.length, 0, 'compatible stop dates have zero conflicts');
});

test('C3: removed members do not block stop reordering and trigger reinstatement repair options', () => {
  const stop1 = makeStop({ id: 's1', stopOrder: 1, name: 'Paris', arrivalDate: '2026-06-12', departureDate: '2026-06-15' });
  const stop2 = makeStop({ id: 's2', stopOrder: 2, name: 'Zurich', arrivalDate: '2026-06-15', departureDate: '2026-06-19' });
  const stop3 = makeStop({ id: 's3', stopOrder: 3, name: 'Rome', arrivalDate: '2026-06-19', departureDate: '2026-06-26' });
  const stops = [stop1, stop2, stop3];

  const removedWithStops = makeMember({
    id: 'm-rem',
    displayName: 'Removed Stop Member',
    membershipStatus: 'removed',
    joinStopId: 's2',
    leaveStopId: 's3',
    joinDate: '2026-06-15',
    leaveDate: '2026-06-25',
  });
  const activeMember = makeMember({
    id: 'm-act',
    displayName: 'Active Member',
    membershipStatus: 'active',
    joinStopId: 's1',
    leaveStopId: 's2',
  });

  // Reordering s3 before s2 does not block for removed member m-rem
  const inversions = checkMemberStopInversionOnReorder([removedWithStops, activeMember], ['s1', 's3', 's2']);
  assertEqual(inversions.length, 0, 'removed member ignored during reorder check');

  // After reorder [s1, s3, s2] (so s3 has stopOrder 2 and s2 has stopOrder 3), reinstatement detects conflict
  const reorderedStops: TripStop[] = [
    { ...stop1, stopOrder: 1 },
    { ...stop3, stopOrder: 2 },
    { ...stop2, stopOrder: 3 },
  ];
  const plan = buildReinstatementAttendanceOptions(
    removedWithStops,
    reorderedStops,
    '2026-06-12',
    '2026-06-26',
  );
  assert(Boolean(plan.conflict), 'reinstatement detects inverted stop conflict');
  assertEqual(plan.canKeepDatesOnly, true, 'dates remain valid when stop links are cleared');
  assertEqual(plan.clearStopsPayload.joinStopId, null, 'clearStops clears joinStopId');
  assertEqual(plan.clearStopsPayload.leaveStopId, null, 'clearStops clears leaveStopId');
  assertEqual(plan.fullTripPayload.joinDate, '2026-06-12', 'fullTripPayload resets to trip start');
});

test('H1: computeAffectedLegsOnInsert detects split legs and legacy non-consecutive legs', () => {
  const s1 = makeStop({ id: 's1', stopOrder: 1, name: 'A' });
  const s2 = makeStop({ id: 's2', stopOrder: 2, name: 'B' });
  const s3 = makeStop({ id: 's3', stopOrder: 3, name: 'C' });
  const leg12 = makeLeg({ id: 'l12', fromStopId: 's1', toStopId: 's2' });
  const leg23 = makeLeg({ id: 'l23', fromStopId: 's2', toStopId: 's3' });
  const legacySkip = makeLeg({ id: 'l13', fromStopId: 's1', toStopId: 's3' });

  const middleInsert = computeAffectedLegsOnInsert([s1, s2, s3], [leg12, leg23], 2);
  assertEqual(middleInsert.splitLeg?.id, 'l12', 'middle insert splits s1->s2');
  assertEqual(middleInsert.removedLegs.length, 1, 'only s1->s2 removed when inserting at pos 2');

  const endInsertWithLegacy = computeAffectedLegsOnInsert([s1, s2, s3], [legacySkip, leg23], 4);
  assertEqual(endInsertWithLegacy.splitLeg, null, 'end insert does not split consecutive pair');
  assertEqual(endInsertWithLegacy.removedLegs.length, 1, 'end insert still flags non-consecutive legacy leg');
  assertEqual(endInsertWithLegacy.removedLegs[0].id, 'l13', 'flagged leg is s1->s3');

  const reorderResult = computeAffectedLegsOnReorder([s1, s2, s3], [leg12, leg23], ['s2', 's1', 's3']);
  assertEqual(reorderResult.preservedLegs.length, 0, 'both legs break on [B, A, C]');
  assertEqual(reorderResult.removedLegs.length, 2, 'removedLegs reports both broken legs');
});

test('M3: isMissingRpcError matches only the named RPC and ignores internal 42883/RLS errors', () => {
  assertEqual(
    isMissingRpcError(
      { code: 'PGRST202', message: 'Could not find the function public.upsert_trip_leg in schema cache' },
      'upsert_trip_leg',
    ),
    true,
    'matches PGRST202 for upsert_trip_leg',
  );
  assertEqual(
    isMissingRpcError(
      { code: '42883', message: 'function public.delete_trip_stop_and_reindex(uuid, uuid) does not exist' },
      'delete_trip_stop_and_reindex',
    ),
    true,
    'matches 42883 naming exact RPC',
  );
  assertEqual(
    isMissingRpcError(
      { code: '42883', message: 'function public.some_internal_helper(uuid) does not exist' },
      'upsert_trip_leg',
    ),
    false,
    'does NOT treat unrelated 42883 inside RPC as missing RPC',
  );
  assertEqual(
    isMissingRpcError({ code: '42501', message: 'permission denied' }, 'upsert_trip_leg'),
    false,
    'does NOT treat 42501 as missing RPC',
  );
});

test('M2: summarizeTripMembers excludes removed members and tracks pending counts separately', () => {
  const members = [
    makeMember({ id: 'm1', displayName: 'Owner', role: 'owner', membershipStatus: 'active' }),
    makeMember({
      id: 'm2',
      displayName: 'Partial Active',
      membershipStatus: 'active',
      isMidTripJoiner: true,
    }),
    makeMember({
      id: 'm3',
      displayName: 'Pending Partial',
      membershipStatus: 'invited',
      isEarlyLeaver: true,
    }),
    makeMember({
      id: 'm4',
      displayName: 'Removed',
      membershipStatus: 'removed',
      isMidTripJoiner: true,
    }),
  ];

  const summary = summarizeTripMembers(members);
  assertEqual(summary.activeCount, 2, 'activeCount excludes invited and removed');
  assertEqual(summary.invitedCount, 1, 'invitedCount counts pending invites');
  assertEqual(summary.removedCount, 1, 'removedCount counts removed');
  assertEqual(summary.activePartialCount, 1, 'activePartialCount counts only active partial members');
  assert(
    summary.activeMembers.every((m) => m.membershipStatus === 'active'),
    'activeMembers excludes removed rows',
  );
});

test('C2: RouteSyncController drops stale Trip A fetches and mutations after switching to Trip B', () => {
  const sync = new RouteSyncController();

  // Mount on Trip A
  sync.setMounted(true);
  sync.syncContext('trip-a', true);
  // StrictMode repeated render with identical inputs does not churn state or reset active tokens
  assertEqual(sync.syncContext('trip-a', true).changed, false, 'idempotent StrictMode sync');

  const seqA = sync.beginFetch('trip-a', true);
  assert(seqA !== null, 'Trip A fetch starts');

  // Start mutation on Trip A and capture Trip A stale closure parameters
  const tokenA = sync.beginMutation('trip-a', true);
  const staleTripARefresh = (): number | null => sync.beginFetch('trip-a', true);

  // Switch rapidly to Trip B before Trip A fetch or mutation completes
  assertEqual(sync.syncContext('trip-b', true).changed, true, 'switch to Trip B registers change');

  // Begin Trip B fetch and resolve Trip B first
  const seqB = sync.beginFetch('trip-b', true);
  assert(seqB !== null, 'Trip B fetch starts');
  assertEqual(sync.canApplyFetchResult(seqB, 'trip-b'), true, 'Trip B result can apply');

  // Now delayed Trip A fetch and delayed Trip A mutation settle
  assertEqual(
    sync.canApplyFetchResult(seqA, 'trip-a'),
    false,
    'C2: delayed Trip A fetch result MUST NOT overwrite Trip B',
  );
  assertEqual(
    sync.shouldRefreshAfterMutation('trip-a'),
    false,
    'C2: delayed Trip A mutation MUST NOT trigger refresh on Trip B',
  );

  // Start an active mutation on Trip B and ensure Trip A completion cannot unlock Trip B
  const tokenB = sync.beginMutation('trip-b', true);
  assertEqual(
    sync.finishMutation(tokenA),
    false,
    'C2: delayed Trip A finishMutation MUST NOT clear Trip B active mutation',
  );
  assertEqual(
    sync.finishMutation(tokenB),
    true,
    'Trip B finishMutation releases its own token',
  );

  // Invoking stale Trip A refresh closure while Trip B is active must no-op cleanly
  assertEqual(staleTripARefresh(), null, 'C2: stale Trip A refresh closure cannot run');
  assertEqual(
    sync.canApplyFetchResult(seqB, 'trip-b'),
    true,
    'stale Trip A refresh attempt did NOT invalidate valid Trip B fetch',
  );

  // Switching to revoked/invited status blocks both reads and mutations
  sync.syncContext('trip-b', false);
  assertEqual(sync.canApplyFetchResult(seqB, 'trip-b'), false, 'revoked read access blocks stale apply');
  assertEqual(sync.beginFetch('trip-b', true), null, 'revoked state rejects fetch');

  let threwOnRevokedMutation = false;
  try {
    sync.beginMutation('trip-b', false);
  } catch {
    threwOnRevokedMutation = true;
  }
  assertEqual(threwOnRevokedMutation, true, 'mutation rejected when canReadRoute is false');
});

test('M3: sortTripStops orders deterministically by stopOrder, createdAt, then id', () => {
  const s2 = makeStop({ id: 'b', stopOrder: 2, name: 'Second', createdAt: '2026-06-01T00:00:00Z' });
  const s1b = makeStop({ id: 'z', stopOrder: 1, name: 'First-Z', createdAt: '2026-06-01T00:00:02Z' });
  const s1a = makeStop({ id: 'a', stopOrder: 1, name: 'First-A', createdAt: '2026-06-01T00:00:01Z' });
  const sorted = sortTripStops([s2, s1b, s1a]);
  assertEqual(sorted.map((s) => s.id).join(','), 'a,z,b', 'deterministic stop sort order');
});

test('M1: sumEstimatedLegCostsMinorBigInt accumulates leg costs exceeding MAX_SAFE_INTEGER without overflow', () => {
  const total = sumEstimatedLegCostsMinorBigInt([
    { estimatedCostMinor: 6000000000000000 },
    { estimatedCostMinor: 6000000000000000 },
  ]);
  assertEqual(total, 12000000000000000n, 'BigInt sum avoids MAX_SAFE_INTEGER overflow');
  assertEqual(
    formatMinorUnits(total, 'USD'),
    '$120,000,000,000,000.00',
    'formats large BigInt route leg totals accurately',
  );
});

test('M3: RouteSyncController isolates rapid Trip A->B->A subscriptions with unique nonces', () => {
  const sync = new RouteSyncController();
  sync.setMounted(true);

  sync.syncContext('trip-a', true);
  const subA1 = sync.beginSubscription('trip-a');
  assertEqual(subA1.topic, 'tripsplit-route-trip-a-1', 'initial Trip A topic uses nonce 1');

  sync.syncContext('trip-b', true);
  const subB = sync.beginSubscription('trip-b');
  assertEqual(subB.topic, 'tripsplit-route-trip-b-2', 'Trip B uses distinct topic');

  sync.syncContext('trip-a', true);
  const subA2 = sync.beginSubscription('trip-a');
  assertEqual(subA2.topic, 'tripsplit-route-trip-a-3', 're-entering Trip A gets fresh topic nonce');
  assertEqual(sync.isSubscriptionCurrent(subA1.nonce, 'trip-a'), false, 'stale Trip A subscription blocked');
  assertEqual(sync.isSubscriptionCurrent(subA2.nonce, 'trip-a'), true, 'latest Trip A subscription active');

  // Stale cleanup for subA1 must not cancel subA2
  sync.endSubscription(subA1.nonce);
  assertEqual(sync.isSubscriptionCurrent(subA2.nonce, 'trip-a'), true, 'stale cleanup cannot end newer route sub');

  sync.setMounted(false);
  assertEqual(sync.isSubscriptionCurrent(subA2.nonce, 'trip-a'), false, 'unmount invalidates route sub');
});

async function runAll(): Promise<void> {
  let passed = 0;
  for (const item of tests) {
    await item.fn();
    passed += 1;
    console.log(`PASS [${passed}/${tests.length}]: ${item.name}`);
  }
  console.log(`\nAll ${passed} domain & race-condition tests passed.`);
}

void runAll().catch((err) => {
  console.error('Test suite failed:', err);
  setTimeout(() => {
    throw err instanceof Error ? err : new Error(String(err));
  }, 0);
});
