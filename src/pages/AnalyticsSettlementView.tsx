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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#11145A]">
            Analytics & Minimum-Transaction Settlement
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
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

      <Card className="border border-[#BCDDFC]/80">
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-2xl p-2 bg-[#E8F5FF] rounded-xl shrink-0">{trip.emoji}</span>
            <div className="min-w-0">
              <CardTitle className="text-base truncate">{trip.title}</CardTitle>
              <p className="text-xs text-[#172B4D]/70 flex items-center gap-2 mt-0.5">
                <Wallet className="w-3.5 h-3.5 text-[#16A36A]" />
                <span>
                  Planned Budget:{' '}
                  <strong className="font-mono text-[#11145A]">
                    {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
                  </strong>
                </span>
              </p>
            </div>
          </div>
          <Badge variant="sky" size="sm">
            {trip.currency}
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="p-6 rounded-2xl bg-[#F7FBFF] border border-dashed border-[#BCDDFC] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#D9EEFF] text-[#11145A] flex items-center justify-center mx-auto">
              <PieChart className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B65B0A] bg-[#F28C28]/15 px-2.5 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5" />
                <span>Database Integration Pending</span>
              </div>
              <h3 className="text-base font-bold text-[#11145A] pt-1">
                Analytics & Settlement History Coming Soon
              </h3>
              <p className="text-xs sm:text-sm text-[#172B4D]/70 leading-relaxed">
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
