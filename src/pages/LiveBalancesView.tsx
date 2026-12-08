import React from 'react';
import { ArrowRight, Clock, Scale } from 'lucide-react';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { summarizeTripMembers } from '../lib/memberRules';
import type { NavigationPage, Trip } from '../types/trip';

export interface LiveBalancesViewProps {
  trip: Trip | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenCreateTrip: () => void;
  onNavigate: (page: NavigationPage) => void;
}

export const LiveBalancesView: React.FC<LiveBalancesViewProps> = ({
  trip,
  isLoading,
  error,
  onRetry,
  onOpenCreateTrip,
  onNavigate,
}) => {
  if (isLoading && !trip) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <LoadingState count={3} type="metric" />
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

  if (!trip) {
    return (
      <EmptyState
        title="No trip selected"
        description="Create a trip to track members and calculate live balances once expenses and settlements are connected."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  const memberSummary = summarizeTripMembers(trip.members);
  const participantRoster = [...memberSummary.activeMembers, ...memberSummary.invitedMembers];

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
            Balance Matrix
          </span>
          <h2 className="font-display text-3xl sm:text-4xl text-ink mt-0.5">
            Live Balances &amp; Debt Matrix
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary mt-1">
            Real-time balance status for {trip.title} ({trip.currency}).
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onNavigate('trip-overview')}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Back to Trip Overview
        </Button>
      </div>

      <div className="p-5 sm:p-6 rounded-2xl bg-subtle/60 border border-dashed border-border-strong flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-info-bg border border-info-border text-info flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-warning bg-warning-bg border border-warning-border px-2.5 py-0.5 rounded-full mb-1.5">
              <Clock className="w-3 h-3" />
              <span>Database Integration Pending</span>
            </div>
            <h3 className="font-display text-lg text-ink">
              Live Balances &amp; Settlements Integration Not Connected Yet
            </h3>
            <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed max-w-2xl">
              Your real Supabase-backed trip roster is displayed below. Individual net balances and
              settlement recommendations will appear here once the settlement calculation ledger
              milestone is connected. No mock balances or placeholder numbers are shown.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onNavigate('expenses')}
          rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          className="shrink-0 self-start sm:self-center"
        >
          View Expenses
        </Button>
      </div>

      <Card>
        <CardHeader gap="sm">
          <CardTitle className="text-lg">
            Trip Participants ({participantRoster.length})
          </CardTitle>
          <Badge variant="sky" size="sm">
            {memberSummary.activeCount} active
            {memberSummary.invitedCount > 0 ? ` · ${memberSummary.invitedCount} pending` : ''}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {participantRoster.map((member) => (
            <div
              key={member.id}
              className="p-4 rounded-xl bg-subtle/50 border border-border-main flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  name={member.displayName}
                  avatarUrl={member.avatarUrl}
                  size="md"
                  className="ring-2 ring-surface"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">{member.displayName}</p>
                  <p className="text-xs text-ink-muted capitalize">
                    {member.role} · {member.membershipStatus}
                  </p>
                </div>
              </div>
              <Badge variant="neutral" size="sm">
                Pending
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};
