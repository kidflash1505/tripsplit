import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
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
import {
  computeTripFinancialSummary,
  type SuggestedTransfer,
} from '../lib/settlementEngine';
import type {
  CreateSettlementInput,
  ExpenseWithParticipants,
  NavigationPage,
  SettlementRecord,
  Trip,
} from '../types/trip';

export interface LiveBalancesViewProps {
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
}

function formatSignedMinorUnits(value: bigint, currency: string): string {
  if (value === 0n) return formatMinorUnits(0n, currency);
  if (value > 0n) return `+${formatMinorUnits(value, currency)}`;
  return `-${formatMinorUnits(-value, currency)}`;
}

export const LiveBalancesView: React.FC<LiveBalancesViewProps> = ({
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
}) => {
  const [settleTarget, setSettleTarget] = useState<SuggestedTransfer | null>(null);
  const [isSettleOpen, setIsSettleOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (!trip) return null;
    return computeTripFinancialSummary(trip.members, expenses, settlements, trip.currency);
  }, [trip, expenses, settlements]);

  if (isLoading && !trip) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <LoadingState count={4} type="metric" />
        <LoadingState count={3} type="table" />
      </div>
    );
  }

  if (error && !trip) {
    return (
      <ErrorState
        title="Unable to load live balances"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!trip || !summary) {
    return (
      <EmptyState
        title="No trip selected"
        description="Select or create a trip to calculate live traveler balances and simplified peer repayments."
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
                Accept your invite to view live balances
              </h2>
              <p className="text-xs sm:text-sm text-ink-secondary">
                Shared expense ledgers and peer settlements are private to active members of{' '}
                <strong>{trip.title}</strong>.
              </p>
            </div>
            {actionError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-negative-bg border border-negative-border text-xs text-negative font-medium"
              >
                {actionError}
              </div>
            )}
            {onAcceptInvite && (
              <Button
                type="button"
                variant="accent"
                size="md"
                isLoading={isAcceptingThisTrip}
                leftIcon={<ShieldCheck className="w-4 h-4" />}
                onClick={() => {
                  setActionError(null);
                  void onAcceptInvite(trip.id).catch((err) =>
                    setActionError(
                      err instanceof Error ? err.message : 'Unable to accept trip invite.',
                    ),
                  );
                }}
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

  const canRecordTransfer = (t: SuggestedTransfer): boolean =>
    Boolean(
      actorMember &&
        (isAdminOrOwner || actorMember.id === t.fromMemberId || actorMember.id === t.toMemberId),
    );

  const openSettleForTransfer = (transfer: SuggestedTransfer | null) => {
    setSettleTarget(transfer);
    setIsSettleOpen(true);
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
            <Scale className="w-3.5 h-3.5 text-accent" />
            Real-Time Ledger Reconciliation
          </span>
          <h2 className="font-display text-3xl sm:text-4xl text-ink mt-0.5">
            Live Balances &amp; Debt Simplification
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary mt-1">
            Integer minor-unit accounting across {expenses.length}{' '}
            {expenses.length === 1 ? 'expense' : 'expenses'} and {settlements.length}{' '}
            {settlements.length === 1 ? 'settlement' : 'settlements'} for {trip.title} (
            {trip.currency}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actorMember && summary.suggestedTransfers.length > 0 && (
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={isMutating}
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => openSettleForTransfer(summary.suggestedTransfers[0])}
            >
              Record Payment
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigate('analytics-settlement')}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Analytics &amp; Final Settlement
          </Button>
        </div>
      </div>

      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Total Group Spend
          </p>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-ink tabular-nums mt-1">
            {formatMinorUnits(summary.totalTripCostMinor, trip.currency)}
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            Consumed shares: {formatMinorUnits(summary.totalConsumedMinor, trip.currency)}
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Recorded Settled
          </p>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-positive tabular-nums mt-1">
            {formatMinorUnits(summary.totalSettledMinor, trip.currency)}
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            {summary.pendingSettlementCount > 0
              ? `${summary.pendingSettlementCount} pending (${formatMinorUnits(
                  summary.totalPendingMinor,
                  trip.currency,
                )})`
              : `${summary.settledSettlementCount} confirmed ${
                  summary.settledSettlementCount === 1 ? 'payment' : 'payments'
                }`}
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Remaining to Settle
          </p>
          <p
            className={`font-mono text-xl sm:text-2xl font-extrabold tabular-nums mt-1 ${
              summary.totalOutstandingMinor > 0n ? 'text-accent' : 'text-positive'
            }`}
          >
            {formatMinorUnits(summary.totalOutstandingMinor, trip.currency)}
          </p>
          <div className="mt-1">
            <Badge variant={summary.isReconciled ? 'green' : 'red'} size="sm">
              {summary.isReconciled ? 'Ledger Balanced' : 'Mismatch Detected'}
            </Badge>
          </div>
        </Card>

        <Card padding="sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Minimum Transfers
          </p>
          <p className="font-mono text-xl sm:text-2xl font-extrabold text-brand tabular-nums mt-1">
            {summary.suggestedTransfers.length}
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            {summary.suggestedTransfers.length === 0
              ? 'All accounts are settled'
              : 'Minimized peer repayments'}
          </p>
        </Card>
      </div>

      {/* Member Balance Matrix */}
      <Card>
        <CardHeader wrap gap="sm">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-4 h-4 text-brand" />
              <span>Member Balance Matrix</span>
            </CardTitle>
            <p className="text-xs text-ink-secondary mt-1">
              Net Balance = Paid − Consumed Share + Confirmed Outgoing − Confirmed Incoming
            </p>
          </div>
          {actorMember && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isMutating}
              leftIcon={<Wallet className="w-3.5 h-3.5" />}
              onClick={() => openSettleForTransfer(null)}
            >
              Custom Payment
            </Button>
          )}
        </CardHeader>

        {summary.memberBalances.length === 0 ? (
          <CardContent className="text-center py-8 text-xs text-ink-muted">
            No active travelers on this trip yet.
          </CardContent>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-soft bg-subtle/40 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    <th className="py-3 px-5">Traveler</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Consumed</th>
                    <th className="py-3 px-4 text-right">Net Settled</th>
                    <th className="py-3 px-5 text-right">Live Net Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft text-xs">
                  {summary.memberBalances.map((row) => {
                    const settledNet = row.settledOutgoingMinor - row.settledIncomingMinor;
                    const isCreditor = row.netBalanceMinor > 0n;
                    const isDebtor = row.netBalanceMinor < 0n;

                    return (
                      <tr key={row.member.id} className="hover:bg-subtle/45 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <Avatar
                              name={row.member.displayName}
                              avatarUrl={row.member.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-ink">
                                  {row.member.displayName}
                                  {row.member.userId === currentUserId ? ' (You)' : ''}
                                </span>
                                {row.member.role !== 'member' && (
                                  <Badge variant="sky" size="sm">
                                    {row.member.role}
                                  </Badge>
                                )}
                                {row.member.isMidTripJoiner && (
                                  <Badge variant="orange" size="sm">
                                    Mid-Trip Joiner
                                  </Badge>
                                )}
                                {row.member.isEarlyLeaver && (
                                  <Badge variant="orange" size="sm">
                                    Early Leaver
                                  </Badge>
                                )}
                                {row.member.membershipStatus !== 'active' && (
                                  <Badge variant="neutral" size="sm">
                                    Former Member
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-ink tabular-nums">
                          {formatMinorUnits(row.paidMinor, trip.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-ink-secondary tabular-nums">
                          {formatMinorUnits(row.consumedMinor, trip.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-ink-secondary tabular-nums">
                          {formatSignedMinorUnits(settledNet, trip.currency)}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <span
                              className={`font-mono text-sm font-extrabold tabular-nums ${
                                isCreditor
                                  ? 'text-positive'
                                  : isDebtor
                                  ? 'text-negative'
                                  : 'text-ink-muted'
                              }`}
                            >
                              {formatSignedMinorUnits(row.netBalanceMinor, trip.currency)}
                            </span>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                              {isCreditor ? 'Gets Back' : isDebtor ? 'Owes Group' : 'Settled'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-border-soft">
              {summary.memberBalances.map((row) => {
                const isCreditor = row.netBalanceMinor > 0n;
                const isDebtor = row.netBalanceMinor < 0n;
                return (
                  <div key={row.member.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={row.member.displayName}
                          avatarUrl={row.member.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-ink truncate">
                            {row.member.displayName}
                            {row.member.userId === currentUserId ? ' (You)' : ''}
                          </p>
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {row.member.isMidTripJoiner && (
                              <Badge variant="orange" size="sm">
                                Late Join
                              </Badge>
                            )}
                            {row.member.isEarlyLeaver && (
                              <Badge variant="orange" size="sm">
                                Early Leave
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono text-sm font-extrabold tabular-nums ${
                            isCreditor
                              ? 'text-positive'
                              : isDebtor
                              ? 'text-negative'
                              : 'text-ink-muted'
                          }`}
                        >
                          {formatSignedMinorUnits(row.netBalanceMinor, trip.currency)}
                        </p>
                        <p className="text-[10px] font-bold uppercase text-ink-muted">
                          {isCreditor ? 'Gets Back' : isDebtor ? 'Owes' : 'Settled'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-subtle/60 p-2.5 rounded-xl border border-border-soft">
                      <div>
                        <span className="text-ink-muted block">Paid</span>
                        <span className="font-mono font-bold text-ink tabular-nums">
                          {formatMinorUnits(row.paidMinor, trip.currency)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-ink-muted block">Consumed</span>
                        <span className="font-mono font-bold text-ink tabular-nums">
                          {formatMinorUnits(row.consumedMinor, trip.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* Simplified Debt Resolution Suggestions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent" />
            <span>Simplified Peer Transfers ({summary.suggestedTransfers.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {summary.suggestedTransfers.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-positive-bg text-positive border border-positive-border flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-ink">
                {expenses.length === 0
                  ? 'No shared expenses recorded yet'
                  : 'Every traveler balance is currently settled'}
              </p>
              <p className="text-xs text-ink-secondary">
                {expenses.length === 0
                  ? 'Add expenses in the Expenses view to compute peer balances in real time.'
                  : 'Visit Analytics & Final Settlement to review trip reports or close this trip.'}
              </p>
            </div>
          ) : (
            summary.suggestedTransfers.map((transfer) => {
              const fromMember = memberById.get(transfer.fromMemberId);
              const toMember = memberById.get(transfer.toMemberId);
              const allowed = canRecordTransfer(transfer);

              return (
                <div
                  key={transfer.id}
                  className="p-3.5 rounded-2xl bg-subtle/60 border border-border-main flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={fromMember?.displayName ?? 'Sender'}
                      avatarUrl={fromMember?.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-ink flex flex-wrap items-center gap-1.5">
                        <span>{fromMember?.displayName ?? 'Former Member'}</span>
                        <span className="text-ink-muted font-medium">pays</span>
                        <span>{toMember?.displayName ?? 'Former Member'}</span>
                      </p>
                      {!allowed && (
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          Only {fromMember?.displayName ?? 'payer'},{' '}
                          {toMember?.displayName ?? 'recipient'}, or an owner/admin can record this.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="font-mono text-base font-extrabold text-brand tabular-nums">
                      {formatMinorUnits(transfer.amountMinor, trip.currency)}
                    </span>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!allowed || isMutating}
                      onClick={() => openSettleForTransfer(transfer)}
                    >
                      Record Payment
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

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
