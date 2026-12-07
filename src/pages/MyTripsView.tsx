import React, { useState } from 'react';
import { Plus, Search, Calendar, MapPin, Users, ArrowRight, Wallet } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { formatMinorUnits } from '../lib/currency';
import { Trip, NavigationPage } from '../types/trip';

export interface MyTripsViewProps {
  trips: Trip[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectTrip: (tripId: string) => void;
  onNavigate: (page: NavigationPage) => void;
  onOpenCreateTrip: () => void;
}

export const MyTripsView: React.FC<MyTripsViewProps> = ({
  trips,
  isLoading,
  error,
  onRetry,
  onSelectTrip,
  onNavigate,
  onOpenCreateTrip,
}) => {
  const [filter, setFilter] = useState<'all' | 'ongoing' | 'planning' | 'completed'>('all');
  const [search, setSearch] = useState('');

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
            My Trips
          </h2>
          <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1">
            Browse, create, and organize itineraries with your travel circles.
          </p>
        </div>

        <div className="flex items-center gap-2">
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
        <div className="flex items-center gap-1 p-1 bg-[#D9EEFF]/70 rounded-xl max-w-md border border-[#BCDDFC]/60">
          {(['all', 'ongoing', 'planning', 'completed'] as const).map((tab) => (
            <button
              type="button"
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

        <div className="w-full md:w-72">
          <Input
            placeholder="Search destination or trip title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {/* Content Rendering: Loading vs Error vs Empty vs Grid */}
      {isLoading && trips.length === 0 ? (
        <LoadingState count={3} type="card" />
      ) : error && trips.length === 0 ? (
        <ErrorState
          title="Could not load trips"
          message={error}
          onRetry={onRetry}
        />
      ) : trips.length === 0 ? (
        <EmptyState
          title="You have no trips yet"
          description="Create your first trip to get started with routes, budgets, and collaborative splitting."
          actionLabel="Create Your First Trip"
          onAction={onOpenCreateTrip}
        />
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          title="No matching trips found"
          description={
            search
              ? `No trips match "${search}". Try clearing your search keyword.`
              : `You don't have any trips in the "${filter}" category yet.`
          }
          actionLabel="Create a New Trip"
          onAction={onOpenCreateTrip}
          secondaryActionLabel={search ? 'Clear Search' : 'Show All'}
          onSecondaryAction={search ? () => setSearch('') : () => setFilter('all')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTrips.map((trip) => (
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
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-3xl p-2.5 bg-[#E8F5FF] rounded-2xl shrink-0">
                      {trip.emoji}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-[#11145A] text-base leading-snug truncate">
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
                    {trip.description || 'No description provided yet.'}
                  </p>

                  <div className="space-y-2 text-xs text-[#172B4D]/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#11145A] shrink-0" />
                        <span className="font-mono tabular-nums">
                          {trip.startDate} to {trip.endDate}
                        </span>
                      </span>
                      <Badge variant="sky" size="sm">
                        {trip.currency}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#11145A] shrink-0" />
                        <span>
                          {trip.members.length}{' '}
                          {trip.members.length === 1 ? 'member' : 'members'}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[#11145A] font-semibold tabular-nums">
                        <Wallet className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                        <span>{formatMinorUnits(trip.totalBudgetMinor, trip.currency)}</span>
                      </span>
                    </div>
                  </div>

                  {trip.currentUserMembershipStatus === 'invited' && (
                    <Badge variant="orange" size="sm">
                      Pending Invite
                    </Badge>
                  )}
                </CardContent>
              </div>

              {/* Card Action Footer */}
              <div className="p-4 px-5 bg-[#F7FBFF] border-t border-[#E8F5FF] flex items-center justify-between text-xs font-bold text-[#11145A]">
                <span>Open Trip Overview</span>
                <ArrowRight className="w-4 h-4 text-[#F28C28]" />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
