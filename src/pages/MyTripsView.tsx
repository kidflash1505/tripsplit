import React, { useState } from 'react';
import { Plus, Search, Calendar, MapPin, Users, ArrowRight } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { Trip, NavigationPage } from '../types/trip';

export interface MyTripsViewProps {
  trips: Trip[];
  onSelectTrip: (tripId: string) => void;
  onNavigate: (page: NavigationPage) => void;
  onOpenCreateTrip: () => void;
}

export const MyTripsView: React.FC<MyTripsViewProps> = ({
  trips,
  onSelectTrip,
  onNavigate,
  onOpenCreateTrip,
}) => {
  const [filter, setFilter] = useState<'all' | 'ongoing' | 'planning' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [simulateLoading, setSimulateLoading] = useState(false);

  const filteredTrips = trips.filter((t) => {
    const matchesFilter = filter === 'all' || t.status === filter;
    const matchesSearch =
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.destination.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Top Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#11145A]">
            My Expeditions
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Browse, plan, and organize multi-stop itineraries with your travel circles.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* State Demo Toggle for Testing */}
          <button
            onClick={() => setSimulateLoading(!simulateLoading)}
            className="text-[11px] font-medium text-[#11145A] bg-[#D9EEFF] hover:bg-[#BCDDFC] px-2.5 py-1.5 rounded-lg border border-[#BCDDFC]"
            title="Toggle skeleton loading state for inspection"
          >
            {simulateLoading ? 'Show Content' : 'Simulate Loading'}
          </button>
          <Button
            variant="accent"
            size="sm"
            onClick={onOpenCreateTrip}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create New Trip
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Segmented Filter Buttons */}
        <div className="flex items-center gap-1 p-1 bg-[#D9EEFF]/70 rounded-xl max-w-md border border-[#BCDDFC]/60">
          {(['all', 'ongoing', 'planning', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold capitalize transition-all whitespace-nowrap ${
                filter === tab
                  ? 'bg-white text-[#11145A] shadow-xs'
                  : 'text-[#172B4D]/70 hover:text-[#11145A]'
              }`}
            >
              {tab === 'all' ? `All (${trips.length})` : tab}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="w-full md:w-72">
          <Input
            placeholder="Search destination or trip title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {/* Content Rendering: Loading state vs Empty state vs Grid */}
      {simulateLoading ? (
        <LoadingState count={3} type="card" />
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          title="No trips found"
          description={
            search
              ? `No expeditions match "${search}". Try clearing your search keyword.`
              : `You don't have any trips in the "${filter}" category yet.`
          }
          actionLabel="Create a New Trip"
          onAction={onOpenCreateTrip}
          secondaryActionLabel={search ? 'Clear Search' : undefined}
          onSecondaryAction={search ? () => setSearch('') : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTrips.map((trip) => {
            const budgetPercent = Math.min(
              100,
              Math.round((trip.totalSpent / trip.totalBudget) * 100)
            );
            return (
              <Card
                key={trip.id}
                hoverEffect
                className="flex flex-col justify-between border border-[#BCDDFC]/80 cursor-pointer"
                onClick={() => {
                  onSelectTrip(trip.id);
                  onNavigate('trip-overview');
                }}
              >
                <div>
                  {/* Card Header Strip */}
                  <div className="p-5 pb-3 border-b border-[#E8F5FF] flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl p-2.5 bg-[#E8F5FF] rounded-2xl">
                        {trip.emoji}
                      </span>
                      <div>
                        <h3 className="font-extrabold text-[#11145A] text-base leading-snug group-hover:text-[#F28C28]">
                          {trip.title}
                        </h3>
                        <p className="text-xs text-[#172B4D]/70 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
                          <span className="truncate">{trip.destination}</span>
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={
                        trip.status === 'ongoing'
                          ? 'green'
                          : trip.status === 'planning'
                          ? 'orange'
                          : 'neutral'
                      }
                      size="sm"
                    >
                      {trip.status}
                    </Badge>
                  </div>

                  {/* Card Body */}
                  <CardContent className="space-y-4">
                    <p className="text-xs text-[#172B4D]/80 line-clamp-2 leading-relaxed">
                      {trip.description}
                    </p>

                    <div className="space-y-2 text-xs text-[#172B4D]/70">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#11145A]" />
                          <span>{trip.startDate} to {trip.endDate}</span>
                        </span>
                        <span>{trip.stops.length} stops</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#11145A]" />
                          <span>{trip.members.length} members</span>
                        </span>
                        <span className="font-mono text-[#11145A] font-semibold tabular-nums">
                          ${trip.totalSpent} spent
                        </span>
                      </div>
                    </div>

                    {/* Budget meter */}
                    <div className="pt-2">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-[#172B4D]/60 font-medium">Budget Tracking</span>
                        <span className="font-mono font-bold text-[#11145A] tabular-nums">
                          {budgetPercent}% (${trip.totalBudget})
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[#D9EEFF] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#11145A] rounded-full"
                          style={{ width: `${budgetPercent}%` }}
                        />
                      </div>
                    </div>
                  </CardContent>
                </div>

                {/* Card Action Footer */}
                <div className="p-4 px-5 bg-[#F7FBFF] border-t border-[#E8F5FF] flex items-center justify-between text-xs font-bold text-[#11145A]">
                  <span>Open Itinerary</span>
                  <ArrowRight className="w-4 h-4 text-[#F28C28]" />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
