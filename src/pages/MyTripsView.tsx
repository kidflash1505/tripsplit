import React, { useMemo, useState } from 'react';
import { KeyRound, Plus, Search } from 'lucide-react';
import { PendingInvitationsBanner } from '../components/members/PendingInvitationsBanner';
import { TripCard } from '../components/trips/TripCard';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { formatLocalDateIso } from '../lib/expenseAttendance';
import {
  countTripsByDiscoveryFilter,
  filterTrips,
  type TripDiscoveryFilter,
} from '../lib/tripDiscovery';
import type { NavigationPage, Trip } from '../types/trip';

export interface MyTripsViewProps {
  trips: Trip[];
  activeTripId?: string | null;
  isLoading: boolean;
  error: string | null;
  acceptingTripId: string | null;
  onRetry: () => void;
  onSelectTrip: (tripId: string) => void;
  onNavigate: (page: NavigationPage) => void;
  onOpenCreateTrip: () => void;
  onOpenJoinTrip: () => void;
  onAcceptInvite: (tripId: string) => Promise<void>;
}

const FILTER_TABS: Array<{ id: TripDiscoveryFilter; label: string }> = [
  { id: 'all', label: 'All Trips' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'ongoing', label: 'Ongoing' },
  { id: 'planning', label: 'Planning' },
  { id: 'completed', label: 'Completed' },
];

export const MyTripsView: React.FC<MyTripsViewProps> = ({
  trips,
  activeTripId = null,
  isLoading,
  error,
  acceptingTripId,
  onRetry,
  onSelectTrip,
  onNavigate,
  onOpenCreateTrip,
  onOpenJoinTrip,
  onAcceptInvite,
}) => {
  const [filter, setFilter] = useState<TripDiscoveryFilter>('all');
  const [search, setSearch] = useState('');
  const todayIso = formatLocalDateIso(new Date());

  const counts = useMemo(
    () => countTripsByDiscoveryFilter(trips, todayIso),
    [trips, todayIso],
  );

  const filteredTrips = useMemo(
    () => filterTrips(trips, filter, search, todayIso),
    [trips, filter, search, todayIso],
  );

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Top Editorial Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
            Travel Collection
          </span>
          <h2 className="font-display text-3xl sm:text-4xl text-ink mt-0.5">
            My Trips
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary mt-1">
            Discover upcoming departures, ongoing routes, and shared travel budgets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onOpenJoinTrip}
            leftIcon={<KeyRound className="w-4 h-4" />}
          >
            Join Trip
          </Button>
          <Button
            type="button"
            variant="accent"
            size="md"
            onClick={onOpenCreateTrip}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create New Trip
          </Button>
        </div>
      </div>

      {/* Pending Email Invitations */}
      <PendingInvitationsBanner
        trips={trips}
        acceptingTripId={acceptingTripId}
        onAcceptInvite={onAcceptInvite}
        onPreviewTrip={(tripId) => {
          onSelectTrip(tripId);
          onNavigate('trip-overview');
        }}
      />

      {/* Filter & Search Toolbar */}
      <div className="bg-surface p-2 sm:p-2.5 rounded-2xl border border-border-main shadow-[var(--shadow-card)] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 bg-subtle rounded-xl border border-border-main overflow-x-auto"
          role="tablist"
          aria-label="Filter trips"
        >
          {FILTER_TABS.map((tab) => {
            const isSelected = filter === tab.id;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={isSelected}
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-brand text-brand-fg shadow-xs'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface/70'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                    isSelected ? 'bg-white/20 text-brand-fg' : 'bg-surface text-ink-muted'
                  }`}
                >
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="w-full lg:w-80">
          <Input
            placeholder="Search destination, title, or notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {/* Content Grid */}
      {isLoading && trips.length === 0 ? (
        <LoadingState count={3} type="card" />
      ) : error && trips.length === 0 ? (
        <ErrorState title="Could not load trips" message={error} onRetry={onRetry} />
      ) : trips.length === 0 ? (
        <EmptyState
          title="You have no trips yet"
          description="Create your first trip or join one with an invite code to start collaborating."
          actionLabel="Create Your First Trip"
          onAction={onOpenCreateTrip}
          secondaryActionLabel="Join with Code"
          onSecondaryAction={onOpenJoinTrip}
        />
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          title="No matching trips found"
          description={
            search
              ? `No trips match "${search}". Try clearing your search keyword.`
              : `You don't have any trips in the "${filter}" filter yet.`
          }
          actionLabel="Create a New Trip"
          onAction={onOpenCreateTrip}
          secondaryActionLabel={search ? 'Clear Search' : 'Show All'}
          onSecondaryAction={search ? () => setSearch('') : () => setFilter('all')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTrips.map((trip) => (
            <TripCard
              key={trip.id}
              trip={trip}
              todayIso={todayIso}
              isSelected={trip.id === activeTripId}
              onOpenTrip={(tripId) => {
                onSelectTrip(tripId);
                onNavigate('trip-overview');
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
