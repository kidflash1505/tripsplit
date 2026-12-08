import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveVisibleTripSlice,
  TripScopedSyncController,
} from '../src/lib/tripSyncState.ts';
import {
  ExpenseSyncController,
  resolveVisibleExpenseState,
} from '../src/lib/expenseSyncState.ts';
import { RouteSyncController } from '../src/lib/routeSyncState.ts';
import { countConsecutiveLegs, getTripDurationDays } from '../src/lib/routeFormatting.ts';
import type { TripLeg, TripStop } from '../src/types/trip.ts';

test('TripScopedSyncController rejects stale out-of-order fetches and cross-trip leaks', () => {
  const ctrl = new TripScopedSyncController('tripsplit-test', 'Busy');
  ctrl.syncContext('trip-A', true);

  const seq1 = ctrl.beginFetch('trip-A', true);
  assert.ok(seq1 !== null);
  const seq2 = ctrl.beginFetch('trip-A', true);
  assert.ok(seq2 !== null && seq2 > seq1);

  assert.equal(ctrl.canApplyFetchResult(seq1, 'trip-A'), false);
  assert.equal(ctrl.canApplyFetchResult(seq2, 'trip-A'), true);

  // Switch trips mid-flight -> older trip fetch is invalidated
  ctrl.syncContext('trip-B', true);
  assert.equal(ctrl.canApplyFetchResult(seq2, 'trip-A'), false);
});

test('TripScopedSyncController enforces single in-flight mutation lock and subscription nonce validity', () => {
  const expenseCtrl = new ExpenseSyncController();
  expenseCtrl.syncContext('trip-A', true);

  const token = expenseCtrl.beginMutation('trip-A', true);
  assert.throws(() => expenseCtrl.beginMutation('trip-A', true), /already in progress/i);
  assert.equal(expenseCtrl.finishMutation(token + 99), false);
  assert.equal(expenseCtrl.finishMutation(token), true);

  const sub1 = expenseCtrl.beginSubscription('trip-A');
  assert.match(sub1.topic, /^tripsplit-expenses-trip-A-/);
  assert.equal(expenseCtrl.isSubscriptionCurrent(sub1.nonce, 'trip-A'), true);

  const sub2 = expenseCtrl.beginSubscription('trip-A');
  assert.equal(expenseCtrl.isSubscriptionCurrent(sub1.nonce, 'trip-A'), false);
  assert.equal(expenseCtrl.isSubscriptionCurrent(sub2.nonce, 'trip-A'), true);

  expenseCtrl.setMounted(false);
  assert.equal(expenseCtrl.isSubscriptionCurrent(sub2.nonce, 'trip-A'), false);
  assert.equal(expenseCtrl.shouldRefreshAfterMutation('trip-A'), false);

  const routeCtrl = new RouteSyncController();
  routeCtrl.syncContext('trip-R', true);
  assert.equal(routeCtrl.canReadRoute, true);
  assert.match(routeCtrl.beginSubscription('trip-R').topic, /^tripsplit-route-trip-R-/);
});

test('resolveVisibleTripSlice and resolveVisibleExpenseState handle loading, error, unauthorized, and trip-switch states cleanly', () => {
  const loadedState = {
    tripId: 'trip-A',
    items: [{ id: '1' }],
    isLoading: false,
    error: null,
    mutatingTripId: 'trip-A',
  };

  // Unauthorized or no trip -> empty, not loading, no error
  assert.deepEqual(resolveVisibleTripSlice(loadedState, 'trip-A', false), {
    items: [],
    isLoading: false,
    error: null,
    isMutating: false,
  });

  // Switching to trip-B before trip-B resolves -> loading state without leaking trip-A data
  assert.deepEqual(resolveVisibleTripSlice(loadedState, 'trip-B', true), {
    items: [],
    isLoading: true,
    error: null,
    isMutating: false,
  });

  // Error state on active trip surfaces cleanly
  const errored = resolveVisibleExpenseState(
    {
      tripId: 'trip-A',
      expenses: [],
      isLoading: false,
      error: 'RPC missing',
      mutatingTripId: null,
    },
    'trip-A',
    true,
  );
  assert.equal(errored.error, 'RPC missing');
  assert.equal(errored.isLoading, false);
});

test('countConsecutiveLegs and getTripDurationDays handle edge cases accurately', () => {
  const stops: TripStop[] = [
    { id: 's2', tripId: 't1', stopOrder: 2, name: 'B', location: '', arrivalDate: '2026-12-12', departureDate: '2026-12-13', notes: '', createdBy: null, createdAt: '1', updatedAt: '1' },
    { id: 's1', tripId: 't1', stopOrder: 1, name: 'A', location: '', arrivalDate: '2026-12-10', departureDate: '2026-12-12', notes: '', createdBy: null, createdAt: '1', updatedAt: '1' },
    { id: 's3', tripId: 't1', stopOrder: 3, name: 'C', location: '', arrivalDate: '2026-12-13', departureDate: '2026-12-15', notes: '', createdBy: null, createdAt: '1', updatedAt: '1' },
  ];
  const legs: TripLeg[] = [
    { id: 'l1', tripId: 't1', fromStopId: 's1', toStopId: 's2', transportMode: 'train', durationMinutes: 90, distanceKm: 100, estimatedCostMinor: 500, carrier: null, bookingRef: null, notes: '', createdBy: null, createdAt: '1', updatedAt: '1' },
    { id: 'l2', tripId: 't1', fromStopId: 's1', toStopId: 's3', transportMode: 'flight', durationMinutes: 60, distanceKm: 300, estimatedCostMinor: 2000, carrier: null, bookingRef: null, notes: '', createdBy: null, createdAt: '1', updatedAt: '1' },
  ];

  assert.equal(countConsecutiveLegs(stops, legs), 1);
  assert.equal(countConsecutiveLegs([], legs), 0);
  assert.equal(getTripDurationDays('2026-12-10', '2026-12-10'), 1);
  assert.equal(getTripDurationDays('2026-12-10', '2026-12-15'), 6);
  assert.equal(getTripDurationDays('2026-12-15', '2026-12-10'), 1);
});
