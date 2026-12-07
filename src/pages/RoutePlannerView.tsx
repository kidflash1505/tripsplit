import React from 'react';
import { Map, MapPin, Calendar, Clock, ArrowRight } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { NavigationPage, Trip } from '../types/trip';

export interface RoutePlannerViewProps {
  trip: Trip | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenCreateTrip: () => void;
  onNavigate: (page: NavigationPage) => void;
}

export const RoutePlannerView: React.FC<RoutePlannerViewProps> = ({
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
        <LoadingState count={3} type="route" />
      </div>
    );
  }

  if (error && !trip) {
    return (
      <ErrorState
        title="Unable to load route planner"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!trip) {
    return (
      <EmptyState
        title="No trip selected"
        description="Create a trip first to plan route stops and transport segments."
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
            Multi-Stop Route Planner
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Itinerary waypoints and transport segments for {trip.title}.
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
              <p className="text-xs text-[#172B4D]/70 flex flex-wrap items-center gap-2 mt-0.5">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#F28C28]" />
                  <span>{trip.destination}</span>
                </span>
                <span>·</span>
                <span className="flex items-center gap-1 font-mono tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#11145A]" />
                  <span>
                    {trip.startDate} to {trip.endDate}
                  </span>
                </span>
              </p>
            </div>
          </div>
          <Badge variant="sky" size="sm">
            {trip.status}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-6 rounded-2xl bg-[#F7FBFF] border border-dashed border-[#BCDDFC] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#D9EEFF] text-[#11145A] flex items-center justify-center mx-auto">
              <Map className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B65B0A] bg-[#F28C28]/15 px-2.5 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5" />
                <span>Database Integration Pending</span>
              </div>
              <h3 className="text-base font-bold text-[#11145A] pt-1">
                Route Stops & Transport Legs Coming Soon
              </h3>
              <p className="text-xs sm:text-sm text-[#172B4D]/70 leading-relaxed">
                This module is not connected to route stops and transport legs in Supabase yet. No
                sample routes or mock stops are shown here so your trip workspace remains accurate.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
