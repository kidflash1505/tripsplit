import React from 'react';
import {
  Compass,
  Plus,
  ArrowRight,
  Calendar,
  Wallet,
  Users,
  Clock,
  Map,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { PendingInvitationsBanner } from '../components/members/PendingInvitationsBanner';
import { formatMinorUnits } from '../lib/currency';
import { summarizeTripMembers } from '../lib/memberRules';
import type { Trip, NavigationPage } from '../types/trip';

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

function getStatusBadgeVariant(status: Trip['status']): 'green' | 'orange' | 'neutral' {
  if (status === 'ongoing') return 'green';
  if (status === 'planning') return 'orange';
  return 'neutral';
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
  onAcceptInvite,
}) => {
  const firstName = profileName.trim().split(/\s+/)[0] || 'Traveler';

  const ongoingCount = trips.filter((t) => t.status === 'ongoing').length;
  const planningCount = trips.filter((t) => t.status === 'planning').length;
  const completedCount = trips.filter((t) => t.status === 'completed').length;
  const activeTripMemberSummary = activeTrip
    ? summarizeTripMembers(activeTrip.members)
    : null;
  const companionAvatars = activeTripMemberSummary
    ? (activeTripMemberSummary.activeMembers.length > 0
        ? activeTripMemberSummary.activeMembers
        : activeTripMemberSummary.invitedMembers
      ).slice(0, 6)
    : [];

  const activeTripDays = activeTrip
    ? getTripDayCount(activeTrip.startDate, activeTrip.endDate)
    : 0;

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Hero Travel-Fintech Spotlight Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1238] via-[#101C4D] to-[#0E3166] text-white p-6 sm:p-8 shadow-[0_18px_40px_-16px_rgba(11,18,56,0.45)]">
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7DD3FC]">
              TripSplit Workspace
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-1.5">
              Welcome back, {firstName}
            </h2>
            <p className="mt-2 text-sm text-[#D4E7FA]/90 leading-relaxed">
              Coordinate multi-stop itineraries, trip budgets, and group membership directly from
              your live workspace.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                variant="accent"
                size="md"
                onClick={onOpenCreateTrip}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Create Trip
              </Button>
              {activeTrip && (
                <>
                  <Button
                    type="button"
                    variant="hero"
                    size="md"
                    onClick={() => onNavigate('trip-overview')}
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Open Active Trip
                  </Button>
                  <Button
                    type="button"
                    variant="hero"
                    size="md"
                    onClick={() => onNavigate('route-planner')}
                    leftIcon={<Map className="w-4 h-4 text-[#7DD3FC]" />}
                  >
                    Route ({activeTripStopsCount})
                  </Button>
                </>
              )}
            </div>
          </div>

          {activeTrip && activeTripMemberSummary && (
            <div className="xl:w-[360px] shrink-0 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl p-2 rounded-xl bg-white/15 border border-white/15 shrink-0">
                    {activeTrip.emoji}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#7DD3FC] block">
                      Active Spotlight
                    </span>
                    <h3 className="text-base font-extrabold text-white truncate">
                      {activeTrip.title}
                    </h3>
                  </div>
                </div>
                <Badge variant={getStatusBadgeVariant(activeTrip.status)} size="sm">
                  {activeTrip.status}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#E0F2FE]/85">
                <span className="inline-flex items-center gap-1 min-w-0 truncate">
                  <MapPin className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
                  <span className="truncate">{activeTrip.destination}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px]">
                  <Calendar className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                  <span>
                    {activeTrip.startDate} → {activeTrip.endDate}
                  </span>
                </span>
              </div>

              <div className="pt-2.5 border-t border-white/15 flex items-end justify-between gap-3">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#D4E7FA]/75 block">
                    Planned Budget ({activeTrip.currency})
                  </span>
                  <span className="text-xl font-extrabold font-mono tabular-nums text-white">
                    {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
                  </span>
                </div>
                <span className="text-xs font-medium text-[#E0F2FE]">
                  {activeTripMemberSummary.activeCount} active
                  {activeTripMemberSummary.invitedCount > 0
                    ? ` · ${activeTripMemberSummary.invitedCount} pending`
                    : ''}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Subtle decorative compass watermark */}
        <div className="absolute -right-8 -bottom-10 opacity-[0.07] pointer-events-none select-none">
          <Compass className="w-72 h-72 text-white stroke-[1]" />
        </div>
      </div>

      <PendingInvitationsBanner
        trips={trips}
        acceptingTripId={acceptingTripId}
        onAcceptInvite={onAcceptInvite}
        onPreviewTrip={(tripId) => {
          onSelectTrip(tripId);
          onNavigate('trip-overview');
        }}
      />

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
      ) : trips.length === 0 || !activeTrip || !activeTripMemberSummary ? (
        <EmptyState
          title="No trips yet"
          description="Create your first trip to configure your dates, currency, and planned budget."
          actionLabel="Create Your First Trip"
          onAction={onOpenCreateTrip}
        />
      ) : (
        <>
          {/* 4 Fintech KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card padding="md" className="border-[#D4E7FA]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Planned Budget
                </span>
                <div className="w-8 h-8 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] text-[#0D9488] flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-2 font-mono tabular-nums truncate">
                {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
              </p>
              <p className="text-xs text-[#64748B] mt-1 truncate">
                Trip currency: <strong className="text-[#0B1238]">{activeTrip.currency}</strong>
              </p>
            </Card>

            <Card padding="md" className="border-[#D4E7FA]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Current Group
                </span>
                <div className="w-8 h-8 rounded-xl bg-[#FFF4E8] border border-[#F28C28]/30 text-[#F28C28] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-2 tabular-nums">
                {activeTripMemberSummary.activeCount}{' '}
                {activeTripMemberSummary.activeCount === 1 ? 'traveler' : 'travelers'}
              </p>
              <p className="text-xs text-[#64748B] mt-1 truncate">
                {activeTripMemberSummary.invitedCount > 0
                  ? `${activeTripMemberSummary.invitedCount} pending · ${activeTripMemberSummary.activePartialCount} partial`
                  : `${activeTripMemberSummary.activePartialCount} partial-attendance ${
                      activeTripMemberSummary.activePartialCount === 1 ? 'member' : 'members'
                    }`}
              </p>
            </Card>

            <Card padding="md" className="border-[#D4E7FA]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Route Stops
                </span>
                <div className="w-8 h-8 rounded-xl bg-[#E0F2FE] border border-[#0284C7]/25 text-[#0284C7] flex items-center justify-center shrink-0">
                  <Map className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-2 tabular-nums">
                {activeTripStopsCount} {activeTripStopsCount === 1 ? 'stop' : 'stops'}
              </p>
              <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums truncate">
                {activeTripDays} {activeTripDays === 1 ? 'day' : 'days'} planned
              </p>
            </Card>

            <Card padding="md" className="border-[#D4E7FA]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Total Trips
                </span>
                <div className="w-8 h-8 rounded-xl bg-[#E6F2FF] border border-[#D4E7FA] text-[#0B1238] flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1238] mt-2 tabular-nums">
                {trips.length}
              </p>
              <p className="text-xs text-[#64748B] mt-1 truncate">
                {ongoingCount} ongoing · {planningCount} planning · {completedCount} done
              </p>
            </Card>
          </div>

          {/* 2-Column Split: Active Trip Spotlight Details & Workspace Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card className="border-[#D4E7FA]">
                <CardHeader wrap gap="md">
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
                      Selected Trip Overview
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
                  <p className="text-sm text-[#334155] leading-relaxed">
                    {activeTrip.description || 'No description added for this trip yet.'}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 bg-[#F0F7FF] rounded-2xl border border-[#D4E7FA]">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Destination & Dates
                      </span>
                      <p className="text-sm font-bold text-[#0B1238] mt-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                        <span className="truncate">{activeTrip.destination}</span>
                      </p>
                      <p className="text-xs text-[#334155] mt-1.5 font-mono tabular-nums">
                        {activeTrip.startDate} → {activeTrip.endDate}
                      </p>
                    </div>

                    <div className="p-4 bg-[#F6FAFF] rounded-2xl border border-[#D4E7FA]">
                      <div className="flex items-center justify-between text-xs mb-2.5">
                        <span className="text-[#64748B] font-bold uppercase tracking-wider text-[11px]">
                          Travel Companions
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('trip-overview')}
                          className="text-[#0284C7] hover:text-[#F28C28] font-semibold text-xs transition-colors"
                        >
                          View Roster
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {companionAvatars.map((m) => (
                          <Avatar
                            key={m.id}
                            name={m.displayName}
                            avatarUrl={m.avatarUrl}
                            size="sm"
                            className="ring-2 ring-white shadow-2xs"
                          />
                        ))}
                        <span className="text-xs text-[#334155] ml-1 font-semibold">
                          {activeTripMemberSummary.activeCount > 0
                            ? `${activeTripMemberSummary.activeCount} active`
                            : '0 active'}
                          {activeTripMemberSummary.invitedCount > 0
                            ? ` · ${activeTripMemberSummary.invitedCount} pending`
                            : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onNavigate('trip-overview')}
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                      Open Trip Details
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Map className="w-4 h-4" />}
                      onClick={() => onNavigate('route-planner')}
                    >
                      Route Planner ({activeTripStopsCount})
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
              <Card className="border-[#D4E7FA]">
                <CardHeader>
                  <CardTitle className="text-base">Your Trips</CardTitle>
                  <button
                    type="button"
                    onClick={() => onNavigate('my-trips')}
                    className="text-xs font-semibold text-[#0284C7] hover:text-[#F28C28] flex items-center gap-1 transition-colors"
                  >
                    <span>View All ({trips.length})</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </CardHeader>
                <CardContent noPadding className="divide-y divide-[#E8F2FC]">
                  {trips.map((trip) => {
                    const summary = summarizeTripMembers(trip.members);
                    const isSelected = trip.id === activeTrip.id;
                    return (
                      <div
                        key={trip.id}
                        onClick={() => {
                          onSelectTrip(trip.id);
                          onNavigate('trip-overview');
                        }}
                        className={`p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#F0F7FF]/75 hover:bg-[#E6F2FF]/70' : 'hover:bg-[#F6FAFF]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="text-2xl shrink-0 p-2.5 bg-[#F0F7FF] border border-[#D4E7FA] rounded-xl">
                            {trip.emoji}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-bold text-[#0B1238] truncate">
                                {trip.title}
                              </h4>
                              <Badge variant={getStatusBadgeVariant(trip.status)} size="sm">
                                {trip.status}
                              </Badge>
                              {trip.currentUserMembershipStatus === 'invited' && (
                                <Badge variant="orange" size="sm">
                                  Pending
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-[#475569] mt-0.5 flex flex-wrap items-center gap-2">
                              <span className="truncate">{trip.destination}</span>
                              <span className="text-[#94A3B8]">·</span>
                              <span className="font-mono tabular-nums">{trip.startDate}</span>
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold font-mono text-[#0B1238] tabular-nums">
                            {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
                          </p>
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            {summary.activeCount} active
                            {summary.invitedCount > 0 ? ` · ${summary.invitedCount} pending` : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>

            {/* Right Sidebar Column */}
            <div className="space-y-6">
              <Card className="border-[#D4E7FA]">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
                    <span>Active Trip Summary</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex items-center justify-between py-2 border-b border-[#E8F2FC]">
                    <span className="text-[#475569] font-medium">Your Role</span>
                    <Badge variant="navy" size="sm">
                      {activeTrip.currentUserRole ?? 'member'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-[#E8F2FC]">
                    <span className="text-[#475569] font-medium">Membership</span>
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
                  <div className="flex items-center justify-between py-2 border-b border-[#E8F2FC]">
                    <span className="text-[#475569] font-medium">Currency</span>
                    <Badge variant="azure" size="sm">
                      {activeTrip.currency}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-[#475569] font-medium">Budget Target</span>
                    <span className="font-mono font-bold text-[#0B1238] tabular-nums">
                      {formatMinorUnits(activeTrip.totalBudgetMinor, activeTrip.currency)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#D4E7FA] bg-gradient-to-br from-white to-[#F0F7FF]">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#F28C28]" />
                    <span>Module Status</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-[#475569] leading-relaxed">
                  <p>
                    Profiles, trips, invitations, attendance windows, multi-stop routes, and shared
                    expenses run live against Supabase. Live balances and settlements will connect
                    in the next phase.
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
