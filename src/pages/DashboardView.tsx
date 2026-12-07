import React from 'react';
import {
  Compass,
  Plus,
  ArrowRight,
  Calendar,
  Wallet,
  Users,
  Sparkles,
  Clock,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { formatMinorUnits } from '../lib/currency';
import { Trip, NavigationPage } from '../types/trip';

export interface DashboardViewProps {
  profileName: string;
  trips: Trip[];
  activeTrip: Trip | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (page: NavigationPage) => void;
  onSelectTrip: (tripId: string) => void;
  onOpenCreateTrip: () => void;
}

function getTripDayCount(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return 1;
  }
  return Math.round((endMs - startMs) / 86400000) + 1;
}

function getStatusBadgeVariant(status: Trip['status']): 'green' | 'orange' | 'neutral' {
  if (status === 'ongoing') return 'green';
  if (status === 'planning') return 'orange';
  return 'neutral';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profileName,
  trips,
  activeTrip,
  isLoading,
  error,
  onRetry,
  onNavigate,
  onSelectTrip,
  onOpenCreateTrip,
}) => {
  const firstName = profileName.trim().split(/\s+/)[0] || 'Traveler';

  const ongoingCount = trips.filter((t) => t.status === 'ongoing').length;
  const planningCount = trips.filter((t) => t.status === 'planning').length;
  const completedCount = trips.filter((t) => t.status === 'completed').length;
  const partialAttendanceCount = activeTrip
    ? activeTrip.members.filter((m) => m.isMidTripJoiner || m.isEarlyLeaver).length
    : 0;

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Welcome Banner Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#11145A] via-[#161B6D] to-[#1D237A] text-white p-6 sm:p-8 shadow-md">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold backdrop-blur-xs mb-3 border border-white/15">
            <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>Live Supabase Workspace</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Welcome back, {firstName}!
          </h2>
          <p className="mt-2 text-sm text-[#D9EEFF]/80 leading-relaxed max-w-xl">
            Manage your multi-stop itineraries, trip budgets, and travel circles backed directly by
            your TripSplit workspace.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              variant="accent"
              size="md"
              onClick={onOpenCreateTrip}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Create Trip
            </Button>
            {activeTrip && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => onNavigate('trip-overview')}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Open Active Trip
              </Button>
            )}
          </div>
        </div>

        {/* Decorative background watermark graphic */}
        <div className="absolute right-0 bottom-0 translate-x-12 translate-y-12 opacity-10 pointer-events-none select-none">
          <Compass className="w-80 h-80 text-white stroke-[1]" />
        </div>
      </div>

      {isLoading && trips.length === 0 ? (
        <div className="space-y-6">
          <LoadingState count={4} type="metric" />
          <LoadingState count={3} type="card" />
        </div>
      ) : error && trips.length === 0 ? (
        <ErrorState
          title="Unable to load your trips"
          message={error}
          onRetry={onRetry}
        />
      ) : trips.length === 0 || !activeTrip ? (
        <EmptyState
          title="No trips yet"
          description="Create your first trip to configure your dates, currency, and planned budget."
          actionLabel="Create Your First Trip"
          onAction={onOpenCreateTrip}
        />
      ) : (
        <>
          {/* KPI Overview Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card padding="md" className="border border-[#BCDDFC]/70">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
                  Total Trips
                </span>
                <div className="w-8 h-8 rounded-lg bg-[#D9EEFF] text-[#11145A] flex items-center justify-center">
                  <Compass className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#11145A] mt-2 tabular-nums">
                {trips.length}
              </p>
              <p className="text-xs text-[#172B4D]/60 mt-1">
                {ongoingCount} ongoing, {planningCount} planning, {completedCount} completed
              </p>
            </Card>

            <Card padding="md" className="border border-[#BCDDFC]/70">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
                  Planned Budget
                </span>
                <div className="w-8 h-8 rounded-lg bg-[#D9EEFF] text-[#11145A] flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#11145A] mt-2 font-mono tabular-nums truncate">
                {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
              </p>
              <p className="text-xs text-[#172B4D]/60 mt-1 truncate">
                Active currency: {activeTrip.currency}
              </p>
            </Card>

            <Card padding="md" className="border border-[#BCDDFC]/70">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
                  Current Group
                </span>
                <div className="w-8 h-8 rounded-lg bg-[#F28C28]/15 text-[#F28C28] flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#11145A] mt-2 tabular-nums">
                {activeTrip.members.length}{' '}
                {activeTrip.members.length === 1 ? 'traveler' : 'travelers'}
              </p>
              <p className="text-xs text-[#172B4D]/60 mt-1">
                {partialAttendanceCount} partial-attendance{' '}
                {partialAttendanceCount === 1 ? 'member' : 'members'}
              </p>
            </Card>

            <Card padding="md" className="border border-[#BCDDFC]/70">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#172B4D]/60">
                  Trip Duration
                </span>
                <div className="w-8 h-8 rounded-lg bg-[#16A36A]/15 text-[#16A36A] flex items-center justify-center">
                  <Calendar className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#11145A] mt-2 tabular-nums">
                {getTripDayCount(activeTrip.startDate, activeTrip.endDate)}{' '}
                {getTripDayCount(activeTrip.startDate, activeTrip.endDate) === 1 ? 'day' : 'days'}
              </p>
              <p className="text-xs text-[#172B4D]/60 mt-1 font-mono tabular-nums truncate">
                {activeTrip.startDate} → {activeTrip.endDate}
              </p>
            </Card>
          </div>

          {/* 2-Column Split: Active Trip Spotlight & Workspace Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card className="border border-[#BCDDFC]/80">
                <CardHeader className="flex-row items-center justify-between">
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#F28C28]">
                      Selected Trip
                    </span>
                    <CardTitle className="text-xl flex items-center gap-2 mt-0.5">
                      <span>{activeTrip.emoji}</span>
                      <span className="truncate">{activeTrip.title}</span>
                    </CardTitle>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {activeTrip.currentUserMembershipStatus === 'invited' && (
                      <Badge variant="orange" size="md">
                        Pending Invite
                      </Badge>
                    )}
                    <Badge variant={getStatusBadgeVariant(activeTrip.status)} size="md">
                      {activeTrip.status}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5">
                  <p className="text-sm text-[#172B4D]/80 leading-relaxed">
                    {activeTrip.description || 'No description added for this trip yet.'}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 bg-[#E8F5FF]/60 rounded-xl border border-[#BCDDFC]/70">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
                        Destination & Dates
                      </span>
                      <p className="text-sm font-bold text-[#11145A] mt-1">
                        {activeTrip.destination}
                      </p>
                      <p className="text-xs text-[#172B4D]/70 mt-1 font-mono tabular-nums">
                        {activeTrip.startDate} to {activeTrip.endDate}
                      </p>
                    </div>

                    <div className="p-4 bg-white rounded-xl border border-[#BCDDFC]/70">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="text-[#172B4D]/70 font-medium">Travel Companions</span>
                        <button
                          type="button"
                          onClick={() => onNavigate('trip-overview')}
                          className="text-[#11145A] hover:text-[#F28C28] font-semibold text-xs"
                        >
                          View Roster
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {activeTrip.members.slice(0, 6).map((m) => (
                          <Avatar
                            key={m.id}
                            name={m.displayName}
                            avatarUrl={m.avatarUrl}
                            size="sm"
                            className="ring-2 ring-white shadow-2xs"
                          />
                        ))}
                        <span className="text-xs text-[#172B4D]/70 ml-1 font-medium">
                          {activeTrip.members.length}{' '}
                          {activeTrip.members.length === 1 ? 'traveler' : 'travelers'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onNavigate('trip-overview')}
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                      Open Trip Details
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigate('my-trips')}
                    >
                      Browse All Trips ({trips.length})
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Trips List Card */}
              <Card className="border border-[#BCDDFC]/80">
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle className="text-base">Your Trips</CardTitle>
                  <button
                    type="button"
                    onClick={() => onNavigate('my-trips')}
                    className="text-xs font-semibold text-[#11145A] hover:text-[#F28C28] flex items-center gap-1"
                  >
                    <span>View All ({trips.length})</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </CardHeader>
                <CardContent className="divide-y divide-[#E8F5FF] p-0">
                  {trips.map((trip) => (
                    <div
                      key={trip.id}
                      onClick={() => {
                        onSelectTrip(trip.id);
                        onNavigate('trip-overview');
                      }}
                      className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-[#F7FBFF] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="text-2xl shrink-0 p-2 bg-[#D9EEFF]/60 rounded-xl">
                          {trip.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-[#11145A] truncate">
                              {trip.title}
                            </h4>
                            <Badge variant={getStatusBadgeVariant(trip.status)} size="sm">
                              {trip.status}
                            </Badge>
                          </div>
                          <p className="text-xs text-[#172B4D]/60 mt-0.5 flex flex-wrap items-center gap-2">
                            <span>{trip.destination}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{trip.startDate}</span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold font-mono text-[#11145A] tabular-nums">
                          {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
                        </p>
                        <p className="text-[11px] text-[#172B4D]/60">
                          {trip.members.length}{' '}
                          {trip.members.length === 1 ? 'member' : 'members'}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Right Sidebar Column */}
            <div className="space-y-6">
              <Card className="border border-[#BCDDFC]/80">
                <CardHeader>
                  <CardTitle className="text-base">Active Trip Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex items-center justify-between py-2 border-b border-[#E8F5FF]">
                    <span className="text-[#172B4D]/70 font-medium">Your Role</span>
                    <Badge variant="navy" size="sm">
                      {activeTrip.currentUserRole ?? 'member'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-[#E8F5FF]">
                    <span className="text-[#172B4D]/70 font-medium">Membership</span>
                    <Badge
                      variant={
                        activeTrip.currentUserMembershipStatus === 'removed'
                          ? 'red'
                          : activeTrip.currentUserMembershipStatus === 'invited'
                          ? 'orange'
                          : 'green'
                      }
                      size="sm"
                    >
                      {activeTrip.currentUserMembershipStatus ?? 'active'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-[#E8F5FF]">
                    <span className="text-[#172B4D]/70 font-medium">Currency</span>
                    <span className="font-mono font-bold text-[#11145A]">
                      {activeTrip.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-[#172B4D]/70 font-medium">Budget Target</span>
                    <span className="font-mono font-bold text-[#11145A] tabular-nums">
                      {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-[#BCDDFC]/80 bg-gradient-to-br from-white to-[#F0F7FF]">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#F28C28]" />
                    <span>Upcoming Integrations</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-[#172B4D]/75 leading-relaxed">
                  <p>
                    Profiles and trips are now persisted in Supabase. Route stops, shared expenses,
                    live balances, and settlements will be connected in subsequent tasks.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => onNavigate('trip-overview')}
                  >
                    Inspect Trip & Members
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
