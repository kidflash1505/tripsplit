import { formatLocalDateIso } from './expenseAttendance.ts';
import { parseStrictMinorUnits } from './currency.ts';
import type { ExpenseCategory, Trip } from '../types/trip.ts';

export type TripDiscoveryFilter = 'all' | 'upcoming' | 'ongoing' | 'planning' | 'completed';

export function isUpcomingTrip(trip: Pick<Trip, 'status' | 'startDate'>, todayIso: string = formatLocalDateIso(new Date())): boolean {
  return trip.status !== 'completed' && trip.startDate > todayIso;
}

export function filterTrips(
  trips: ReadonlyArray<Trip>,
  filter: TripDiscoveryFilter,
  searchQuery: string,
  todayIso: string = formatLocalDateIso(new Date()),
): Trip[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return trips.filter((trip) => {
    const matchesFilter =
      filter === 'all'
        ? true
        : filter === 'upcoming'
        ? isUpcomingTrip(trip, todayIso)
        : trip.status === filter;

    if (!matchesFilter) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    return (
      trip.title.toLowerCase().includes(normalizedQuery) ||
      trip.destination.toLowerCase().includes(normalizedQuery) ||
      trip.description.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function countTripsByDiscoveryFilter(
  trips: ReadonlyArray<Trip>,
  todayIso: string = formatLocalDateIso(new Date()),
): Record<TripDiscoveryFilter, number> {
  let upcoming = 0;
  let ongoing = 0;
  let planning = 0;
  let completed = 0;

  for (const trip of trips) {
    if (isUpcomingTrip(trip, todayIso)) upcoming += 1;
    if (trip.status === 'ongoing') ongoing += 1;
    else if (trip.status === 'planning') planning += 1;
    else if (trip.status === 'completed') completed += 1;
  }

  return {
    all: trips.length,
    upcoming,
    ongoing,
    planning,
    completed,
  };
}

export function getUpcomingTrips(
  trips: ReadonlyArray<Trip>,
  todayIso: string = formatLocalDateIso(new Date()),
): Trip[] {
  return trips
    .filter((trip) => isUpcomingTrip(trip, todayIso))
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.createdAt.localeCompare(b.createdAt));
}

export function getRecentTrips(trips: ReadonlyArray<Trip>): Trip[] {
  return [...trips].sort(
    (a, b) =>
      b.updatedAt.localeCompare(a.updatedAt) ||
      b.createdAt.localeCompare(a.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export interface ExpenseCategoryBreakdownItem {
  category: ExpenseCategory;
  totalMinor: bigint;
  count: number;
  percent: number;
}

export function computeExpenseCategoryBreakdown(
  expenses: ReadonlyArray<{ category: ExpenseCategory; amountMinor: number }>,
): ExpenseCategoryBreakdownItem[] {
  const totals = new Map<ExpenseCategory, { totalMinor: bigint; count: number }>();
  let grandTotalMinor = 0n;

  for (const expense of expenses) {
    const minor = parseStrictMinorUnits(expense.amountMinor, {
      allowNegative: false,
      allowZero: false,
      fieldLabel: 'Expense amount',
    });
    const bigMinor = BigInt(minor);
    grandTotalMinor += bigMinor;

    const current = totals.get(expense.category);
    if (current) {
      current.totalMinor += bigMinor;
      current.count += 1;
    } else {
      totals.set(expense.category, { totalMinor: bigMinor, count: 1 });
    }
  }

  if (grandTotalMinor <= 0n || totals.size === 0) {
    return [];
  }

  const items: ExpenseCategoryBreakdownItem[] = [];
  for (const [category, stats] of totals.entries()) {
    const basisPoints = Number((stats.totalMinor * 1000n) / grandTotalMinor);
    const percent = Math.round(basisPoints) / 10;
    items.push({
      category,
      totalMinor: stats.totalMinor,
      count: stats.count,
      percent,
    });
  }

  return items.sort((a, b) => {
    if (a.totalMinor === b.totalMinor) {
      return b.count - a.count || a.category.localeCompare(b.category);
    }
    return a.totalMinor > b.totalMinor ? -1 : 1;
  });
}
