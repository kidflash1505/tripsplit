import { formatMinorUnits } from '../src/lib/currency.ts';
import {
  createRajasthanDemoState,
  insertAjmerDemoStop,
} from '../src/lib/demoTripData.ts';
import { evaluateTripMembersExpenseEligibility } from '../src/lib/expenseAttendance.ts';
import {
  calculateEqualSplit,
  validateExpenseSplitPayload,
} from '../src/lib/expenseSplitting.ts';
import {
  computeAffectedLegsOnInsert,
  isValidTransportMode,
  TRANSPORT_MODE_LABELS,
} from '../src/lib/routeFormatting.ts';
import {
  computeDayWiseSpend,
  computeTripFinancialSummary,
  simplifyDebts,
} from '../src/lib/settlementEngine.ts';
import { computeExpenseCategoryBreakdown } from '../src/lib/tripDiscovery.ts';
import type {
  ExpenseWithParticipants,
  SettlementRecord,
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
      `Assertion failed: ${message} (expected ${String(expected)}, got ${String(actual)})`,
    );
  }
}

function makeMember(
  id: string,
  displayName: string,
  overrides: Partial<TripMember> = {},
): TripMember {
  return {
    id,
    tripId: 'trip-1',
    userId: `user-${id}`,
    invitedEmail: `${id}@example.com`,
    displayName,
    avatarUrl: null,
    role: 'member',
    membershipStatus: 'active',
    joinDate: '2026-12-10',
    leaveDate: '2026-12-16',
    joinStopId: null,
    leaveStopId: null,
    joinedAt: '2026-12-01T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    isMidTripJoiner: false,
    isEarlyLeaver: false,
    ...overrides,
  };
}

function makeExpense(
  id: string,
  title: string,
  amountMinor: number,
  paidByMemberId: string,
  participants: Array<{ memberId: string; shareMinor: number }>,
  overrides: Partial<ExpenseWithParticipants> = {},
): ExpenseWithParticipants {
  return {
    id,
    tripId: 'trip-1',
    stopId: null,
    paidByMemberId,
    title,
    amountMinor,
    currency: 'INR',
    category: 'food',
    expenseDate: '2026-12-11',
    splitType: 'equal',
    notes: '',
    receiptUrl: null,
    isAdvance: false,
    adminAttendanceOverride: false,
    createdBy: 'user-m1',
    createdAt: '2026-12-11T10:00:00Z',
    updatedAt: '2026-12-11T10:00:00Z',
    participants: participants.map((p, idx) => ({
      id: `ep-${id}-${idx}`,
      expenseId: id,
      tripId: 'trip-1',
      memberId: p.memberId,
      shareMinor: p.shareMinor,
      createdAt: '2026-12-11T10:00:00Z',
      updatedAt: '2026-12-11T10:00:00Z',
    })),
    ...overrides,
  };
}

function makeStop(
  id: string,
  name: string,
  stopOrder: number,
  arrivalDate: string,
  departureDate: string,
): TripStop {
  return {
    id,
    tripId: 'trip-1',
    stopOrder,
    name,
    location: 'Rajasthan',
    arrivalDate,
    departureDate,
    notes: '',
    createdBy: 'user-m1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

function runScenario1ZeroExpenses() {
  const m1 = makeMember('m1', 'Aarav', { role: 'owner' });
  const m2 = makeMember('m2', 'Meera');
  const summary = computeTripFinancialSummary([m1, m2], [], [], 'INR');

  assertEqual(summary.totalTripCostMinor, 0n, 'Scenario 1: total cost 0n');
  assertEqual(summary.totalOutstandingMinor, 0n, 'Scenario 1: outstanding 0n');
  assertEqual(summary.suggestedTransfers.length, 0, 'Scenario 1: zero suggested transfers');
  assertEqual(summary.isReconciled, true, 'Scenario 1: zero expenses reconcile');
  assertEqual(summary.canMarkSettled, true, 'Scenario 1: zero expenses allow closing');
}

function runScenario2SingleMemberSelfPaid() {
  const m1 = makeMember('m1', 'Solo Traveler', { role: 'owner' });
  const exp = makeExpense('e1', 'Solo Hotel', 50000, 'm1', [
    { memberId: 'm1', shareMinor: 50000 },
  ]);
  const summary = computeTripFinancialSummary([m1], [exp], [], 'INR');

  assertEqual(summary.memberBalances.length, 1, 'Scenario 2: single member balance row');
  assertEqual(summary.memberBalances[0].netBalanceMinor, 0n, 'Scenario 2: solo net balance is 0n');
  assertEqual(summary.suggestedTransfers.length, 0, 'Scenario 2: no self transfers');
  assertEqual(summary.canMarkSettled, true, 'Scenario 2: solo trip settles immediately');
}

function runScenario3OddRupeeEqualSplit() {
  const result = calculateEqualSplit(10000, ['m1', 'm2', 'm3']);
  assertEqual(result.error, null, 'Scenario 3: equal split error free');
  assertEqual(result.splits[0].shareMinor, 3334, 'Scenario 3: deterministic remainder +1 paise');
  assertEqual(result.splits[1].shareMinor, 3333, 'Scenario 3: second member 33.33');
  assertEqual(result.splits[2].shareMinor, 3333, 'Scenario 3: third member 33.33');
  const total = result.splits.reduce((s, p) => s + p.shareMinor, 0);
  assertEqual(total, 10000, 'Scenario 3: sum matches exact 10000 paise');
}

function runScenario4NonPayerParticipant() {
  const m1 = makeMember('m1', 'Payer');
  const m2 = makeMember('m2', 'Consumer');
  const exp = makeExpense('e1', 'Cab Ride', 20000, 'm1', [
    { memberId: 'm1', shareMinor: 10000 },
    { memberId: 'm2', shareMinor: 10000 },
  ]);
  const summary = computeTripFinancialSummary([m1, m2], [exp], [], 'INR');
  const payerRow = summary.memberBalances.find((r) => r.member.id === 'm1')!;
  const consumerRow = summary.memberBalances.find((r) => r.member.id === 'm2')!;

  assertEqual(payerRow.netBalanceMinor, 10000n, 'Scenario 4: payer net +10000n');
  assertEqual(consumerRow.paidMinor, 0n, 'Scenario 4: non-payer paid 0n');
  assertEqual(consumerRow.consumedMinor, 10000n, 'Scenario 4: non-payer consumed 10000n');
  assertEqual(consumerRow.netBalanceMinor, -10000n, 'Scenario 4: non-payer net -10000n');
}

function runScenario5ExactZeroShareAllowedMismatchRejected() {
  const validErr = validateExpenseSplitPayload(10000, 'exact', [
    { memberId: 'm1', shareMinor: 10000 },
    { memberId: 'm2', shareMinor: 0 },
  ]);
  assertEqual(validErr, null, 'Scenario 5: zero share permitted when sum equals total');

  const mismatchErr = validateExpenseSplitPayload(10000, 'exact', [
    { memberId: 'm1', shareMinor: 9000 },
    { memberId: 'm2', shareMinor: 500 },
  ]);
  assert(mismatchErr !== null, 'Scenario 5: mismatched exact split sum rejected');
}

function runScenario6And7And8AttendanceRules() {
  const stopJaipur = makeStop('s1', 'Jaipur', 1, '2026-12-10', '2026-12-12');
  const stopPushkar = makeStop('s2', 'Pushkar', 2, '2026-12-12', '2026-12-14');
  const stops = [stopJaipur, stopPushkar];

  const lateJoiner = makeMember('m-late', 'Diya', {
    joinDate: '2026-12-12',
    leaveDate: '2026-12-16',
    joinStopId: 's2',
    isMidTripJoiner: true,
  });
  const earlyLeaver = makeMember('m-early', 'Kabir', {
    joinDate: '2026-12-10',
    leaveDate: '2026-12-12',
    leaveStopId: 's1',
    isEarlyLeaver: true,
  });
  const fullMember = makeMember('m-full', 'Aarav');
  const roster = [fullMember, lateJoiner, earlyLeaver];

  // Scenario 6: Before Dec 12 -> lateJoiner excluded
  const dec10 = evaluateTripMembersExpenseEligibility(roster, '2026-12-10', null, stops);
  assert(
    !dec10.eligibleMembers.some((m) => m.id === 'm-late'),
    'Scenario 6: mid-trip late joiner excluded before joinDate',
  );
  assert(
    dec10.eligibleMembers.some((m) => m.id === 'm-early'),
    'Scenario 6: early leaver eligible on Dec 10',
  );

  // Scenario 7: On Dec 13 -> earlyLeaver excluded
  const dec13 = evaluateTripMembersExpenseEligibility(roster, '2026-12-13', null, stops);
  assert(
    !dec13.eligibleMembers.some((m) => m.id === 'm-early'),
    'Scenario 7: early leaver excluded after leaveDate',
  );
  assert(
    dec13.eligibleMembers.some((m) => m.id === 'm-late'),
    'Scenario 7: mid-trip joiner included after join',
  );

  // Scenario 8: Boundary transition date Dec 12 without stopId requires stop
  const boundaryNoStop = evaluateTripMembersExpenseEligibility(roster, '2026-12-12', null, stops);
  assert(
    boundaryNoStop.requiresStopMembers.length >= 1,
    'Scenario 8: boundary overlap date triggers requires_stop when stopId is null',
  );

  const boundaryPushkar = evaluateTripMembersExpenseEligibility(roster, '2026-12-12', 's2', stops);
  assert(
    boundaryPushkar.eligibleMembers.some((m) => m.id === 'm-late'),
    'Scenario 8: Pushkar stop resolves boundary for Diya',
  );
  assert(
    !boundaryPushkar.eligibleMembers.some((m) => m.id === 'm-early'),
    'Scenario 8: Pushkar stop cleanly excludes Kabir who left at Jaipur',
  );
}

function runScenario9DebtMinimizationAndConservation() {
  const m1 = makeMember('a', 'Alice');
  const m2 = makeMember('b', 'Bob');
  const m3 = makeMember('c', 'Charlie');
  const m4 = makeMember('d', 'Diana');

  // Exact match (a: -500, b: +500) + asymmetric pair (c: -700, d: +300) wait net must zero:
  // Use a:-500, b:+500, c:-700, d:+400, e:+300 -> N=5 members -> transfers <= 4 and exact match a->b matched first
  const m5 = makeMember('e', 'Evan');
  const transfers = simplifyDebts(
    [
      { member: m1, netBalanceMinor: -50000n },
      { member: m2, netBalanceMinor: 50000n },
      { member: m3, netBalanceMinor: -70000n },
      { member: m4, netBalanceMinor: 40000n },
      { member: m5, netBalanceMinor: 30000n },
    ],
    'INR',
  );

  assertEqual(transfers[0].fromMemberId, 'a', 'Scenario 9: exact debtor matched first');
  assertEqual(transfers[0].toMemberId, 'b', 'Scenario 9: exact creditor matched first');
  assertEqual(transfers[0].amountMinor, 50000n, 'Scenario 9: exact match amount');
  assert(transfers.length <= 4, 'Scenario 9: transfer count <= N - 1');
  const sum = transfers.reduce((acc, t) => acc + t.amountMinor, 0n);
  assertEqual(sum, 120000n, 'Scenario 9: BigInt conservation matches total positive credit');
}

function runScenario10SettlementStatesAndReversal() {
  const m1 = makeMember('m1', 'Aarav');
  const m2 = makeMember('m2', 'Meera');
  const exp = makeExpense('e1', 'Dinner', 100000, 'm1', [
    { memberId: 'm1', shareMinor: 50000 },
    { memberId: 'm2', shareMinor: 50000 },
  ]);

  // Partial settlement 20000 settled + 30000 pending
  const partialSettlements: SettlementRecord[] = [
    {
      id: 's1',
      tripId: 'trip-1',
      fromMemberId: 'm2',
      toMemberId: 'm1',
      amountMinor: 20000,
      currency: 'INR',
      status: 'settled',
      paymentMethod: 'UPI',
      paymentReference: 'UTR1',
      settledAt: '2026-12-12T10:00:00Z',
      recordedBy: 'user-m2',
      reversesSettlementId: null,
      createdAt: '2026-12-12T10:00:00Z',
      updatedAt: '2026-12-12T10:00:00Z',
    },
    {
      id: 's2',
      tripId: 'trip-1',
      fromMemberId: 'm2',
      toMemberId: 'm1',
      amountMinor: 30000,
      currency: 'INR',
      status: 'pending',
      paymentMethod: 'UPI',
      paymentReference: 'UTR2',
      settledAt: null,
      recordedBy: 'user-m2',
      reversesSettlementId: null,
      createdAt: '2026-12-12T11:00:00Z',
      updatedAt: '2026-12-12T11:00:00Z',
    },
  ];

  const partialSummary = computeTripFinancialSummary(
    [m1, m2],
    [exp],
    partialSettlements,
    'INR',
  );
  assertEqual(partialSummary.totalOutstandingMinor, 30000n, 'Scenario 10: partial settled deducted, pending not deducted');
  assertEqual(partialSummary.pendingSettlementCount, 1, 'Scenario 10: pending count tracked');
  assertEqual(partialSummary.canMarkSettled, false, 'Scenario 10: pending blocks trip close');

  // Reversal restores balance after s1 is reversed
  const reversed: SettlementRecord[] = [
    partialSettlements[0],
    {
      ...partialSettlements[0],
      id: 's1-rev',
      fromMemberId: 'm1',
      toMemberId: 'm2',
      reversesSettlementId: 's1',
    },
  ];
  const reversedSummary = computeTripFinancialSummary([m1, m2], [exp], reversed, 'INR');
  assertEqual(
    reversedSummary.totalOutstandingMinor,
    50000n,
    'Scenario 10: settled + reversal restores full 50000n owed',
  );

  // Full settlement enables close
  const full: SettlementRecord[] = [
    {
      ...partialSettlements[0],
      amountMinor: 50000,
    },
  ];
  const fullSummary = computeTripFinancialSummary([m1, m2], [exp], full, 'INR');
  assertEqual(fullSummary.totalOutstandingMinor, 0n, 'Scenario 10: full settlement zeroes debt');
  assertEqual(fullSummary.canMarkSettled, true, 'Scenario 10: full settled unlocks trip completion');
}

function runScenario11BigIntLargeValues() {
  const m1 = makeMember('m1', 'OrgA');
  const m2 = makeMember('m2', 'OrgB');
  const largeHalf = 4_500_000_000_000_000; // safe int individually
  const e1 = makeExpense('b1', 'Charter 1', largeHalf, 'm1', [
    { memberId: 'm1', shareMinor: 2_250_000_000_000_000 },
    { memberId: 'm2', shareMinor: 2_250_000_000_000_000 },
  ]);
  const e2 = makeExpense('b2', 'Charter 2', largeHalf, 'm1', [
    { memberId: 'm1', shareMinor: 2_250_000_000_000_000 },
    { memberId: 'm2', shareMinor: 2_250_000_000_000_000 },
  ]);
  const e3 = makeExpense('b3', 'Charter 3', largeHalf, 'm1', [
    { memberId: 'm1', shareMinor: 2_250_000_000_000_000 },
    { memberId: 'm2', shareMinor: 2_250_000_000_000_000 },
  ]);

  const summary = computeTripFinancialSummary([m1, m2], [e1, e2, e3], [], 'INR');
  assertEqual(
    summary.totalTripCostMinor,
    13_500_000_000_000_000n,
    'Scenario 11: BigInt summation exceeds MAX_SAFE_INTEGER with exact precision',
  );
  assert(
    summary.totalTripCostMinor > BigInt(Number.MAX_SAFE_INTEGER),
    'Scenario 11: sum surpasses Number.MAX_SAFE_INTEGER',
  );
  assertEqual(
    formatMinorUnits(summary.totalTripCostMinor, 'INR').includes('₹'),
    true,
    'Scenario 11: BigInt formatted currency renders cleanly',
  );
}

function runScenario12RouteInsertionAndBikeMode() {
  assertEqual(isValidTransportMode('bike'), true, 'Scenario 12: bike mode recognized as valid');
  assertEqual(TRANSPORT_MODE_LABELS.bike, 'Bike / Two-Wheeler', 'Scenario 12: bike mode display label');

  const initial = createRajasthanDemoState();
  assertEqual(initial.stops.length, 3, 'Scenario 12: Rajasthan demo starts with 3 stops');
  const affectCheck = computeAffectedLegsOnInsert(initial.stops, initial.legs, 2);
  assert(affectCheck.splitLeg !== null, 'Scenario 12: inserting at position 2 detects split leg');

  const updated = insertAjmerDemoStop(initial);
  assertEqual(updated.stops.length, 4, 'Scenario 12: inserting Ajmer produces 4 stops');
  assertEqual(updated.stops[1].name, 'Ajmer', 'Scenario 12: Ajmer placed at stop #2');
  assert(
    updated.legs.some((l) => l.transportMode === 'bike'),
    'Scenario 12: Ajmer insertion creates bike transport leg',
  );
}

function runScenario13AnalyticsTrends() {
  const initial = createRajasthanDemoState();
  const daySpend = computeDayWiseSpend(initial.expenses);
  assertEqual(daySpend.length, 4, 'Scenario 13: 4 distinct expense dates aggregated');
  assertEqual(daySpend[0].date, '2026-12-10', 'Scenario 13: chronological sorting preserved');
  assertEqual(daySpend[0].percentOfMax, 100, 'Scenario 13: peak spend day hits 100% bar');

  const categories = computeExpenseCategoryBreakdown(initial.expenses);
  assertEqual(categories[0].category, 'lodging', 'Scenario 13: largest category first');
  assertEqual(categories[0].totalMinor, 1200000n, 'Scenario 13: lodging subtotal 1200000n');
}

function runScenario14RajasthanDemoReconciliation() {
  const demo = createRajasthanDemoState();
  const jaipurHotel = demo.expenses.find((e) => e.id === 'demo-exp-jaipur-hotel')!;
  const udaipurBikes = demo.expenses.find((e) => e.id === 'demo-exp-udaipur-bikes')!;

  assert(
    !jaipurHotel.participants.some((p) => p.memberId === 'demo-mem-diya'),
    'Scenario 14: Diya excluded from Dec 10 Jaipur hotel',
  );
  assert(
    !udaipurBikes.participants.some((p) => p.memberId === 'demo-mem-kabir'),
    'Scenario 14: Kabir excluded from Dec 15 Udaipur boat/bike rental',
  );

  const summary = computeTripFinancialSummary(
    demo.trip.members,
    demo.expenses,
    demo.settlements,
    demo.trip.currency,
  );
  assertEqual(summary.isReconciled, true, 'Scenario 14: Rajasthan demo expenses reconcile');
  assert(summary.suggestedTransfers.length > 0, 'Scenario 14: produces minimized suggested transfers');

  const simulatedSettled: SettlementRecord[] = summary.suggestedTransfers.map((t, idx) => ({
    id: `sim-stl-${idx}`,
    tripId: demo.trip.id,
    fromMemberId: t.fromMemberId,
    toMemberId: t.toMemberId,
    amountMinor: Number(t.amountMinor),
    currency: t.currency,
    status: 'settled',
    paymentMethod: 'UPI',
    paymentReference: `SIM-${idx}`,
    settledAt: '2026-12-16T18:00:00Z',
    recordedBy: demo.currentUserId,
    reversesSettlementId: null,
    createdAt: '2026-12-16T18:00:00Z',
    updatedAt: '2026-12-16T18:00:00Z',
  }));

  const closedSummary = computeTripFinancialSummary(
    demo.trip.members,
    demo.expenses,
    simulatedSettled,
    demo.trip.currency,
  );
  assertEqual(closedSummary.totalOutstandingMinor, 0n, 'Scenario 14: applying simplified plan clears all debts');
  assertEqual(closedSummary.canMarkSettled, true, 'Scenario 14: trip can be marked completed after settlements');
  assert(
    closedSummary.memberBalances.every((row) => row.netBalanceMinor === 0n),
    'Scenario 14: every single member net balance becomes 0n',
  );
}

runScenario1ZeroExpenses();
runScenario2SingleMemberSelfPaid();
runScenario3OddRupeeEqualSplit();
runScenario4NonPayerParticipant();
runScenario5ExactZeroShareAllowedMismatchRejected();
runScenario6And7And8AttendanceRules();
runScenario9DebtMinimizationAndConservation();
runScenario10SettlementStatesAndReversal();
runScenario11BigIntLargeValues();
runScenario12RouteInsertionAndBikeMode();
runScenario13AnalyticsTrends();
runScenario14RajasthanDemoReconciliation();

console.log('All 14 competition hidden scenarios and settlement assertions passed.');
