import React from 'react';
import { ArrowRight, Clock, PieChart, Wallet } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { formatMinorUnits } from '../lib/currency';
import type { NavigationPage, Trip } from '../types/trip';

export interface AnalyticsSettlementViewProps {
  trip: Trip | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenCreateTrip: () => void;
  onNavigate: (page: NavigationPage) => void;
}

export const AnalyticsSettlementView: React.FC<AnalyticsSettlementViewProps> = ({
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

  if (!trip) {
    return (
      <EmptyState
        title="No trip selected"
        description="Create a trip to review settlement simplification once the settlement workflow is connected."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
            Insights &amp; Settlements
          </span>
          <h2 className="font-display text-3xl sm:text-4xl text-ink mt-0.5">
            Analytics &amp; Minimum-Transaction Settlement
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary mt-1">
            Expenditure overview and settlement status for {trip.title}.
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

      <Card>
        <CardHeader gap="md">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-subtle border border-border-main text-2xl flex items-center justify-center shrink-0">
              {trip.emoji}
            </span>
            <div className="min-w-0">
              <CardTitle className="text-lg truncate">{trip.title}</CardTitle>
              <p className="text-xs text-ink-muted flex items-center gap-1.5 mt-0.5">
                <Wallet className="w-3.5 h-3.5 text-positive shrink-0" />
                <span>
                  Planned Budget:{' '}
                  <strong className="font-mono text-ink tabular-nums">
                    {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
                  </strong>
                </span>
              </p>
            </div>
          </div>
          <Badge variant="azure" size="sm">
            {trip.currency}
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="p-6 sm:p-8 rounded-2xl bg-subtle/50 border border-dashed border-border-strong text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-info-bg border border-info-border text-info flex items-center justify-center mx-auto">
              <PieChart className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-warning bg-warning-bg border border-warning-border px-3 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5" />
                <span>Database Integration Pending</span>
              </div>
              <h3 className="font-display text-xl text-ink pt-1">
                Settlement Simplification &amp; Repayment History Coming Soon
              </h3>
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                Recorded expenses already feature a live category chart in the Expenses workspace.
                End-to-end minimum-transaction settlement transfers and repayment logging will
                connect here in the settlement milestone—no fabricated figures are shown.
              </p>
            </div>
            <div className="pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('expenses')}
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                Open Expenses &amp; Breakdown
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
