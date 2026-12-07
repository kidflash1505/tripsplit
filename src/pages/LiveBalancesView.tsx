import React from 'react';
import { Scale, Clock, ArrowRight } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { NavigationPage, Trip } from '../types/trip';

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
        description="Create a trip to track members and calculate live balances once expenses are added."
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
            Live Balances & Debt Matrix
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Real-time balance tracking for {trip.title} ({trip.currency}).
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

      <div className="p-5 rounded-2xl bg-[#F7FBFF] border border-dashed border-[#BCDDFC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#D9EEFF] text-[#11145A] flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#B65B0A] bg-[#F28C28]/15 px-2 py-0.5 rounded-full mb-1">
              <Clock className="w-3 h-3" />
              <span>Database Integration Pending</span>
            </div>
            <h3 className="text-sm font-bold text-[#11145A]">
              Live Balances & Settlements Will Compute From Real Expenses
            </h3>
            <p className="text-xs text-[#172B4D]/70 mt-0.5 leading-relaxed">
              This view shows your real database-backed trip members below. Balance totals and debt
              transfers will be calculated once expenses and settlements are integrated.
            </p>
          </div>
        </div>
      </div>

      <Card className="border border-[#BCDDFC]/80">
        <CardHeader>
          <CardTitle className="text-base">
            Trip Members ({trip.members.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {trip.members.map((member) => (
            <div
              key={member.id}
              className="p-4 rounded-xl bg-white border border-[#BCDDFC]/70 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={member.displayName} avatarUrl={member.avatarUrl} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#11145A] truncate">{member.displayName}</p>
                  <p className="text-xs text-[#172B4D]/60 capitalize">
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
