import React from 'react';
import { PieChart, Clock, ArrowRight, Wallet } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { formatMinorUnits } from '../lib/currency';
import { NavigationPage, Trip } from '../types/trip';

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
        description="Create a trip to review spending analytics and simplified settlements once expenses are recorded."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
            Insights & Settlements
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1238] mt-0.5">
            Analytics & Minimum-Transaction Settlement
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Expenditure breakdown and settlement workflow for {trip.title}.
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

      <Card className="border border-[#D4E7FA]">
        <CardHeader gap="md">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[#F0F7FF] border border-[#D4E7FA] text-2xl flex items-center justify-center shrink-0">
              {trip.emoji}
            </span>
            <div className="min-w-0">
              <CardTitle className="text-base truncate">{trip.title}</CardTitle>
              <p className="text-xs text-[#64748B] flex items-center gap-1.5 mt-0.5">
                <Wallet className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                <span>
                  Planned Budget:{' '}
                  <strong className="font-mono text-[#0B1238] tabular-nums">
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
          <div className="p-6 sm:p-8 rounded-2xl bg-[#F6FAFF] border border-dashed border-[#C4DDF7] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#E0F2FE] border border-[#BAE6FD] text-[#0284C7] flex items-center justify-center mx-auto">
              <PieChart className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B45309] bg-[#FFF4E8] border border-[#F28C28]/35 px-3 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5 text-[#F28C28]" />
                <span>Database Integration Pending</span>
              </div>
              <h3 className="text-base font-extrabold text-[#0B1238] pt-1">
                Analytics & Settlement History Coming Soon
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                This module is not connected to expenses and settlements in Supabase yet. No
                sample category charts or hardcoded debt counts are shown here.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
