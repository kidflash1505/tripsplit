import React, { useState } from 'react';
import {
  Users,
  MapPin,
  Calendar,
  Wallet,
  Receipt,
  ArrowRight,
  ShieldCheck,
  Plane,
  AlertCircle,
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

export interface TripOverviewViewProps {
  trip: Trip | null;
  currentUserId: string;
  currentUserEmail: string;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (page: NavigationPage) => void;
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

export const TripOverviewView: React.FC<TripOverviewViewProps> = ({
  trip,
  currentUserId,
  currentUserEmail,
  isLoading,
  error,
  onRetry,
  onNavigate,
  onOpenCreateTrip,
}) => {
  const [selectedMemberTab, setSelectedMemberTab] = useState<'all' | 'full' | 'partial'>('all');

  if (isLoading && !trip) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <LoadingState count={4} type="metric" />
        <LoadingState count={3} type="table" />
      </div>
    );
  }

  if (error && !trip) {
    return (
      <ErrorState
        title="Unable to load trip details"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!trip) {
    return (
      <EmptyState
        title="No trip selected"
        description="Create your first trip to view destinations, trip budgets, and travel circle members."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  const filteredMembers = trip.members.filter((m) => {
    if (selectedMemberTab === 'full') return !m.isMidTripJoiner && !m.isEarlyLeaver;
    if (selectedMemberTab === 'partial') return m.isMidTripJoiner || m.isEarlyLeaver;
    return true;
  });

  const tripDays = getTripDayCount(trip.startDate, trip.endDate);

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Trip Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#BCDDFC] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-[#E8F5FF] text-3xl flex items-center justify-center shrink-0 border border-[#BCDDFC]">
            {trip.emoji}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge variant="navy" size="sm">
                {trip.currency} Trip
              </Badge>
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
              {trip.currentUserMembershipStatus === 'invited' && (
                <Badge variant="orange" size="sm">
                  Pending Invite
                </Badge>
              )}
              <span className="text-xs text-[#172B4D]/60 flex items-center gap-1 font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-[#11145A]" />
                <span>
                  {trip.startDate} — {trip.endDate}
                </span>
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#11145A] tracking-tight break-words">
              {trip.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#172B4D]/70 mt-1 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#F28C28] shrink-0" />
              <span>{trip.destination}</span>
            </p>
            {trip.description && (
              <p className="text-xs sm:text-sm text-[#172B4D]/75 mt-2 leading-relaxed max-w-2xl">
                {trip.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 4 Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Planned Budget
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 font-mono tabular-nums truncate">
            {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
          </p>
          <span className="text-xs text-[#172B4D]/60">Stored in {trip.currency} minor units</span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Trip Duration
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 tabular-nums">
            {tripDays} {tripDays === 1 ? 'Day' : 'Days'}
          </p>
          <span className="text-xs text-[#172B4D]/60 font-mono tabular-nums">
            {trip.startDate}
          </span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Your Role
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 capitalize">
            {trip.currentUserRole ?? 'Member'}
          </p>
          <span className="text-xs text-[#172B4D]/60 capitalize">
            Status: {trip.currentUserMembershipStatus ?? 'active'}
          </span>
        </Card>

        <Card padding="md" className="border border-[#BCDDFC]/70">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#172B4D]/60">
            Travel Circle
          </span>
          <p className="text-xl sm:text-2xl font-extrabold text-[#11145A] mt-1 tabular-nums">
            {trip.members.length} {trip.members.length === 1 ? 'Member' : 'Members'}
          </p>
          <span className="text-xs text-[#172B4D]/60">Loaded from trip_members</span>
        </Card>
      </div>

      {/* Main Grid: Group Members & Upcoming Module Links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#11145A]" />
                  <span>Group Membership & Attendance</span>
                </CardTitle>
                <p className="text-xs text-[#172B4D]/70 mt-0.5">
                  Showing member display names, avatars, roles, and participation dates from Supabase.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#D9EEFF]/70 rounded-xl border border-[#BCDDFC]/60">
                {(['all', 'full', 'partial'] as const).map((tab) => (
                  <button
                    type="button"
                    key={tab}
                    onClick={() => setSelectedMemberTab(tab)}
                    className={`py-1 px-2.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                      selectedMemberTab === tab
                        ? 'bg-white text-[#11145A] shadow-xs'
                        : 'text-[#172B4D]/70 hover:text-[#11145A]'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab === 'full' ? 'Full Trip' : 'Mid / Early'}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="divide-y divide-[#E8F5FF] p-0">
              {filteredMembers.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#172B4D]/70">
                  No members match the selected attendance filter.
                </div>
              ) : (
                filteredMembers.map((member) => {
                  const isCurrentUser = member.userId === currentUserId;
                  const subtitle = isCurrentUser
                    ? currentUserEmail || 'Your verified account'
                    : member.membershipStatus === 'invited' && member.invitedEmail
                    ? `Invited: ${member.invitedEmail}`
                    : member.membershipStatus === 'removed'
                    ? 'Removed from trip'
                    : 'Active trip companion';

                  return (
                    <div
                      key={member.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7FBFF] transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Avatar
                          name={member.displayName}
                          avatarUrl={member.avatarUrl}
                          size="lg"
                          className="ring-2 ring-[#BCDDFC]/70"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#11145A] truncate">
                              {member.displayName}
                              {isCurrentUser ? ' (You)' : ''}
                            </span>
                            {member.role === 'owner' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-[#11145A] px-1.5 py-0.5 rounded">
                                <ShieldCheck className="w-3 h-3 text-[#F28C28]" />
                                Owner
                              </span>
                            )}
                            {member.role === 'admin' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#11145A] bg-[#D9EEFF] px-1.5 py-0.5 rounded">
                                <ShieldCheck className="w-3 h-3 text-[#11145A]" />
                                Admin
                              </span>
                            )}
                            {member.membershipStatus !== 'active' && (
                              <Badge
                                variant={member.membershipStatus === 'invited' ? 'orange' : 'red'}
                                size="sm"
                              >
                                {member.membershipStatus}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-[#172B4D]/60 mt-0.5 truncate">{subtitle}</p>

                          <div className="flex flex-wrap items-center gap-2 mt-1.5">
                            {member.isMidTripJoiner && (
                              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                                <Plane className="w-3 h-3 text-amber-700" />
                                <span>
                                  Mid-Trip Joiner
                                  {member.joinDate ? ` (from ${member.joinDate})` : ''}
                                </span>
                              </div>
                            )}
                            {member.isEarlyLeaver && (
                              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-900 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                                <AlertCircle className="w-3 h-3 text-rose-700" />
                                <span>
                                  Early Departure
                                  {member.leaveDate ? ` (until ${member.leaveDate})` : ''}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-[#E8F5FF] shrink-0 text-xs">
                        <span className="text-[11px] text-[#172B4D]/60">Attendance Window</span>
                        <span className="font-mono font-semibold text-[#11145A] mt-0.5 tabular-nums">
                          {member.joinDate ?? trip.startDate} → {member.leaveDate ?? trip.endDate}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Integration Status & Quick Links */}
        <div className="space-y-6">
          <Card className="border border-[#BCDDFC]/80">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#F28C28]" />
                <span>Next Integration Phases</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-[#172B4D]/75 leading-relaxed">
              <p>
                Member invitations, multi-stop routes, expense splits, live balances, and
                settlements will be wired to Supabase in upcoming tasks.
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => onNavigate('my-trips')}
              >
                Back to My Trips
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-[#BCDDFC]/80 bg-white">
            <CardHeader>
              <CardTitle className="text-base">Workspace Sections</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate('route-planner')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F7FF] hover:bg-[#E0F0FE] text-xs font-semibold text-[#11145A] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Plane className="w-4 h-4 text-[#11145A]" />
                  <span>Route Planner</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F7FF] hover:bg-[#E0F0FE] text-xs font-semibold text-[#11145A] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#F28C28]" />
                  <span>Shared Expenses</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('live-balances')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F0F7FF] hover:bg-[#E0F0FE] text-xs font-semibold text-[#11145A] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#16A36A]" />
                  <span>Live Balances & Settlements</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
