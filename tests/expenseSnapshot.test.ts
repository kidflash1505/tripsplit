import {
  mapExpenseServiceError,
  validateAndMapExpenseSnapshotRows,
} from '../src/lib/expenseSnapshot.ts';
import { isMissingRpcError } from '../src/lib/routeFormatting.ts';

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

const TRIP_ID = '22222222-2222-4222-8222-222222222201';

function buildRawExpense(
  index: number,
  overrides?: Record<string, unknown>,
): Record<string, unknown> {
  const expenseId = `eeeeeeee-eeee-4eee-8eee-${String(index).padStart(12, '0')}`;
  return {
    id: expenseId,
    trip_id: TRIP_ID,
    stop_id: null,
    title: `Expense #${index}`,
    amount_minor: '1000',
    currency: 'JPY',
    category: 'food',
    paid_by_member_id: '33333333-3333-4333-8333-333333333301',
    expense_date: '2026-08-05',
    split_type: 'equal',
    notes: '',
    receipt_url: null,
    created_by: '11111111-1111-4111-8111-111111111101',
    created_at: '2026-08-05T12:00:00Z',
    updated_at: '2026-08-05T12:00:00Z',
    participants: [
      {
        id: `ffffffff-ffff-4fff-8fff-${String(index * 4 + 1).padStart(12, '0')}`,
        trip_id: TRIP_ID,
        expense_id: expenseId,
        member_id: '33333333-3333-4333-8333-333333333301',
        share_minor: '250',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
      {
        id: `ffffffff-ffff-4fff-8fff-${String(index * 4 + 2).padStart(12, '0')}`,
        trip_id: TRIP_ID,
        expense_id: expenseId,
        member_id: '33333333-3333-4333-8333-333333333302',
        share_minor: '250',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
      {
        id: `ffffffff-ffff-4fff-8fff-${String(index * 4 + 3).padStart(12, '0')}`,
        trip_id: TRIP_ID,
        expense_id: expenseId,
        member_id: '33333333-3333-4333-8333-333333333303',
        share_minor: '250',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
      {
        id: `ffffffff-ffff-4fff-8fff-${String(index * 4 + 4).padStart(12, '0')}`,
        trip_id: TRIP_ID,
        expense_id: expenseId,
        member_id: '33333333-3333-4333-8333-333333333304',
        share_minor: '250',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
    ],
    ...overrides,
  };
}

const tests: Array<{ name: string; fn: () => void }> = [];

function runTest(name: string, fn: () => void): void {
  tests.push({ name, fn });
}

runTest('Snapshot mapper handles empty trips cleanly', () => {
  const mapped = validateAndMapExpenseSnapshotRows([], TRIP_ID);
  assertEqual(mapped.length, 0, 'empty trip yields zero expenses');
});

runTest('Snapshot mapper handles > 1,000 participant rows (300 expenses x 4 = 1,200 participants) without truncation', () => {
  const raw = Array.from({ length: 300 }, (_, i) => buildRawExpense(i + 1));
  const mapped = validateAndMapExpenseSnapshotRows(raw, TRIP_ID);

  assertEqual(mapped.length, 300, 'all 300 expenses mapped');
  const participantCount = mapped.reduce((sum, item) => sum + item.participants.length, 0);
  assertEqual(participantCount, 1200, 'all 1,200 embedded participants preserved');
  assertEqual(mapped[0].amountMinor, 1000, 'minor unit parsed as safe integer');
  assertEqual(mapped[299].participants[3].shareMinor, 250, 'last participant share preserved');
});

runTest('Snapshot mapper handles exact split including explicit zero share', () => {
  const base = buildRawExpense(1, {
    amount_minor: '10000',
    split_type: 'exact',
    participants: [
      {
        id: 'p1',
        trip_id: TRIP_ID,
        expense_id: 'eeeeeeee-eeee-4eee-8eee-000000000001',
        member_id: 'm1',
        share_minor: '6500',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
      {
        id: 'p2',
        trip_id: TRIP_ID,
        expense_id: 'eeeeeeee-eeee-4eee-8eee-000000000001',
        member_id: 'm2',
        share_minor: '3500',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
      {
        id: 'p3',
        trip_id: TRIP_ID,
        expense_id: 'eeeeeeee-eeee-4eee-8eee-000000000001',
        member_id: 'm3',
        share_minor: '0',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
    ],
  });

  const mapped = validateAndMapExpenseSnapshotRows([base], TRIP_ID);
  assertEqual(mapped[0].participants[2].shareMinor, 0, 'zero participant share preserved');
});

runTest('Snapshot mapper rejects expenses missing participants or with incomplete/mismatched split sums', () => {
  assertThrows(
    () => validateAndMapExpenseSnapshotRows([buildRawExpense(1, { participants: [] })], TRIP_ID),
    'rejects expense with empty participants array',
  );

  const tornRead = buildRawExpense(1, {
    amount_minor: '10000',
    split_type: 'exact',
    participants: [
      {
        id: 'p1',
        trip_id: TRIP_ID,
        expense_id: 'eeeeeeee-eeee-4eee-8eee-000000000001',
        member_id: 'm1',
        share_minor: '9000',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
    ],
  });
  assertThrows(
    () => validateAndMapExpenseSnapshotRows([tornRead], TRIP_ID),
    'rejects incomplete split whose sum != amountMinor',
  );

  const badEqual = buildRawExpense(1, {
    amount_minor: '100',
    split_type: 'equal',
    participants: [
      {
        id: 'p1',
        trip_id: TRIP_ID,
        expense_id: 'eeeeeeee-eeee-4eee-8eee-000000000001',
        member_id: 'm1',
        share_minor: '60',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
      {
        id: 'p2',
        trip_id: TRIP_ID,
        expense_id: 'eeeeeeee-eeee-4eee-8eee-000000000001',
        member_id: 'm2',
        share_minor: '40',
        created_at: '2026-08-05T12:00:00Z',
        updated_at: '2026-08-05T12:00:00Z',
      },
    ],
  });
  assertThrows(
    () => validateAndMapExpenseSnapshotRows([badEqual], TRIP_ID),
    'rejects equal-split row with spread > 1 minor unit',
  );
});

runTest('Snapshot mapper rejects unsafe BigInt strings, malformed numbers, duplicates, and cross-trip leaks', () => {
  assertThrows(
    () =>
      validateAndMapExpenseSnapshotRows(
        [buildRawExpense(1, { amount_minor: '9007199254740992' })],
        TRIP_ID,
      ),
    'rejects unsafe > MAX_SAFE_INTEGER amount instead of silent zeroing',
  );

  assertThrows(
    () =>
      validateAndMapExpenseSnapshotRows(
        [buildRawExpense(1, { amount_minor: '100.50' })],
        TRIP_ID,
      ),
    'rejects decimal string minor amount',
  );

  const dupMember = buildRawExpense(1);
  (dupMember.participants as Array<Record<string, unknown>>)[1].member_id =
    (dupMember.participants as Array<Record<string, unknown>>)[0].member_id;
  assertThrows(
    () => validateAndMapExpenseSnapshotRows([dupMember], TRIP_ID),
    'rejects duplicate member_id inside participants',
  );

  assertThrows(
    () =>
      validateAndMapExpenseSnapshotRows(
        [buildRawExpense(1, { trip_id: '99999999-9999-4999-8999-999999999999' })],
        TRIP_ID,
      ),
    'rejects cross-trip expense rows',
  );
});

runTest('Error mapping handles optimistic conflict (40001), RLS payer reassignment (42501), missing RPCs, and UUID sanitization', () => {
  assertEqual(
    isMissingRpcError(
      { code: 'PGRST202', message: 'Could not find the function public.get_trip_expenses_with_participants(p_trip_id)' },
      'get_trip_expenses_with_participants',
    ),
    true,
    'detects missing read RPC cleanly',
  );
  assertEqual(
    isMissingRpcError(
      { code: 'PGRST202', message: 'Could not find the function public.update_expense_with_participants_checked(p_expense_id)' },
      'update_expense_with_participants_checked',
    ),
    true,
    'detects missing checked update RPC cleanly',
  );

  const conflictErr = mapExpenseServiceError(
    { code: '40001', message: 'Expense 1234 modified' },
    'fallback',
  );
  assert(conflictErr.message.includes('updated by another trip member'), '40001 mapped clearly');

  const rlsPayerErr = mapExpenseServiceError(
    { code: '42501', message: 'new row violates row-level security policy for table "expenses"' },
    'fallback',
  );
  assert(rlsPayerErr.message.includes('reassign who paid'), '42501 WITH CHECK mapped clearly');

  const uuidLeakErr = mapExpenseServiceError(
    {
      code: '23514',
      message: 'Member 12345678-1234-4234-8234-1234567890ab cannot participate in expense on 2026-07-04 before join_date 2026-07-05',
    },
    'fallback',
  );
  assertEqual(
    uuidLeakErr.message.includes('12345678-1234-4234-8234-1234567890ab'),
    false,
    'attendance validation message never exposes raw member UUIDs',
  );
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

console.log(`\nAll ${passed} expense snapshot & error-mapping tests passed.`);
