import {
  formatMinorUnits,
  parseStrictMinorUnits,
  toSafeIntegerMinor,
} from '../src/lib/currency.ts';
import {
  calculateEqualSplit,
  EXPENSE_CATEGORIES,
  isValidExpenseCategory,
  isValidSplitType,
  parseAndValidateExactSplitInputs,
  parseExpenseAmountToMinorUnits,
  sumExpenseAmountsMinor,
  sumExpenseAmountsMinorBigInt,
  validateExactSplit,
  validateExpenseSplitPayload,
} from '../src/lib/expenseSplitting.ts';
import {
  ExpenseSyncController,
  resolveVisibleExpenseState,
} from '../src/lib/expenseSyncState.ts';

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

function assertThrows(fn: () => unknown, message: string): void {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  assert(threw, message);
}

const tests: Array<{ name: string; fn: () => void }> = [];

function runTest(name: string, fn: () => void): void {
  tests.push({ name, fn });
}

// ---------------------------------------------------------------------------
// Equal & exact splitting tests
// ---------------------------------------------------------------------------

runTest('Equal split: INR ₹100.00 (10000 paise) across 3 sorted member IDs yields 3334, 3333, 3333', () => {
  const res1 = calculateEqualSplit(10000, ['member-c', 'member-a', 'member-b']);
  const res2 = calculateEqualSplit(10000, ['member-b', 'member-c', 'member-a']);

  assertEqual(res1.error, null, 'no error on first permutation');
  assertEqual(res2.error, null, 'no error on second permutation');
  assertEqual(JSON.stringify(res1.splits), JSON.stringify(res2.splits), 'deterministic across input order');
  assertEqual(res1.splits[0].memberId, 'member-a', 'sorted first ID receives remainder');
  assertEqual(res1.splits[0].shareMinor, 3334, 'first sorted member gets ₹33.34');
  assertEqual(res1.splits[1].shareMinor, 3333, 'second sorted member gets ₹33.33');
  assertEqual(res1.splits[2].shareMinor, 3333, 'third sorted member gets ₹33.33');

  const total = res1.splits.reduce((acc, s) => acc + s.shareMinor, 0);
  assertEqual(total, 10000, 'exact minor-unit sum preservation');
});

runTest('Equal split: amount smaller than participant count (2 minor units across 3 members)', () => {
  const res = calculateEqualSplit(2, ['m3', 'm1', 'm2']);
  assertEqual(res.error, null, 'valid minor unit split');
  assertEqual(res.splits[0].memberId, 'm1', 'm1 first');
  assertEqual(res.splits[0].shareMinor, 1, 'm1 gets 1');
  assertEqual(res.splits[1].shareMinor, 1, 'm2 gets 1');
  assertEqual(res.splits[2].shareMinor, 0, 'm3 gets 0 (non-negative, diff <= 1)');
  assertEqual(
    res.splits.reduce((sum, s) => sum + s.shareMinor, 0),
    2,
    'sum equals original amount',
  );
});

runTest('Equal split: exact division distributes evenly with zero remainder', () => {
  const res = calculateEqualSplit(6000, ['u3', 'u1', 'u2']);
  assertEqual(res.error, null, 'no error');
  assert(res.splits.every((s) => s.shareMinor === 2000), 'every member gets 2000');
});

runTest('Equal split: supports 0-decimal (JPY) and 3-decimal (BHD) currencies cleanly', () => {
  const jpy = parseExpenseAmountToMinorUnits('1000', 'JPY');
  assertEqual(jpy.error, null, 'JPY whole units accepted');
  assertEqual(jpy.minorUnits, 1000, 'JPY minor unit equals yen');

  const jpyBad = parseExpenseAmountToMinorUnits('1000.50', 'JPY');
  assert(jpyBad.error !== null, 'JPY decimal rejected');

  const jpySplit = calculateEqualSplit(jpy.minorUnits as number, ['a', 'b', 'c']);
  assertEqual(jpySplit.splits[0].shareMinor, 334, 'JPY 334');
  assertEqual(jpySplit.splits[1].shareMinor, 333, 'JPY 333');
  assertEqual(jpySplit.splits[2].shareMinor, 333, 'JPY 333');

  const bhd = parseExpenseAmountToMinorUnits('10.000', 'BHD');
  assertEqual(bhd.error, null, 'BHD 3 decimals accepted');
  assertEqual(bhd.minorUnits, 10000, 'BHD fils exact');

  const bhdBad = parseExpenseAmountToMinorUnits('10.1234', 'BHD');
  assert(bhdBad.error !== null, 'BHD >3 decimals rejected');

  const bhdSplit = calculateEqualSplit(bhd.minorUnits as number, ['m1', 'm2', 'm3']);
  assertEqual(
    bhdSplit.splits.reduce((acc, s) => acc + s.shareMinor, 0),
    10000,
    'BHD split sums to 10000 fils',
  );
});

runTest('Equal split: rejects empty participant set, duplicate IDs, and unsafe/non-positive amounts', () => {
  assert(calculateEqualSplit(500, []).error !== null, 'empty participants rejected');
  assert(calculateEqualSplit(500, ['m1', 'm1']).error !== null, 'duplicate participant IDs rejected');
  assert(calculateEqualSplit(500, ['']).error !== null, 'blank ID rejected');
  assert(calculateEqualSplit(0, ['m1']).error !== null, 'zero amount rejected');
  assert(calculateEqualSplit(-100, ['m1']).error !== null, 'negative amount rejected');
  assert(calculateEqualSplit(12.5, ['m1']).error !== null, 'non-integer float amount rejected');
  assert(
    calculateEqualSplit(Number.MAX_SAFE_INTEGER + 1, ['m1']).error !== null,
    'unsafe integer rejected',
  );
});

runTest('Exact split: validates exact allocation including zero share', () => {
  const res = validateExactSplit(10000, [
    { memberId: 'm1', shareMinor: 6500 },
    { memberId: 'm2', shareMinor: 3500 },
    { memberId: 'm3', shareMinor: 0 },
  ]);
  assertEqual(res.error, null, 'valid exact allocation');
  assertEqual(res.sumMinor, 10000, 'sumMinor matches total');
  assertEqual(res.remainingMinor, 0, 'remainingMinor is 0');
});

runTest('Exact split: detects under-allocation, over-allocation, negative shares, duplicate IDs, and overflow', () => {
  const under = validateExactSplit(1000, [
    { memberId: 'm1', shareMinor: 400 },
    { memberId: 'm2', shareMinor: 500 },
  ]);
  assert(under.error !== null, 'under-allocation rejected');
  assertEqual(under.remainingMinor, 100, '100 remaining');

  const over = validateExactSplit(1000, [
    { memberId: 'm1', shareMinor: 700 },
    { memberId: 'm2', shareMinor: 500 },
  ]);
  assert(over.error !== null, 'over-allocation rejected');
  assertEqual(over.remainingMinor, -200, '-200 remaining');

  const neg = validateExactSplit(1000, [
    { memberId: 'm1', shareMinor: 1200 },
    { memberId: 'm2', shareMinor: -200 },
  ]);
  assert(neg.error !== null, 'negative share rejected');

  const dup = validateExactSplit(1000, [
    { memberId: 'm1', shareMinor: 500 },
    { memberId: 'm1', shareMinor: 500 },
  ]);
  assert(dup.error !== null, 'duplicate participant rejected');

  const overflow = validateExactSplit(1000, [
    { memberId: 'm1', shareMinor: Number.MAX_SAFE_INTEGER },
    { memberId: 'm2', shareMinor: 1 },
  ]);
  assert(overflow.error !== null, 'sum exceeding MAX_SAFE_INTEGER rejected');
  assertEqual(overflow.sumMinor, null, 'overflow clears sumMinor cleanly');
});

runTest('Exact split inputs: detects invalid decimal precision, negative -0, and parses blank share as 0', () => {
  const badUsd = parseAndValidateExactSplitInputs(
    5000,
    ['m1', 'm2'],
    { m1: '25.125', m2: '24.875' },
    'USD',
  );
  assert(badUsd.shareErrorsByMemberId.m1 !== undefined, 'USD 3rd decimal flagged per participant');
  assert(badUsd.error !== null, 'combined evaluation has error');

  const negZero = parseExpenseAmountToMinorUnits('-0', 'USD', { allowZero: true, fieldLabel: 'Share' });
  assert(negZero.error !== null, 'negative zero share string rejected');

  const validBhd = parseAndValidateExactSplitInputs(
    5000,
    ['m1', 'm2', 'm3'],
    { m1: '3.250', m2: '1.750', m3: '' },
    'BHD',
  );
  assertEqual(validBhd.error, null, 'BHD 3 decimals + blank zero share accepted');
  assertEqual(validBhd.allocatedMinor, 5000, 'BHD sum is 5000');
  assertEqual(validBhd.remainingMinor, 0, 'BHD remaining is 0');
});

runTest('Payload guard, category/split validators, and clean oversized error text', () => {
  assertEqual(EXPENSE_CATEGORIES.length, 6, 'all 6 expense categories present');
  assert(isValidExpenseCategory('lodging') && !isValidExpenseCategory('flights'), 'category enum checked');
  assert(isValidSplitType('equal') && isValidSplitType('exact') && !isValidSplitType('percent'), 'split enum checked');

  const invalidEqualSpread = validateExpenseSplitPayload(100, 'equal', [
    { memberId: 'a', shareMinor: 60 },
    { memberId: 'b', shareMinor: 40 },
  ]);
  assert(invalidEqualSpread !== null, 'equal split spread > 1 minor unit rejected matching DB trigger');

  const tooLarge = parseExpenseAmountToMinorUnits('999999999999999999', 'USD', {
    fieldLabel: 'Expense amount',
  });
  assertEqual(tooLarge.error, 'Expense amount is too large.', 'no doubled word in oversized message');
});

// ---------------------------------------------------------------------------
// BigInt integrity & currency formatting tests (C3)
// ---------------------------------------------------------------------------

runTest('C3: strict minor-unit parsing rejects unsafe integers, malformed strings, floats, and negatives', () => {
  assertEqual(
    parseStrictMinorUnits(Number.MAX_SAFE_INTEGER),
    Number.MAX_SAFE_INTEGER,
    'accepts exact MAX_SAFE_INTEGER',
  );
  assertEqual(
    parseStrictMinorUnits('9007199254740991'),
    Number.MAX_SAFE_INTEGER,
    'accepts string MAX_SAFE_INTEGER',
  );

  assertThrows(
    () => parseStrictMinorUnits('9007199254740992'),
    'rejects string exceeding MAX_SAFE_INTEGER instead of zeroing',
  );
  assertThrows(
    () => toSafeIntegerMinor('9007199254740992'),
    'toSafeIntegerMinor rejects unsafe string instead of returning 0',
  );
  assertThrows(
    () => toSafeIntegerMinor('not-a-number'),
    'toSafeIntegerMinor rejects malformed numeric string instead of returning 0',
  );
  assertThrows(
    () => toSafeIntegerMinor('12.50'),
    'toSafeIntegerMinor rejects decimal string',
  );
  assertThrows(
    () => toSafeIntegerMinor(12.5),
    'toSafeIntegerMinor rejects fractional float',
  );
  assertThrows(
    () => toSafeIntegerMinor(Number.NaN),
    'toSafeIntegerMinor rejects NaN',
  );
  assertThrows(
    () => parseStrictMinorUnits(-1, { allowNegative: false }),
    'rejects negative when prohibited',
  );
  assertThrows(
    () => parseStrictMinorUnits(0, { allowZero: false }),
    'rejects zero when prohibited',
  );
  assertThrows(
    () => formatMinorUnits(Number.MAX_SAFE_INTEGER + 1, 'USD'),
    'formatMinorUnits rejects unsafe JS number instead of displaying corrupt value',
  );
});

runTest('C3: BigInt summation accumulates exact totals > MAX_SAFE_INTEGER without clamping', () => {
  const expenses = [
    { amountMinor: 6000000000000000 },
    { amountMinor: 6000000000000000 },
  ];

  const exactBig = sumExpenseAmountsMinorBigInt(expenses);
  assertEqual(exactBig, 12000000000000000n, 'BigInt sum preserves exact 12 quadrillion total');
  assertEqual(
    formatMinorUnits(exactBig, 'USD'),
    '$120,000,000,000,000.00',
    'BigInt formatting preserves full exact digits',
  );

  assertThrows(
    () => sumExpenseAmountsMinor(expenses),
    'sumExpenseAmountsMinor throws RangeError instead of silently clamping to MAX_SAFE_INTEGER',
  );
  assertEqual(
    sumExpenseAmountsMinor([{ amountMinor: 1200 }, { amountMinor: 350 }]),
    1550,
    'safe integer sum returns number cleanly',
  );
});

runTest('C3: Currency formatting verified for INR, USD, EUR, JPY, BHD, KWD, OMR, and TND', () => {
  assertEqual(formatMinorUnits(10050, 'INR'), '₹100.50', 'INR formatting');
  assertEqual(formatMinorUnits(10050, 'USD'), '$100.50', 'USD formatting');
  assertEqual(formatMinorUnits(10050, 'EUR'), '€100.50', 'EUR formatting');
  assertEqual(formatMinorUnits(1000, 'JPY'), '¥1,000', 'JPY zero-decimal formatting');
  assertEqual(formatMinorUnits(10250, 'BHD'), 'BHD\u00a010.250', 'BHD three-decimal formatting');
  assertEqual(formatMinorUnits(10250, 'KWD'), 'KWD\u00a010.250', 'KWD three-decimal formatting');
  assertEqual(formatMinorUnits(10250, 'OMR'), 'OMR\u00a010.250', 'OMR three-decimal formatting');
  assertEqual(formatMinorUnits(10250, 'TND'), 'TND\u00a010.250', 'TND three-decimal formatting');
  assertEqual(formatMinorUnits(-2500, 'USD'), '-$25.00', 'negative USD sign formatting');
});

// ---------------------------------------------------------------------------
// Sync & Realtime subscription race tests (H1/H3/F5)
// ---------------------------------------------------------------------------

runTest('ExpenseSyncController drops stale Trip A fetch, mutation, and reused Realtime topic cleanups', () => {
  const sync = new ExpenseSyncController();
  sync.setMounted(true);

  sync.syncContext('trip-a', true);
  const subA1 = sync.beginSubscription('trip-a');
  assertEqual(subA1.topic, 'tripsplit-expenses-trip-a-1', 'first trip-a subscription gets unique nonce');
  const seqA = sync.beginFetch('trip-a', true);
  assert(seqA !== null, 'trip A fetch started');
  const mutA = sync.beginMutation('trip-a', true);

  // Rapid switch A -> B -> A
  sync.syncContext('trip-b', true);
  const subB = sync.beginSubscription('trip-b');
  assertEqual(subA1.topic === subB.topic, false, 'unique topics across trips');

  sync.syncContext('trip-a', true);
  const subA2 = sync.beginSubscription('trip-a');
  assertEqual(subA2.topic, 'tripsplit-expenses-trip-a-3', 'rapid Trip A->B->A creates distinct channel topic');
  assertEqual(sync.isSubscriptionCurrent(subA1.nonce, 'trip-a'), false, 'old Trip A subscription stale');
  assertEqual(sync.isSubscriptionCurrent(subA2.nonce, 'trip-a'), true, 'new Trip A subscription active');

  // Late cleanup for old Trip A channel must NOT cancel new Trip A subscription
  sync.endSubscription(subA1.nonce);
  assertEqual(sync.isSubscriptionCurrent(subA2.nonce, 'trip-a'), true, 'stale cleanup cannot end newer subscription');

  assertEqual(sync.canApplyFetchResult(seqA, 'trip-a'), false, 'stale trip A fetch rejected');
  assertEqual(sync.finishMutation(mutA), false, 'stale trip A mutation token invalidated across switch');

  // Scoped visible state hides prior trip errors / expenses during switch frame
  const switchingView = resolveVisibleExpenseState(
    {
      tripId: 'trip-a',
      expenses: [{ id: 'e1' }],
      isLoading: false,
      error: 'Old Trip A error',
      mutatingTripId: 'trip-a',
    },
    'trip-b',
    true,
  );
  assertEqual(switchingView.isLoading, true, 'shows loading during switch instead of empty flash');
  assertEqual(switchingView.error, null, 'hides prior trip error on switch frame');
  assertEqual(switchingView.isMutating, false, 'hides prior trip mutating flag on switch frame');
  assertEqual(switchingView.expenses.length, 0, 'hides prior trip expenses on switch frame');

  sync.setMounted(false);
  assertEqual(sync.isSubscriptionCurrent(subA2.nonce, 'trip-a'), false, 'unmounted invalidates subscriptions');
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

console.log(`\nAll ${passed} expense splitting, BigInt & sync tests passed.`);
