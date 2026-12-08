import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATOMIC_ROUTE_RPC_MISSING_MESSAGE,
  createTripStop,
  deleteTripLeg,
  deleteTripStop,
  fetchTripRoute,
  reorderTripStops,
  updateTripStop,
  upsertTripLeg,
} from '../src/services/routeService.ts';
import {
  createTripExpense,
  deleteTripExpense,
  fetchTripExpenses,
  updateTripExpense,
} from '../src/services/expensesService.ts';
import {
  createTripSettlement,
  fetchTripSettlements,
  reverseTripSettlement,
  updateTripSettlementStatus,
} from '../src/services/settlementsService.ts';
import type { SupabaseClientLike } from '../src/lib/supabaseRegistry.ts';
import type { SettlementRecord, TripStop } from '../src/types/trip.ts';

const stops: TripStop[] = [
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
    name: 'Pushkar',
    location: 'Rajasthan',
    arrivalDate: '2026-12-12',
    departureDate: '2026-12-14',
    notes: '',
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:01Z',
    updatedAt: '2026-12-01T00:00:01Z',
  },
  {
    id: 's3',
    tripId: 't1',
    stopOrder: 3,
    name: 'Udaipur',
    location: 'Rajasthan',
    arrivalDate: '2026-12-14',
    departureDate: '2026-12-16',
    notes: '',
    createdBy: 'u1',
    createdAt: '2026-12-01T00:00:02Z',
    updatedAt: '2026-12-01T00:00:02Z',
  },
];

test('routeService handles parallel route fetch, stop insert-between fallback safety, bike leg upsert, and unauthorized delete', async () => {
  const client = {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          order: () =>
            table === 'trip_stops'
              ? {
                  order: async () => ({
                    data: [
                      {
                        id: 's1',
                        trip_id: 't1',
                        stop_order: 1,
                        name: 'Jaipur',
                        location: 'RJ',
                        arrival_date: '2026-12-10',
                        departure_date: '2026-12-12',
                        notes: '',
                        created_by: 'u1',
                        created_at: '2026-12-01T00:00:00Z',
                        updated_at: '2026-12-01T00:00:00Z',
                      },
                    ],
                    error: null,
                  }),
                }
              : Promise.resolve({
                  data: [
                    {
                      id: 'l1',
                      trip_id: 't1',
                      from_stop_id: 's1',
                      to_stop_id: 's2',
                      transport_mode: 'bike',
                      duration_minutes: 150,
                      distance_km: '145.5',
                      estimated_cost_minor: '120000',
                      carrier: 'Royal Enfield',
                      booking_ref: null,
                      notes: '',
                      created_by: 'u1',
                      created_at: '2026-12-01T00:00:00Z',
                      updated_at: '2026-12-01T00:00:00Z',
                    },
                  ],
                  error: null,
                }),
        }),
      }),
      insert: () => ({ select: () => ({ single: async () => ({ data: { id: 's-append' }, error: null }) }) }),
      delete: () => ({
        eq: () => ({
          eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        }),
      }),
    }),
    rpc: async (fn: string) => {
      if (fn === 'insert_trip_stop_at_position' || fn === 'reorder_trip_stops') {
        return { data: null, error: { code: 'PGRST202', message: `Could not find function ${fn}` } };
      }
      if (fn === 'delete_trip_stop_and_reindex') {
        return { data: null, error: null };
      }
      return { data: 'leg-bike-1', error: null };
    },
  } as unknown as SupabaseClientLike;

  const route = await fetchTripRoute('t1', client);
  assert.equal(route.stops.length, 1);
  assert.equal(route.legs[0].transportMode, 'bike');
  assert.equal(route.legs[0].distanceKm, 145.5);

  await assert.rejects(
    () =>
      createTripStop(
        't1',
        'u1',
        { name: 'Ajmer', location: 'RJ', arrivalDate: '2026-12-12', departureDate: '2026-12-12', notes: '', position: 2 },
        stops,
        client,
      ),
    new RegExp(ATOMIC_ROUTE_RPC_MISSING_MESSAGE.slice(0, 30)),
  );

  const appendedId = await createTripStop(
    't1',
    'u1',
    { name: 'Jodhpur', location: 'RJ', arrivalDate: '2026-12-16', departureDate: '2026-12-17', notes: '' },
    stops,
    client,
  );
  assert.equal(appendedId, 's-append');

  await assert.rejects(
    () =>
      upsertTripLeg(
        't1',
        { fromStopId: 's1', toStopId: 's3', transportMode: 'bike', durationMinutes: 60, distanceKm: 50, estimatedCostMinor: 500, carrier: null, bookingRef: null, notes: '' },
        null,
        stops,
        client,
      ),
    /consecutive stops/i,
  );

  const legId = await upsertTripLeg(
    't1',
    { fromStopId: 's1', toStopId: 's2', transportMode: 'bike', durationMinutes: 150, distanceKm: 145.5, estimatedCostMinor: 120000, carrier: 'Royal Enfield', bookingRef: null, notes: '' },
    null,
    stops,
    client,
  );
  assert.equal(legId, 'leg-bike-1');

  assert.deepEqual(await deleteTripStop('t1', 's2', client), { reindexed: true });
  await assert.rejects(() => reorderTripStops('t1', ['s2', 's1'], client), /migration/i);
  await assert.rejects(() => deleteTripLeg('t1', 'l1', client), /lack permission/i);
  await updateTripStop('t1', 's1', { name: 'Jaipur Pink City', location: 'RJ', arrivalDate: '2026-12-10', departureDate: '2026-12-12', notes: '' }, stops, client);
});

test('expensesService routes v1/v2 RPCs, falls back cleanly, maps 40001 concurrency conflicts, and guards deletes', async () => {
  const rpcLog: string[] = [];
  const client = {
    from: () => ({
      delete: () => ({
        eq: () => ({
          eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        }),
      }),
    }),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcLog.push(fn);
      if (fn === 'get_trip_expenses_with_participants') {
        return {
          data: [
            {
              id: 'e1',
              trip_id: 't1',
              stop_id: 's1',
              title: 'Hotel',
              amount_minor: 30000,
              currency: 'INR',
              category: 'lodging',
              paid_by_member_id: 'm1',
              expense_date: '2026-12-10',
              split_type: 'equal',
              is_advance: true,
              admin_attendance_override: false,
              notes: '',
              receipt_url: null,
              created_by: 'u1',
              created_at: '2026-12-10T00:00:00Z',
              updated_at: '2026-12-10T00:00:00Z',
              participants: [
                { id: 'ep1', trip_id: 't1', expense_id: 'e1', member_id: 'm1', share_minor: 15000, created_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T00:00:00Z' },
                { id: 'ep2', trip_id: 't1', expense_id: 'e1', member_id: 'm2', share_minor: 15000, created_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T00:00:00Z' },
              ],
            },
          ],
          error: null,
        };
      }
      if (fn === 'update_expense_with_participants_v2' && args.p_expense_id === 'e-fallback') {
        return { data: null, error: { code: 'PGRST202', message: 'Could not find update_expense_with_participants_v2' } };
      }
      if (fn === 'update_expense_with_participants_checked' && args.p_expense_id === 'e-conflict') {
        return { data: null, error: { code: '40001', message: 'Expense was modified by another trip member' } };
      }
      return { data: 'e-saved', error: null };
    },
  } as unknown as SupabaseClientLike;

  const loaded = await fetchTripExpenses('t1', client);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].isAdvance, true);

  const validInput = {
    title: 'Dinner',
    amountMinor: 20000,
    category: 'food' as const,
    paidByMemberId: 'm1',
    expenseDate: '2026-12-11',
    splitType: 'equal' as const,
    stopId: null as string | null,
    participants: [
      { memberId: 'm1', shareMinor: 10000 },
      { memberId: 'm2', shareMinor: 10000 },
    ],
    notes: '',
  };

  assert.equal(await createTripExpense('t1', validInput, client), 'e-saved');
  assert.equal(rpcLog.at(-1), 'create_expense_with_participants');

  assert.equal(await createTripExpense('t1', { ...validInput, isAdvance: true }, client), 'e-saved');
  assert.equal(rpcLog.at(-1), 'create_expense_with_participants_v2');

  // Falls back to checked RPC when v2 is missing and flags are false
  assert.equal(
    await updateTripExpense('e-fallback', { ...validInput, isAdvance: false, adminAttendanceOverride: false }, client),
    'e-saved',
  );
  assert.equal(rpcLog.at(-1), 'update_expense_with_participants_checked');

  // Concurrency conflict mapped cleanly
  await assert.rejects(
    () => updateTripExpense('e-conflict', validInput, client),
    /updated by another trip member/i,
  );

  // Invalid receipt URL rejected client-side
  await assert.rejects(
    () => createTripExpense('t1', { ...validInput, receiptUrl: 'javascript:alert(1)' }, client),
    /http:\/\/ or https:\/\//i,
  );

  // Unauthorized delete returns friendly error
  await assert.rejects(() => deleteTripExpense('t1', 'e1', client), /lack permission/i);
});

test('settlementsService validates transfers, pending->cancelled trigger rules, and immutable reversals', async () => {
  const capturedUpdates: Array<Record<string, unknown>> = [];
  const capturedInserts: Array<Record<string, unknown>> = [];

  const client = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [
              {
                id: 'stl-1',
                trip_id: 't1',
                from_member_id: 'm2',
                to_member_id: 'm1',
                amount_minor: 5000,
                currency: 'INR',
                status: 'settled',
                payment_method: 'UPI',
                payment_reference: 'UTR123',
                settled_at: '2026-12-12T00:00:00Z',
                recorded_by: 'u1',
                reverses_settlement_id: null,
                created_at: '2026-12-12T00:00:00Z',
                updated_at: '2026-12-12T00:00:00Z',
              },
            ],
            error: null,
          }),
        }),
      }),
      insert: (payload: Record<string, unknown>) => {
        capturedInserts.push(payload);
        return { select: () => ({ single: async () => ({ data: { id: 'stl-new' }, error: null }) }) };
      },
      update: (payload: Record<string, unknown>) => {
        capturedUpdates.push(payload);
        return {
          eq: () => ({
            eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: 'stl-1' }, error: null }) }) }),
          }),
        };
      },
    }),
    rpc: async () => ({ data: null, error: null }),
  } as unknown as SupabaseClientLike;

  const list = await fetchTripSettlements('t1', client);
  assert.equal(list.length, 1);
  assert.equal(list[0].amountMinor, 5000);

  await assert.rejects(
    () => createTripSettlement('t1', 'u1', 'INR', { fromMemberId: 'm1', toMemberId: 'm1', amountMinor: 100 }, client),
    /different trip members/i,
  );
  await assert.rejects(
    () => createTripSettlement('t1', 'u1', 'INR', { fromMemberId: 'm1', toMemberId: 'm2', amountMinor: 0 }, client),
    /positive amount/i,
  );

  assert.equal(
    await createTripSettlement('t1', 'u1', 'inr', { fromMemberId: 'm2', toMemberId: 'm1', amountMinor: 5000, status: 'pending' }, client),
    'stl-new',
  );
  assert.equal(capturedInserts.at(-1)?.currency, 'INR');

  // Cancellation must NOT send payment_method / payment_reference (guard_settlement_mutations trigger rule)
  await updateTripSettlementStatus('stl-1', 'cancelled', 'UPI', 'REF', client);
  assert.deepEqual(capturedUpdates.at(-1), { status: 'cancelled' });

  await updateTripSettlementStatus('stl-1', 'settled', 'UPI', 'UTR999', client);
  assert.deepEqual(capturedUpdates.at(-1), { status: 'settled', payment_method: 'UPI', payment_reference: 'UTR999' });

  const original: SettlementRecord = list[0];
  assert.equal(await reverseTripSettlement('t1', 'u1', original, client), 'stl-new');
  assert.equal(capturedInserts.at(-1)?.from_member_id, original.toMemberId);
  assert.equal(capturedInserts.at(-1)?.to_member_id, original.fromMemberId);
  assert.equal(capturedInserts.at(-1)?.reverses_settlement_id, original.id);

  await assert.rejects(
    () => reverseTripSettlement('t1', 'u1', { ...original, status: 'pending' }, client),
    /only settled payments/i,
  );
  await assert.rejects(
    () => reverseTripSettlement('t1', 'u1', { ...original, reversesSettlementId: 'stl-0' }, client),
    /cannot itself be reversed/i,
  );
});
