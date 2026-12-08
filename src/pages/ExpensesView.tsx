import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AddExpenseModal } from '../components/modals/AddExpenseModal';
import { ConfirmActionModal } from '../components/modals/ConfirmActionModal';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input, Select } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { formatMinorUnits } from '../lib/currency';
import {
  canCreateExpense,
  canManageExpenseRecord,
  getExpenseEditRestriction,
} from '../lib/expenseAttendance';
import { EXPENSE_LEDGER_RPC_MISSING_MESSAGE } from '../lib/expenseSnapshot';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  sumExpenseAmountsMinorBigInt,
} from '../lib/expenseSplitting';
import { summarizeTripMembers } from '../lib/memberRules';
import { sortTripStops } from '../lib/routeFormatting';
import type {
  CreateExpenseInput,
  ExpenseCategory,
  ExpenseWithParticipants,
  NavigationPage,
  Trip,
  TripMember,
  TripStop,
  UpdateExpenseInput,
} from '../types/trip';

export interface ExpensesViewProps {
  trip: Trip | null;
  currentUserId: string;
  stops: TripStop[];
  expenses: ExpenseWithParticipants[];
  isTripLoading: boolean;
  tripError: string | null;
  isRouteLoading: boolean;
  routeError: string | null;
  isExpensesLoading: boolean;
  expensesError: string | null;
  isExpenseMutating: boolean;
  acceptingTripId: string | null;
  onRetryTrip: () => void;
  onRetryRoute: () => void;
  onRetryExpenses: () => void;
  onOpenCreateTrip: () => void;
  onNavigate: (page: NavigationPage) => void;
  onAcceptInvite: (tripId: string) => Promise<void>;
  onCreateExpense: (input: CreateExpenseInput) => Promise<void>;
  onUpdateExpense: (expenseId: string, input: UpdateExpenseInput) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
}

const CATEGORY_BADGE_VARIANT: Record<
  ExpenseCategory,
  'navy' | 'azure' | 'orange' | 'green' | 'sky' | 'neutral'
> = {
  food: 'orange',
  lodging: 'navy',
  transport: 'azure',
  activities: 'green',
  shopping: 'sky',
  other: 'neutral',
};

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  trip,
  currentUserId,
  stops,
  expenses,
  isTripLoading,
  tripError,
  isRouteLoading,
  routeError,
  isExpensesLoading,
  expensesError,
  isExpenseMutating,
  acceptingTripId,
  onRetryTrip,
  onRetryRoute,
  onRetryExpenses,
  onOpenCreateTrip,
  onNavigate,
  onAcceptInvite,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseWithParticipants | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseWithParticipants | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const activeTripIdRef = useRef<string | null>(trip?.id ?? null);
  activeTripIdRef.current = trip?.id ?? null;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setSearch('');
    setCategoryFilter('all');
    setPayerFilter('all');
    setIsExpenseModalOpen(false);
    setEditingExpense(null);
    setDeleteTarget(null);
    setDeleteError(null);
    setActionSuccess(null);
    setActionError(null);
  }, [trip?.id]);

  const orderedStops = useMemo(() => sortTripStops(stops), [stops]);

  const stopLabelById = useMemo(() => {
    const map = new Map<string, string>();
    orderedStops.forEach((stop, idx) => {
      map.set(stop.id, `#${idx + 1} ${stop.name}`);
    });
    return map;
  }, [orderedStops]);

  const memberById = useMemo(() => {
    const map = new Map<string, TripMember>();
    for (const member of trip?.members ?? []) {
      map.set(member.id, member);
    }
    return map;
  }, [trip?.members]);

  const liveConflictNotice = useMemo(() => {
    if (!isExpenseModalOpen || !editingExpense) {
      return null;
    }
    const latest = expenses.find((item) => item.id === editingExpense.id);
    if (!latest) {
      return 'This expense was deleted by another trip member while this dialog was open. Saving changes will fail.';
    }
    if (latest.updatedAt !== editingExpense.updatedAt) {
      return 'This expense was modified by another trip member after you opened it. Close and reopen this dialog to review the latest amounts and splits before saving.';
    }
    return null;
  }, [isExpenseModalOpen, editingExpense, expenses]);

  if (isTripLoading && !trip) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <LoadingState count={3} type="table" />
      </div>
    );
  }

  if (tripError && !trip) {
    return (
      <ErrorState
        title="Unable to load expenses"
        message={tripError}
        onRetry={onRetryTrip}
      />
    );
  }

  if (!trip) {
    return (
      <EmptyState
        title="No trip selected"
        description="Create a trip first before recording shared group expenses."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  const isInvited = trip.currentUserMembershipStatus === 'invited';
  const isAcceptingThisTrip = acceptingTripId === trip.id;

  if (isInvited) {
    const invitedTripId = trip.id;
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
              Expense Ledger
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1238] mt-0.5">
              Shared Expenses &amp; Splits
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">
              Expense ledger for {trip.title} ({trip.currency}).
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigate('trip-overview')}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Back to Trip Overview
          </Button>
        </div>

        <Card className="border border-[#F28C28]/45 bg-gradient-to-br from-[#FFF4E8] via-[#FFF9F2] to-white">
          <CardContent padding="lg" className="text-center max-w-lg mx-auto space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF4E8] border border-[#F28C28]/35 text-[#B45309] flex items-center justify-center mx-auto">
              <Receipt className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <Badge variant="orange" size="sm">
                Pending Invitation
              </Badge>
              <h3 className="text-lg font-extrabold text-[#0B1238]">
                Accept your invite to view &amp; add shared expenses
              </h3>
              <p className="text-xs sm:text-sm text-[#475569]">
                Shared expenses and participant allocations are protected by Supabase RLS until you
                accept your invitation to join {trip.title}.
              </p>
            </div>
            {actionError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] font-medium text-left"
              >
                {actionError}
              </div>
            )}
            <Button
              type="button"
              variant="accent"
              size="md"
              isLoading={isAcceptingThisTrip}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              onClick={() => {
                setActionError(null);
                void onAcceptInvite(invitedTripId).catch((err) => {
                  if (!isMountedRef.current || activeTripIdRef.current !== invitedTripId) {
                    return;
                  }
                  setActionError(
                    err instanceof Error ? err.message : 'Unable to accept trip invitation.',
                  );
                });
              }}
            >
              Accept Invitation
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const memberSummary = summarizeTripMembers(trip.members);
  const currentMemberId =
    trip.members.find((m) => m.userId === currentUserId && m.membershipStatus === 'active')?.id ??
    null;
  const userCanCreateExpense = canCreateExpense(trip.currentUserMembershipStatus);
  const isStopsReady = !isRouteLoading && !routeError;
  const isLedgerUnavailable = Boolean(expensesError);
  const isMissingLedgerMigration = expensesError === EXPENSE_LEDGER_RPC_MISSING_MESSAGE;
  const canOpenExpenseLedgerAction = isStopsReady && !isLedgerUnavailable;

  const totalRecordedMinorBigInt = sumExpenseAmountsMinorBigInt(expenses);
  const formattedTotalRecorded = formatMinorUnits(totalRecordedMinorBigInt, trip.currency);
  const formattedPlannedBudget = formatMinorUnits(trip.totalBudgetMinor, trip.currency);

  const equalCount = expenses.filter((e) => e.splitType === 'equal').length;
  const exactCount = expenses.filter((e) => e.splitType === 'exact').length;

  const filteredExpenses = expenses.filter((expense) => {
    const matchesCategory = categoryFilter === 'all' || expense.category === categoryFilter;
    const matchesPayer = payerFilter === 'all' || expense.paidByMemberId === payerFilter;
    const query = search.trim().toLowerCase();
    const payerName = memberById.get(expense.paidByMemberId)?.displayName.toLowerCase() ?? '';
    const matchesSearch =
      !query ||
      expense.title.toLowerCase().includes(query) ||
      expense.notes.toLowerCase().includes(query) ||
      payerName.includes(query);
    return matchesCategory && matchesPayer && matchesSearch;
  });

  const filteredTotalMinorBigInt = sumExpenseAmountsMinorBigInt(filteredExpenses);
  const hasActiveFilters =
    search.trim() !== '' || categoryFilter !== 'all' || payerFilter !== 'all';

  const getLedgerUnavailableMessage = () =>
    isMissingLedgerMigration
      ? 'Expense actions are paused because database migration supabase/migrations/20261207000003_expense_ledger_rpcs.sql has not been applied in Supabase yet.'
      : 'Expense actions are paused while the shared expense ledger is unavailable. Retry loading expenses first.';

  const openCreateModal = () => {
    if (!canOpenExpenseLedgerAction) {
      if (isLedgerUnavailable) {
        setActionError(getLedgerUnavailableMessage());
      }
      return;
    }
    setEditingExpense(null);
    setIsExpenseModalOpen(true);
  };

  const openEditModal = (expense: ExpenseWithParticipants) => {
    if (!canOpenExpenseLedgerAction) {
      if (isLedgerUnavailable) {
        setActionError(getLedgerUnavailableMessage());
      }
      return;
    }
    setEditingExpense(expense);
    setIsExpenseModalOpen(true);
  };

  const handleCreateSubmit = async (input: CreateExpenseInput) => {
    if (isLedgerUnavailable) {
      throw new Error(getLedgerUnavailableMessage());
    }
    const submittedTripId = trip.id;
    const submittedCurrency = trip.currency;
    setActionError(null);
    setActionSuccess(null);
    await onCreateExpense(input);
    if (!isMountedRef.current || activeTripIdRef.current !== submittedTripId) {
      return;
    }
    setActionSuccess(
      `Recorded expense "${input.title}" (${formatMinorUnits(input.amountMinor, submittedCurrency)}).`,
    );
  };

  const handleUpdateSubmit = async (expenseId: string, input: UpdateExpenseInput) => {
    if (isLedgerUnavailable) {
      throw new Error(getLedgerUnavailableMessage());
    }
    const submittedTripId = trip.id;
    const submittedCurrency = trip.currency;
    setActionError(null);
    setActionSuccess(null);
    await onUpdateExpense(expenseId, input);
    if (!isMountedRef.current || activeTripIdRef.current !== submittedTripId) {
      return;
    }
    setActionSuccess(
      `Updated expense "${input.title}" (${formatMinorUnits(input.amountMinor, submittedCurrency)}).`,
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const submittedTripId = trip.id;
    const deletedTitle = deleteTarget.title;
    setDeleteError(null);
    setActionError(null);
    setActionSuccess(null);
    try {
      await onDeleteExpense(deleteTarget.id);
      if (!isMountedRef.current || activeTripIdRef.current !== submittedTripId) {
        return;
      }
      setActionSuccess(`Deleted expense "${deletedTitle}".`);
      setDeleteTarget(null);
    } catch (err) {
      if (!isMountedRef.current || activeTripIdRef.current !== submittedTripId) {
        return;
      }
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete expense.');
    }
  };

  const payerFilterOptions = [
    { value: 'all', label: 'All Payers' },
    ...trip.members
      .filter((m) => m.membershipStatus !== 'invited')
      .map((m) => ({
        value: m.id,
        label:
          m.membershipStatus === 'removed' ? `${m.displayName} (removed)` : m.displayName,
      })),
  ];

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="azure" size="sm">
              {trip.emoji} {trip.title}
            </Badge>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {trip.currency}
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1238]">
            Shared Expenses &amp; Splits
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Track real trip spending, attendance-aware splits, and exact per-member allocations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigate('trip-overview')}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Trip Overview
          </Button>
          {userCanCreateExpense && (
            <Button
              type="button"
              variant="accent"
              size="md"
              disabled={isExpenseMutating || isExpensesLoading || !canOpenExpenseLedgerAction}
              title={
                isRouteLoading
                  ? 'Loading itinerary stops before checking member eligibility...'
                  : routeError
                  ? 'Itinerary stops failed to load. Retry loading stops before adding an expense.'
                  : isMissingLedgerMigration
                  ? 'Apply database migration supabase/migrations/20261207000003_expense_ledger_rpcs.sql in Supabase before adding expenses.'
                  : isLedgerUnavailable
                  ? 'Shared expense ledger is unavailable. Retry loading expenses before adding a new entry.'
                  : 'Add shared trip expense'
              }
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              Add Expense
            </Button>
          )}
        </div>
      </div>

      {/* Route Dependency Banner */}
      {routeError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-[#FFF4E8] border border-[#F28C28]/45 text-xs text-[#92400E] font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <span>
              Could not load itinerary stops ({routeError}). Adding or editing expenses is paused so
              stop-based attendance eligibility is never miscalculated.
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetryRoute}
            className="shrink-0"
          >
            Retry Stops
          </Button>
        </div>
      )}

      {/* Feedback Alerts */}
      {actionSuccess && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-[#F0FDFA] border border-[#99F6E4] text-xs text-[#0F766E] font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            aria-label="Dismiss expense notification"
            className="p-1 rounded-lg hover:bg-[#0D9488]/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss expense error"
            className="p-1 rounded-lg hover:bg-[#E11D48]/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {expensesError && expenses.length > 0 && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
            <span>Could not refresh expenses: {expensesError}</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRetryExpenses}>
            Retry
          </Button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Total Recorded
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#F0FDFA] border border-[#99F6E4] text-[#0D9488] flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </span>
          </div>
          <p
            title={formattedTotalRecorded}
            className="text-lg sm:text-xl font-extrabold text-[#0B1238] mt-1.5 font-mono tabular-nums break-words"
          >
            {formattedTotalRecorded}
          </p>
          <span className="text-xs text-[#64748B] block">Exact {trip.currency} ledger total</span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Expense Count
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] text-[#0284C7] flex items-center justify-center shrink-0">
              <Receipt className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-xl font-extrabold text-[#0B1238] mt-1.5 tabular-nums">
            {expenses.length}
          </p>
          <span className="text-xs text-[#64748B]">
            {equalCount} equal · {exactCount} exact
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Planned Budget
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#E6F2FF] border border-[#D4E7FA] text-[#0B1238] flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </span>
          </div>
          <p
            title={formattedPlannedBudget}
            className="text-lg sm:text-xl font-extrabold text-[#0B1238] mt-1.5 font-mono tabular-nums break-words"
          >
            {formattedPlannedBudget}
          </p>
          <span className="text-xs text-[#64748B]">Trip target ({trip.currency})</span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Active Group
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#FFF4E8] border border-[#F28C28]/30 text-[#B45309] flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-xl font-extrabold text-[#0B1238] mt-1.5 tabular-nums">
            {memberSummary.activeCount}{' '}
            {memberSummary.activeCount === 1 ? 'Member' : 'Members'}
          </p>
          <span className="text-xs text-[#64748B]">
            {memberSummary.invitedCount > 0
              ? `${memberSummary.invitedCount} pending · ${memberSummary.activePartialCount} partial`
              : `${memberSummary.activePartialCount} partial-window`}
          </span>
        </Card>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white p-3 rounded-2xl border border-[#D4E7FA] shadow-[0_2px_10px_-3px_rgba(11,18,56,0.05)] space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#F0F7FF] rounded-xl border border-[#D4E7FA] overflow-x-auto">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                categoryFilter === 'all'
                  ? 'bg-[#0B1238] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0B1238] hover:bg-white/70'
              }`}
            >
              All ({expenses.length})
            </button>
            {EXPENSE_CATEGORIES.map((cat) => (
              <button
                type="button"
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-[#0B1238] text-white shadow-xs'
                    : 'text-[#334155] hover:text-[#0B1238] hover:bg-white/70'
                }`}
              >
                {EXPENSE_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <div className="w-full sm:w-44">
              <Select
                aria-label="Filter by payer"
                value={payerFilter}
                onChange={(e) => setPayerFilter(e.target.value)}
                options={payerFilterOptions}
              />
            </div>
            <div className="w-full sm:w-56">
              <Input
                placeholder="Search description, note, payer..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
              />
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8F2FC] text-xs text-[#64748B]">
            <span>
              Showing <strong className="text-[#0B1238]">{filteredExpenses.length}</strong> of{' '}
              {expenses.length} expenses (
              <span className="font-mono font-semibold text-[#0B1238] tabular-nums">
                {formatMinorUnits(filteredTotalMinorBigInt, trip.currency)}
              </span>
              )
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setPayerFilter('all');
              }}
              className="font-semibold text-[#0284C7] hover:text-[#F28C28]"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Expense Ledger List */}
      {isExpensesLoading && expenses.length === 0 ? (
        <LoadingState count={4} type="table" />
      ) : expensesError && expenses.length === 0 ? (
        <ErrorState
          title={
            isMissingLedgerMigration
              ? 'Expense Ledger Database Migration Required'
              : 'Unable to load shared expenses'
          }
          message={expensesError}
          onRetry={onRetryExpenses}
        />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={<Receipt className="w-7 h-7 stroke-[1.75]" />}
          title="No expenses recorded yet"
          description={
            userCanCreateExpense
              ? isStopsReady
                ? `Add your first shared expense for ${trip.title} using equal or custom minor-unit splits.`
                : isRouteLoading
                ? 'Loading itinerary stops before adding shared expenses...'
                : 'Retry loading itinerary stops above before adding shared expenses.'
              : `No expenses have been recorded for ${trip.title} yet.`
          }
          actionLabel={userCanCreateExpense && canOpenExpenseLedgerAction ? 'Add First Expense' : undefined}
          onAction={userCanCreateExpense && canOpenExpenseLedgerAction ? openCreateModal : undefined}
        />
      ) : filteredExpenses.length === 0 ? (
        <EmptyState
          title="No matching expenses found"
          description="Try clearing your search keyword or adjusting the category and payer filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setCategoryFilter('all');
            setPayerFilter('all');
          }}
        />
      ) : (
        <Card className="border border-[#D4E7FA]">
          <CardHeader wrap gap="md">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#E6F2FF] border border-[#D4E7FA] text-[#0284C7] flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" />
                </span>
                <span>Recorded Expense Ledger ({filteredExpenses.length})</span>
              </CardTitle>
              <p className="text-xs text-[#64748B] mt-1">
                Persisted in PostgreSQL with exact integer minor-unit participant snapshots.
              </p>
            </div>
            <Badge variant="sky" size="sm">
              {trip.currency} Ledger
            </Badge>
          </CardHeader>

          <CardContent noPadding className="divide-y divide-[#E8F2FC]">
            {filteredExpenses.map((expense) => {
              const payerMember = memberById.get(expense.paidByMemberId) ?? null;
              const payerLabel = payerMember
                ? payerMember.userId === currentUserId
                  ? `${payerMember.displayName} (You)`
                  : payerMember.membershipStatus === 'removed'
                  ? `${payerMember.displayName} (removed)`
                  : payerMember.displayName
                : 'Former member';

              const stopLabel = expense.stopId
                ? stopLabelById.get(expense.stopId) ?? 'Route stop'
                : null;

              const canManage = canManageExpenseRecord(
                trip.currentUserRole,
                trip.currentUserMembershipStatus,
                currentUserId,
                currentMemberId,
                expense,
              );
              const editRestriction = isStopsReady
                ? getExpenseEditRestriction(expense, trip.members, orderedStops)
                : null;
              const editBlockedByStops = isRouteLoading
                ? 'Loading itinerary stops before checking attendance eligibility...'
                : routeError
                ? 'Retry loading itinerary stops before editing expenses.'
                : null;
              const canEditExpense = Boolean(canOpenExpenseLedgerAction && editRestriction?.canEdit);

              return (
                <div
                  key={expense.id}
                  className="p-4 sm:p-5 space-y-3 hover:bg-[#F6FAFF] transition-colors"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Avatar
                        name={payerMember?.displayName ?? 'Member'}
                        avatarUrl={payerMember?.avatarUrl}
                        size="md"
                        className="ring-2 ring-[#D4E7FA] shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-extrabold text-[#0B1238] break-words">
                            {expense.title}
                          </h3>
                          <Badge variant={CATEGORY_BADGE_VARIANT[expense.category]} size="sm">
                            {EXPENSE_CATEGORY_LABELS[expense.category]}
                          </Badge>
                          <Badge
                            variant={expense.splitType === 'equal' ? 'sky' : 'azure'}
                            size="sm"
                          >
                            {expense.splitType === 'equal' ? 'Equal Split' : 'Exact Split'}
                          </Badge>
                          {stopLabel && (
                            <Badge
                              variant="sky"
                              size="sm"
                              icon={<MapPin className="w-3 h-3 text-[#0284C7]" />}
                            >
                              {stopLabel}
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569]">
                          <span>
                            Paid by <strong className="text-[#0B1238]">{payerLabel}</strong>
                          </span>
                          <span className="text-[#94A3B8]">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>{expense.expenseDate}</span>
                          </span>
                          <span className="text-[#94A3B8]">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>
                              {expense.participants.length}{' '}
                              {expense.participants.length === 1 ? 'participant' : 'participants'}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex md:flex-col items-center md:items-end justify-between md:justify-start gap-2 border-t md:border-t-0 pt-2.5 md:pt-0 border-[#E8F2FC] shrink-0">
                      <p className="font-mono text-lg font-extrabold text-[#0B1238] tabular-nums">
                        {formatMinorUnits(expense.amountMinor, expense.currency)}
                      </p>
                      {canManage && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isExpenseMutating || !canEditExpense}
                            title={
                              editBlockedByStops ??
                              (isLedgerUnavailable
                                ? getLedgerUnavailableMessage()
                                : editRestriction?.reason ?? 'Edit expense')
                            }
                            leftIcon={<Pencil className="w-3.5 h-3.5" />}
                            onClick={() => openEditModal(expense)}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="danger-ghost"
                            size="sm"
                            disabled={isExpenseMutating}
                            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(expense);
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {expense.notes && (
                    <div className="p-3 rounded-xl bg-[#F6FAFF] border border-[#E8F2FC] text-xs text-[#334155] leading-relaxed whitespace-pre-line">
                      {expense.notes}
                    </div>
                  )}

                  {/* Participant Snapshot Allocations */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {expense.participants.map((participant) => {
                      const participantMember = memberById.get(participant.memberId) ?? null;
                      const participantName = participantMember
                        ? participantMember.userId === currentUserId
                          ? `${participantMember.displayName} (You)`
                          : participantMember.displayName
                        : 'Former member';
                      const isNonActive =
                        !participantMember || participantMember.membershipStatus !== 'active';

                      return (
                        <span
                          key={participant.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                            isNonActive
                              ? 'bg-[#F8FAFC] border-slate-200 text-[#475569]'
                              : 'bg-white border-[#D4E7FA] text-[#0B1238]'
                          }`}
                        >
                          <span className="font-semibold">
                            {participantName}
                            {participantMember && participantMember.membershipStatus === 'removed'
                              ? ' (removed)'
                              : ''}
                          </span>
                          <span className="font-mono font-bold text-[#0284C7] tabular-nums">
                            {formatMinorUnits(participant.shareMinor, expense.currency)}
                          </span>
                        </span>
                      );
                    })}
                  </div>

                  {canManage &&
                    editRestriction &&
                    !editRestriction.canEdit &&
                    editRestriction.reason && (
                      <div className="p-3 rounded-xl bg-[#FFF4E8] border border-[#F28C28]/35 space-y-1.5 text-[11px] text-[#92400E]">
                        <div className="flex items-start gap-2">
                          <AlertCircle className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                          <span>{editRestriction.reason}</span>
                        </div>
                        {editRestriction.blockedParticipants.length > 0 && (
                          <ul className="pl-5 space-y-0.5 list-disc text-[#78350F]">
                            {editRestriction.blockedParticipants.map((issue) => (
                              <li key={issue.participant.id}>
                                <strong>{issue.member?.displayName ?? 'Former member'}</strong> (
                                {formatMinorUnits(issue.participant.shareMinor, expense.currency)}
                                ): {issue.reason}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Expense Modal */}
      <AddExpenseModal
        key={trip.id}
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        trip={trip}
        stops={orderedStops}
        currentUserId={currentUserId}
        editingExpense={editingExpense}
        liveConflictNotice={liveConflictNotice}
        onCreateExpense={handleCreateSubmit}
        onUpdateExpense={handleUpdateSubmit}
      />

      {/* Delete Expense Confirmation Modal */}
      <ConfirmActionModal
        key={`delete-${trip.id}`}
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Recorded Expense?"
        description={`Permanently delete "${deleteTarget?.title ?? 'this expense'}" from ${trip.title}?`}
        details={
          deleteTarget && (
            <div className="p-3 rounded-xl bg-[#F6FAFF] border border-[#D4E7FA] text-xs text-[#334155] space-y-1">
              <p>
                Amount:{' '}
                <strong className="font-mono text-[#0B1238] tabular-nums">
                  {formatMinorUnits(deleteTarget.amountMinor, deleteTarget.currency)}
                </strong>
              </p>
              <p>
                Paid by{' '}
                <strong className="text-[#0B1238]">
                  {memberById.get(deleteTarget.paidByMemberId)?.displayName ?? 'Former member'}
                </strong>{' '}
                · {deleteTarget.participants.length}{' '}
                {deleteTarget.participants.length === 1 ? 'participant' : 'participants'} will be
                removed from this expense ledger entry.
              </p>
            </div>
          )
        }
        confirmLabel="Delete Expense"
        confirmVariant="danger"
        isConfirming={isExpenseMutating}
        error={deleteError}
      />
    </div>
  );
};
