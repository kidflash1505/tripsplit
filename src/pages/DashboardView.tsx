import React from 'react';
import {
  ArrowRight,
  Calendar,
  Compass,
  KeyRound,
  Map as MapIcon,
  MapPin,
  Plus,
  Sparkles,
} from 'lucide-react';
import { PendingInvitationsBanner } from '../components/members/PendingInvitationsBanner';
import { TripCard } from '../components/trips/TripCard';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DestinationImage } from '../components/ui/DestinationImage';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { formatMinorUnits } from '../lib/currency';
import {
  FEATURED_INDIAN_DESTINATIONS,
  type DestinationPhotoPreset,
} from '../lib/destinationImages';
import { formatLocalDateIso } from '../lib/expenseAttendance';
import { summarizeTripMembers } from '../lib/memberRules';
import { getRecentTrips, getUpcomingTrips } from '../lib/tripDiscovery';
import type { NavigationPage, Trip } from '../types/trip';

export interface DashboardViewProps {
  profileName: string;
  trips: Trip[];
  activeTrip: Trip | null;
  activeTripStopsCount?: number;
  isLoading: boolean;
  error: string | null;
  acceptingTripId: string | null;
  onRetry: () => void;
  onNavigate: (page: NavigationPage) => void;
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
  onOpenJoinTrip: () => void;
  onStartTripFromDestination: (preset: DestinationPhotoPreset) => void;
  onAcceptInvite: (tripId: string) => Promise<void>;
}

function getTripDayCount(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return 1;
  }
  return Math.round((endMs - startMs) / 86400000) + 1;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profileName,
  trips,
  activeTrip,
  activeTripStopsCount = 0,
  isLoading,
  error,
  acceptingTripId,
  onRetry,
  onNavigate,
  onSelectTrip,
  onOpenCreateTrip,
  onOpenJoinTrip,
  onStartTripFromDestination,
  onAcceptInvite,
}) => {
  const firstName = profileName.trim().split(/\s+/)[0] || 'Traveler';
  const todayIso = formatLocalDateIso(new Date());

  const ongoingCount = trips.filter((t) => t.status === 'ongoing').length;
  const planningCount = trips.filter((t) => t.status === 'planning').length;
  const completedCount = trips.filter((t) => t.status === 'completed').length;

  const upcomingTrips = getUpcomingTrips(trips, todayIso);
  const recentTrips = getRecentTrips(trips).slice(0, 6);

  const activeTripMemberSummary = activeTrip ? summarizeTripMembers(activeTrip.members) : null;
  const activeTripDays = activeTrip
    ? getTripDayCount(activeTrip.startDate, activeTrip.endDate)
    : 0;

  return (
    <div className="space-y-8 pb-16 lg:pb-8">
      {/* Editorial Hero Discovery & Welcome Banner */}
      <section className="relative overflow-hidden rounded-3xl hero-gradient text-white shadow-lg border border-white/10">
        <DestinationImage
          coverImageUrl={activeTrip?.coverImageUrl ?? '/images/destinations/default-travel.jpg'}
          destination={activeTrip?.destination ?? 'India'}
          title={activeTrip?.title ?? 'TripSplit Adventure'}
          priority
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/55 to-black/35 pointer-events-none" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 flex flex-col xl:flex-row xl:items-center justify-between gap-7">
          <div className="max-w-xl space-y-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F4A261]">
              <Compass className="w-3.5 h-3.5" />
              <span>Your Travel Companion</span>
            </span>

            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl text-white leading-[1.12]">
              Where to next, {firstName}?
            </h2>

            <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-lg">
              Plan multi-stop journeys, share instant invite links with friends, and split shared
              costs transparently across every stop.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                variant="accent"
                size="md"
                onClick={onOpenCreateTrip}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Create Trip
              </Button>
              <Button
                type="button"
                variant="hero"
                size="md"
                onClick={onOpenJoinTrip}
                leftIcon={<KeyRound className="w-4 h-4" />}
              >
                Join Trip
              </Button>
              {activeTrip && (
                <Button
                  type="button"
                  variant="hero"
                  size="md"
                  onClick={() => onNavigate('trip-overview')}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Open {activeTrip.title}
                </Button>
              )}
            </div>
          </div>

          {/* Active Trip Spotlight Preview */}
          {activeTrip && activeTripMemberSummary && (
            <div className="xl:w-[360px] shrink-0 rounded-2xl bg-black/45 backdrop-blur-md border border-white/20 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl p-2 rounded-xl bg-white/15 border border-white/20 shrink-0">
                    {activeTrip.emoji}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/70 block">
                      Active Trip Spotlight
                    </span>
                    <h3 className="font-display text-lg text-white truncate">
                      {activeTrip.title}
                    </h3>
                  </div>
                </div>
                <Badge
                  variant={
                    activeTrip.status === 'ongoing'
                      ? 'green'
                      : activeTrip.status === 'planning'
                      ? 'orange'
                      : 'neutral'
                  }
                  size="sm"
                >
                  {activeTrip.status}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/85">
                <span className="inline-flex items-center gap-1 min-w-0 truncate">
                  <MapPin className="w-3.5 h-3.5 text-[#F4A261] shrink-0" />
                  <span className="truncate">
                    {activeTrip.origin.trim()
                      ? `${activeTrip.origin.trim()} → ${activeTrip.destination}`
                      : activeTrip.destination}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px]">
                  <Calendar className="w-3.5 h-3.5 text-white/75 shrink-0" />
                  <span>
                    {activeTrip.startDate} → {activeTrip.endDate}
                  </span>
                </span>
              </div>

              <div className="pt-2.5 border-t border-white/15 flex items-end justify-between gap-3">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/70 block">
                    Planned Budget ({activeTrip.currency})
                  </span>
                  <span className="text-xl font-extrabold font-mono tabular-nums text-white">
                    {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="hero"
                  size="sm"
                  onClick={() => onNavigate('route-planner')}
                  leftIcon={<MapIcon className="w-3.5 h-3.5" />}
                >
                  {activeTripStopsCount} {activeTripStopsCount === 1 ? 'Stop' : 'Stops'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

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

      {/* Workspace Summary Ribbon (Clean editorial bar — no card-on-card clutter) */}
      {activeTrip && activeTripMemberSummary && (
        <section
          aria-label="Active trip workspace metrics"
          className="bg-surface rounded-2xl border border-border-main shadow-[var(--shadow-card)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border-soft"
        >
          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
              Active Budget
            </span>
            <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1 font-mono tabular-nums truncate">
              {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
            </p>
            <span className="text-xs text-ink-secondary">Currency: {activeTrip.currency}</span>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
              Travel Circle
            </span>
            <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1 tabular-nums">
              {activeTripMemberSummary.activeCount}{' '}
              {activeTripMemberSummary.activeCount === 1 ? 'Traveler' : 'Travelers'}
            </p>
            <span className="text-xs text-ink-secondary">
              {activeTripMemberSummary.invitedCount > 0
                ? `${activeTripMemberSummary.invitedCount} pending · ${activeTripMemberSummary.activePartialCount} partial`
                : `${activeTripMemberSummary.activePartialCount} partial attendance`}
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
              Route &amp; Span
            </span>
            <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1 tabular-nums">
              {activeTripStopsCount} {activeTripStopsCount === 1 ? 'Stop' : 'Stops'}
            </p>
            <span className="text-xs text-ink-secondary font-mono tabular-nums">
              {activeTripDays} {activeTripDays === 1 ? 'day' : 'days'} scheduled
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
              All Your Trips
            </span>
            <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1 tabular-nums">
              {trips.length}
            </p>
            <span className="text-xs text-ink-secondary">
              {ongoingCount} ongoing · {planningCount} planning · {completedCount} done
            </span>
          </div>
        </section>
      )}

      {/* Main Trip Discovery Sections */}
      {isLoading && trips.length === 0 ? (
        <LoadingState count={3} type="card" />
      ) : error && trips.length === 0 ? (
        <ErrorState title="Unable to load your trips" message={error} onRetry={onRetry} />
      ) : trips.length === 0 ? (
        <EmptyState
          title="Start your first group journey"
          description="Create a trip below or pick one of the curated Indian destinations to pre-fill your route and cover photograph, or join with an invite code."
          actionLabel="Create Your First Trip"
          onAction={onOpenCreateTrip}
          secondaryActionLabel="Join with Invite Code"
          onSecondaryAction={onOpenJoinTrip}
        />
      ) : (
        <div className="space-y-8">
          {/* Upcoming Trips */}
          {upcomingTrips.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand">
                    On the Calendar
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl text-ink mt-0.5">
                    Upcoming Trips ({upcomingTrips.length})
                  </h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate('my-trips')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Browse All
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {upcomingTrips.slice(0, 3).map((trip) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    todayIso={todayIso}
                    isSelected={activeTrip?.id === trip.id}
                    onOpenTrip={(tripId) => {
                      onSelectTrip(tripId);
                      onNavigate('trip-overview');
                    }}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Recent Trips */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                  Your Workspace
                </span>
                <h3 className="font-display text-2xl sm:text-3xl text-ink mt-0.5">
                  Recent Trips ({trips.length})
                </h3>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onNavigate('my-trips')}
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                View All Trips
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recentTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  todayIso={todayIso}
                  isSelected={activeTrip?.id === trip.id}
                  onOpenTrip={(tripId) => {
                    onSelectTrip(tripId);
                    onNavigate('trip-overview');
                  }}
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Curated Indian Destinations Quick-Start Discovery */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>Destination Templates</span>
            </span>
            <h3 className="font-display text-2xl sm:text-3xl text-ink mt-0.5">
              Inspired by Iconic Indian Journeys
            </h3>
            <p className="text-xs sm:text-sm text-ink-secondary mt-1">
              Click any destination to launch a new trip pre-filled with its curated cover photo.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
          {FEATURED_INDIAN_DESTINATIONS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onStartTripFromDestination(preset)}
              className="group relative aspect-[3/4] rounded-2xl overflow-hidden border border-border-main text-left shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] hover:-translate-y-0.5 transition-all"
            >
              <DestinationImage
                coverImageUrl={preset.imageUrl}
                destination={preset.label}
                alt={preset.alt}
                fallbackEmoji={preset.emoji}
                className="transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/50 text-white text-[10px] font-semibold backdrop-blur-xs border border-white/15">
                {preset.emoji}
              </div>
              <div className="absolute bottom-3 left-3 right-3 text-white space-y-0.5">
                <p className="font-display text-lg leading-tight">{preset.label}</p>
                <p className="text-[11px] text-white/80 line-clamp-2 leading-snug">
                  {preset.region}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
