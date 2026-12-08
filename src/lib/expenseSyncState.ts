import {
  resolveVisibleTripSlice,
  TripScopedSyncController,
} from './tripSyncState.ts';

export interface ScopedExpenseSlice<T> {
  tripId: string | null;
  expenses: T[];
  isLoading: boolean;
  error: string | null;
  mutatingTripId: string | null;
}

export interface VisibleExpenseSlice<T> {
  expenses: T[];
  isLoading: boolean;
  error: string | null;
  isMutating: boolean;
}

export function resolveVisibleExpenseState<T>(
  state: ScopedExpenseSlice<T>,
  activeTripId: string | null,
  canReadExpenses: boolean,
): VisibleExpenseSlice<T> {
  const visible = resolveVisibleTripSlice(
    {
      tripId: state.tripId,
      items: state.expenses,
      isLoading: state.isLoading,
      error: state.error,
      mutatingTripId: state.mutatingTripId,
    },
    activeTripId,
    canReadExpenses,
  );
  return {
    expenses: visible.items,
    isLoading: visible.isLoading,
    error: visible.error,
    isMutating: visible.isMutating,
  };
}

export class ExpenseSyncController extends TripScopedSyncController {
  constructor() {
    super(
      'tripsplit-expenses',
      'Another expense update is already in progress. Please wait a moment.',
    );
  }

  get canReadExpenses(): boolean {
    return this.canRead;
  }
}
