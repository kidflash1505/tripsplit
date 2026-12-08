import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Lock,
  PieChart,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Undo2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { SettleModal } from '../components/modals/SettleModal';
import { formatMinorUnits } from '../lib/currency';
import { EXPENSE_CATEGORY_LABELS } from '../lib/expenseSplitting';
import {
  computeDayWiseSpend,
  computeTripFinancialSummary,
  type SuggestedTransfer,
} from '../lib/settlementEngine';
import { computeExpenseCategoryBreakdown } from '../lib/tripDiscovery';
import type {
  CreateSettlementInput,
  ExpenseCategory,
  ExpenseWithParticipants,
  NavigationPage,
  SettlementRecord,
  Trip,
  TripStatus,
} from '../types/trip';

export interface AnalyticsSettlementViewProps {
  trip: Trip | null;
  currentUserId: string;
  expenses: ExpenseWithParticipants[];
  settlements: SettlementRecord[];
  isLoading: boolean;
  error: string | null;
  isMutating?: boolean;
  acceptingTripId?: string | null;
  onRetry: () => void;
  onOpenCreateTrip: () => void;
  onNavigate: (page: NavigationPage) => void;
  onAcceptInvite?: (tripId: string) => Promise<void>;
  onRecordSettlement: (input: CreateSettlementInput) => Promise<void>;
  onUpdateSettlementStatus: (
    settlementId: string,
    nextStatus: 'settled' | 'cancelled',
  ) => Promise<void>;
  onReverseSettlement: (original: SettlementRecord) => Promise<void>;
  onUpdateTripStatus?: (tripId: string, status: TripStatus) => Promise<void>;
}

const CATEGORY_BAR_STYLES: Record<ExpenseCategory, string> = {
  food: 'bg-[#E07A5F]',
  lodging: 'bg-[#0F4C5C]',
  transport: 'bg-[#0284C7]',
  activities: 'bg-[#15803D]',
  shopping: 'bg-[#B45309]',
  other: 'bg-[#64748B]',
};

function formatSignedMinorUnits(value: bigint, currency: string): string {
  if (value === 0n) return formatMinorUnits(0n, currency);
  if (value > 0n) return `+${formatMinorUnits(value, currency)}`;
  return `-${formatMinorUnits(-value, currency)}`;
}

export const AnalyticsSettlementView: React.FC<AnalyticsSettlementViewProps> = ({
  trip,
  currentUserId,
  expenses,
  settlements,
  isLoading,
  error,
  isMutating = false,
  acceptingTripId = null,
  onRetry,
  onOpenCreateTrip,
  onNavigate,
  onAcceptInvite,
  onRecordSettlement,
  onUpdateSettlementStatus,
  onReverseSettlement,
  onUpdateTripStatus,
}) => {
  const [settleTarget, setSettleTarget] = useState<SuggestedTransfer | null>(null);
  const [isSettleOpen, setIsSettleOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busySettlementId, setBusySettlementId] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const summary = useMemo(() => {
    if (!trip) return null;
    return computeTripFinancialSummary(trip.members, expenses, settlements, trip.currency);
  }, [trip, expenses, settlements]);

  const categoryBreakdown = useMemo(
    () => computeExpenseCategoryBreakdown(expenses),
    [expenses],
  );

  const dayWiseSpend = useMemo(() => computeDayWiseSpend(expenses), [expenses]);

  const reversedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of settlements) {
      if (s.reversesSettlementId) {
        ids.add(s.reversesSettlementId);
      }
    }
    return ids;
  }, [settlements]);

  if (isLoading && !trip) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <LoadingState count={3} type="card" />
      </div>
    );
  }

  if (error && !trip) {
    return (
      <ErrorState
        title="Unable to load analytics & settlements"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!trip || !summary) {
    return (
      <EmptyState
        title="No trip selected"
        description="Select or create a trip to inspect category analytics, daily trends, and final group closure."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  if (trip.currentUserMembershipStatus === 'invited') {
    const isAcceptingThisTrip = acceptingTripId === trip.id;
    return (
      <div className="max-w-2xl mx-auto py-8 pb-16 lg:pb-8">
        <Card>
          <CardContent padding="lg" className="text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-warning-bg border border-warning-border text-accent flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl text-ink">
                Accept your invite to view analytics
              </h2>
              <p className="text-xs sm:text-sm text-ink-secondary">
                Financial analytics and settlement history are restricted to active members of{' '}
                <strong>{trip.title}</strong>.
              </p>
            </div>
            {onAcceptInvite && (
              <Button
                type="button"
                variant="accent"
                size="md"
                isLoading={isAcceptingThisTrip}
                leftIcon={<ShieldCheck className="w-4 h-4" />}
                onClick={() => void onAcceptInvite(trip.id)}
              >
                Accept Invitation
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const actorMember =
    trip.members.find((m) => m.userId === currentUserId && m.membershipStatus === 'active') ?? null;
  const isAdminOrOwner = Boolean(
    actorMember && (actorMember.role === 'owner' || actorMember.role === 'admin'),
  );
  const memberById = new Map(trip.members.map((m) => [m.id, m]));
  const activeCount = Math.max(
    1,
    trip.members.filter((m) => m.membershipStatus === 'active').length,
  );
  const avgPerActiveTravelerMinor = summary.totalTripCostMinor / BigInt(activeCount);

  const initialNetToSettleMinor = summary.memberBalances.reduce(
    (sum, row) => (row.rawNetMinor > 0n ? sum + row.rawNetMinor : sum),
    0n,
  );
  const settlementProgressPercent =
    initialNetToSettleMinor > 0n
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              Number(
                ((initialNetToSettleMinor - summary.totalOutstandingMinor) * 100n) /
                  initialNetToSettleMinor,
              ),
            ),
          ),
        )
      : 100;

  let maxPaidOrConsumedMinor = 1n;
  for (const row of summary.memberBalances) {
    if (row.paidMinor > maxPaidOrConsumedMinor) maxPaidOrConsumedMinor = row.paidMinor;
    if (row.consumedMinor > maxPaidOrConsumedMinor) maxPaidOrConsumedMinor = row.consumedMinor;
  }

  const canManageSettlementRecord = (s: SettlementRecord): boolean =>
    Boolean(
      actorMember &&
        (isAdminOrOwner || actorMember.id === s.fromMemberId || actorMember.id === s.toMemberId),
    );

  const handleStatusChange = async (nextStatus: TripStatus) => {
    if (!onUpdateTripStatus) return;
    if (nextStatus === 'completed' && !summary.canMarkSettled) {
      setActionError(
        'All member balances must reach zero and no pending settlements can remain before marking the trip settled.',
      );
      return;
    }
    setActionError(null);
    setIsUpdatingStatus(true);
    try {
      await onUpdateTripStatus(trip.id, nextStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update trip status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSettlementAction = async (id: string, fn: () => Promise<void>) => {
    setActionError(null);
    setBusySettlementId(id);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update settlement.');
    } finally {
      setBusySettlementId(null);
    }
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
            <PieChart className="w-3.5 h-3.5 text-accent" />
            Insights &amp; Trip Closure
          </span>
          <h2 className="font-display text-3xl sm:text-4xl text-ink mt-0.5">
            Analytics &amp; Final Settlement
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary mt-1">
            Spend intelligence, category trends, and verified settlement closure for {trip.title}.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onNavigate('live-balances')}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Back to Live Balances
        </Button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-negative-bg border border-negative-border flex items-start gap-2.5 text-xs text-negative font-medium"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Trip Closure & Reconciliation Gate */}
      <Card>
        <CardContent className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  trip.status === 'completed'
                    ? 'green'
                    : trip.status === 'ongoing'
                    ? 'azure'
                    : 'orange'
                }
                size="sm"
              >
                Status: {trip.status}
              </Badge>
              <Badge variant={summary.canMarkSettled ? 'green' : 'orange'} size="sm">
                {summary.canMarkSettled
                  ? 'All Balances Cleared'
                  : `${formatMinorUnits(summary.totalOutstandingMinor, trip.currency)} Outstanding`}
              </Badge>
            </div>
            <h3 className="font-display text-xl text-ink">
              {trip.status === 'completed'
                ? 'Trip Completed & Reconciled'
                : summary.canMarkSettled
                ? 'Ready to Mark Trip Completed'
                : 'Settle Outstanding Balances Before Closing'}
            </h3>
            <p className="text-xs text-ink-secondary max-w-2xl leading-relaxed">
              {trip.status === 'completed'
                ? 'This trip is archived as completed. Owners or admins can reopen it to Ongoing if late receipts appear.'
                : summary.canMarkSettled
                ? 'Every peer balance equals zero and no pending settlements remain. You can finalize and close this trip.'
                : `Remaining group imbalance: ${formatMinorUnits(
                    summary.totalOutstandingMinor,
                    trip.currency,
                  )}${
                    summary.pendingSettlementCount > 0
                      ? ` (${summary.pendingSettlementCount} pending settlement${
                          summary.pendingSettlementCount === 1 ? '' : 's'
                        } awaiting confirmation)`
                      : ''
                  }. Record or confirm payments below to unlock completion.`}
            </p>
          </div>

          {isAdminOrOwner && onUpdateTripStatus && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {trip.status === 'planning' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isUpdatingStatus || isMutating}
                  onClick={() => void handleStatusChange('ongoing')}
                >
                  Mark Ongoing
                </Button>
              )}
              {trip.status !== 'completed' ? (
                <Button
                  type="button"
                  variant="success"
                  size="sm"
                  isLoading={isUpdatingStatus}
                  disabled={!summary.canMarkSettled || isMutating}
                  leftIcon={
                    summary.canMarkSettled ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )
                  }
                  onClick={() => void handleStatusChange('completed')}
                >
                  Mark Trip Completed
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={isUpdatingStatus}
                  leftIcon={<RotateCcw className="w-4 h-4" />}
                  onClick={() => void handleStatusChange('ongoing')}
                >
                  Reopen Trip
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Total Expenditure
          </p>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-ink tabular-nums mt-1">
            {formatMinorUnits(summary.totalTripCostMinor, trip.currency)}
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            Budget: {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Avg / Active Member
          </p>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-brand tabular-nums mt-1">
            {formatMinorUnits(avgPerActiveTravelerMinor, trip.currency)}
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            Across {activeCount} active {activeCount === 1 ? 'traveler' : 'travelers'}
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Ledger Entries
          </p>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-ink tabular-nums mt-1">
            {expenses.length}
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            {categoryBreakdown.length} spending{' '}
            {categoryBreakdown.length === 1 ? 'category' : 'categories'}
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Settlement Progress
          </p>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-positive tabular-nums mt-1">
            {settlementProgressPercent}%
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            {summary.settledSettlementCount} confirmed{' '}
            {summary.settledSettlementCount === 1 ? 'payment' : 'payments'}
          </p>
        </Card>
      </div>

      {/* Charts: Category-Wise + Day-Wise Spend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-brand" />
              <span>Category-Wise Spending Breakdown</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-ink-muted py-6 text-center">
                No expenses logged yet. Add expenses to generate category breakdown charts.
              </p>
            ) : (
              categoryBreakdown.map((item) => (
                <div key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink">
                      {EXPENSE_CATEGORY_LABELS[item.category]}{' '}
                      <span className="font-normal text-ink-muted">({item.count})</span>
                    </span>
                    <span className="font-mono font-bold text-ink tabular-nums">
                      {formatMinorUnits(item.totalMinor, trip.currency)} ({item.percent}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-subtle overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        CATEGORY_BAR_STYLES[item.category]
                      }`}
                      style={{ width: `${Math.max(3, item.percent)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-accent" />
              <span>Day-Wise Spending Trend</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {dayWiseSpend.length === 0 ? (
              <p className="text-xs text-ink-muted py-6 text-center">
                No dated expenses yet. Day-wise trends appear automatically as expenses are added.
              </p>
            ) : (
              dayWiseSpend.map((point) => (
                <div key={point.date} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-ink">
                      <Calendar className="w-3.5 h-3.5 text-brand" />
                      <span>{point.date}</span>
                      <span className="font-sans text-ink-muted">
                        ({point.count} {point.count === 1 ? 'item' : 'items'})
                      </span>
                    </span>
                    <span className="font-mono font-bold text-ink tabular-nums">
                      {formatMinorUnits(point.totalMinor, trip.currency)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-subtle overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-300"
                      style={{ width: `${point.percentOfMax}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Paid vs Consumed Comparison */}
      {summary.memberBalances.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-positive" />
              <span>Per-Traveler Paid vs Consumed Comparison</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {summary.memberBalances.map((row) => {
              const paidPct = Math.round(
                Number((row.paidMinor * 100n) / maxPaidOrConsumedMinor),
              );
              const consumedPct = Math.round(
                Number((row.consumedMinor * 100n) / maxPaidOrConsumedMinor),
              );

              return (
                <div key={row.member.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink">
                      {row.member.displayName}
                      {row.member.userId === currentUserId ? ' (You)' : ''}
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        row.netBalanceMinor > 0n
                          ? 'text-positive'
                          : row.netBalanceMinor < 0n
                          ? 'text-negative'
                          : 'text-ink-muted'
                      }`}
                    >
                      Net: {formatSignedMinorUnits(row.netBalanceMinor, trip.currency)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="space-y-1">
                      <div className="flex justify-between text-ink-secondary">
                        <span>Paid Out</span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {formatMinorUnits(row.paidMinor, trip.currency)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-subtle overflow-hidden">
                        <div
                          className="h-full rounded-full bg-positive"
                          style={{ width: `${row.paidMinor > 0n ? Math.max(4, paidPct) : 0}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-ink-secondary">
                        <span>Consumed Share</span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {formatMinorUnits(row.consumedMinor, trip.currency)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-subtle overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{
                            width: `${row.consumedMinor > 0n ? Math.max(4, consumedPct) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Minimized Final Settlement Plan & Recorded Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Minimized Settlement Plan ({summary.suggestedTransfers.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.suggestedTransfers.length === 0 ? (
              <div className="py-6 text-center text-xs text-ink-secondary space-y-1">
                <CheckCircle2 className="w-6 h-6 text-positive mx-auto" />
                <p className="font-bold text-ink">Zero outstanding settlement transfers required.</p>
              </div>
            ) : (
              summary.suggestedTransfers.map((transfer) => {
                const fromMember = memberById.get(transfer.fromMemberId);
                const toMember = memberById.get(transfer.toMemberId);
                const allowed = Boolean(
                  actorMember &&
                    (isAdminOrOwner ||
                      actorMember.id === transfer.fromMemberId ||
                      actorMember.id === transfer.toMemberId),
                );
                return (
                  <div
                    key={transfer.id}
                    className="p-3 rounded-xl bg-subtle/60 border border-border-main flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink truncate">
                        {fromMember?.displayName ?? 'Sender'} pays{' '}
                        {toMember?.displayName ?? 'Recipient'}
                      </p>
                      <p className="font-mono text-sm font-extrabold text-brand tabular-nums mt-0.5">
                        {formatMinorUnits(transfer.amountMinor, trip.currency)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!allowed || isMutating}
                      onClick={() => {
                        setSettleTarget(transfer);
                        setIsSettleOpen(true);
                      }}
                    >
                      Settle
                    </Button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recorded Settlements Ledger ({settlements.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {settlements.length === 0 ? (
              <p className="text-xs text-ink-muted py-6 text-center">
                No settlement payments recorded yet.
              </p>
            ) : (
              settlements.map((s) => {
                const fromMember = memberById.get(s.fromMemberId);
                const toMember = memberById.get(s.toMemberId);
                const isReversed = reversedIds.has(s.id);
                const canManage = canManageSettlementRecord(s);
                const isBusy = busySettlementId === s.id;

                return (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-xl bg-subtle/45 border border-border-main space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={fromMember?.displayName ?? 'Sender'}
                          avatarUrl={fromMember?.avatarUrl}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-ink truncate">
                            {fromMember?.displayName ?? 'Member'} →{' '}
                            {toMember?.displayName ?? 'Member'}
                          </p>
                          <p className="text-[11px] text-ink-muted truncate">
                            {s.paymentMethod || 'Direct payment'}
                            {s.paymentReference ? ` · Ref: ${s.paymentReference}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-extrabold text-ink tabular-nums">
                          {formatMinorUnits(s.amountMinor, s.currency)}
                        </p>
                        <div className="flex items-center justify-end gap-1 mt-0.5">
                          <Badge
                            variant={
                              s.status === 'settled'
                                ? 'green'
                                : s.status === 'pending'
                                ? 'orange'
                                : 'neutral'
                            }
                            size="sm"
                          >
                            {s.status}
                          </Badge>
                          {isReversed && (
                            <Badge variant="neutral" size="sm">
                              Reversed
                            </Badge>
                          )}
                          {s.reversesSettlementId && (
                            <Badge variant="red" size="sm">
                              Reversal
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {canManage && s.status === 'pending' && (
                      <div className="flex items-center justify-end gap-2 pt-1 border-t border-border-soft">
                        <Button
                          type="button"
                          variant="success"
                          size="sm"
                          isLoading={isBusy}
                          disabled={isMutating}
                          leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleSettlementAction(s.id, () =>
                              onUpdateSettlementStatus(s.id, 'settled'),
                            )
                          }
                        >
                          Confirm Paid
                        </Button>
                        <Button
                          type="button"
                          variant="danger-ghost"
                          size="sm"
                          disabled={isBusy || isMutating}
                          leftIcon={<XCircle className="w-3.5 h-3.5" />}
                          onClick={() =>
                            void handleSettlementAction(s.id, () =>
                              onUpdateSettlementStatus(s.id, 'cancelled'),
                            )
                          }
                        >
                          Cancel
                        </Button>
                      </div>
                    )}

                    {canManage &&
                      s.status === 'settled' &&
                      !isReversed &&
                      !s.reversesSettlementId && (
                        <div className="flex items-center justify-end pt-1 border-t border-border-soft">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            isLoading={isBusy}
                            disabled={isMutating}
                            leftIcon={<Undo2 className="w-3.5 h-3.5" />}
                            onClick={() =>
                              void handleSettlementAction(s.id, () => onReverseSettlement(s))
                            }
                          >
                            Reverse Entry
                          </Button>
                        </div>
                      )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <SettleModal
        isOpen={isSettleOpen}
        onClose={() => {
          setIsSettleOpen(false);
          setSettleTarget(null);
        }}
        trip={trip}
        currentUserId={currentUserId}
        suggestedTransfers={summary.suggestedTransfers}
        initialTransfer={settleTarget}
        onRecordSettlement={onRecordSettlement}
      />
    </div>
  );
};
