import React, { useState } from 'react';
import { Plus, Search, Calendar, MapPin, Users, ArrowRight, Wallet } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { PendingInvitationsBanner } from '../components/members/PendingInvitationsBanner';
import { formatMinorUnits } from '../lib/currency';
import { summarizeTripMembers } from '../lib/memberRules';
import type { Trip, NavigationPage } from '../types/trip';

export interface MyTripsViewProps {
  trips: Trip[];
  isLoading: boolean;
  error: string | null;
  acceptingTripId: string | null;
  onRetry: () => void;
  onSelectTrip: (tripId: string) => void;
  onNavigate: (page: NavigationPage) => void;
  onOpenCreateTrip: () => void;
  onAcceptInvite: (tripId: string) => Promise<void>;
}

export const MyTripsView: React.FC<MyTripsViewProps> = ({
  trips,
  isLoading,
  error,
  acceptingTripId,
  onRetry,
  onSelectTrip,
  onNavigate,
  onOpenCreateTrip,
  onAcceptInvite,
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
            Travel Workspace
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1238] mt-0.5">
            My Trips
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Browse, create, and organize itineraries with your travel circles.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="accent"
            size="md"
            onClick={onOpenCreateTrip}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create New Trip
          </Button>
        </div>
      </div>

      {/* Pending Invitations */}
      <PendingInvitationsBanner
        trips={trips}
        acceptingTripId={acceptingTripId}
        onAcceptInvite={onAcceptInvite}
        onPreviewTrip={(tripId) => {
          onSelectTrip(tripId);
          onNavigate('trip-overview');
        }}
      />

      {/* Filter and Search Toolbar */}
      <div className="bg-white p-2 sm:p-2.5 rounded-2xl border border-[#D4E7FA] shadow-[0_2px_10px_-3px_rgba(11,18,56,0.05)] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 bg-[#F0F7FF] rounded-xl border border-[#D4E7FA] overflow-x-auto">
          {(['all', 'ongoing', 'planning', 'completed'] as const).map((tab) => (
            <button
              type="button"
              key={tab}
              onClick={() => setFilter(tab)}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold capitalize transition-all whitespace-nowrap ${
                filter === tab
                  ? 'bg-[#0B1238] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#0B1238] hover:bg-white/70'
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
          {filteredTrips.map((trip) => {
            const summary = summarizeTripMembers(trip.members);
            const rosterForAvatars =
              summary.activeMembers.length > 0
                ? summary.activeMembers
                : summary.invitedMembers;
            const visibleAvatars = rosterForAvatars.slice(0, 4);
            const overflowCount = Math.max(0, rosterForAvatars.length - visibleAvatars.length);

            return (
              <Card
                key={trip.id}
                hoverEffect
                className="flex flex-col justify-between border border-[#D4E7FA] cursor-pointer overflow-hidden group"
                onClick={() => {
                  onSelectTrip(trip.id);
                  onNavigate('trip-overview');
                }}
              >
                <div>
                  {/* Card Header Strip */}
                  <div className="p-5 pb-4 border-b border-[#E8F2FC] flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-12 h-12 rounded-2xl bg-[#F0F7FF] border border-[#D4E7FA] text-2xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        {trip.emoji}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-[#0B1238] text-base leading-snug truncate">
                          {trip.title}
                        </h3>
                        <p className="text-xs text-[#64748B] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                          <span className="truncate">{trip.destination}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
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
                    </div>
                  </div>

                  {/* Card Body */}
                  <CardContent className="space-y-4">
                    <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed min-h-[2.25rem]">
                      {trip.description || 'No description provided yet.'}
                    </p>

                    {/* Planned Budget Fintech Strip */}
                    <div className="p-3 rounded-xl bg-[#F6FAFF] border border-[#D4E7FA] flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        <Wallet className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                        <span>Budget</span>
                      </span>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-sm font-bold text-[#0B1238] tabular-nums truncate">
                          {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
                        </span>
                        <Badge variant="sky" size="sm">
                          {trip.currency}
                        </Badge>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs text-[#475569]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                        <span className="font-mono text-[11px] text-[#334155] tabular-nums">
                          {trip.startDate} to {trip.endDate}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Users className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                          <span className="truncate font-medium text-[#334155]">
                            {summary.activeCount} active
                            {summary.invitedCount > 0 ? ` · ${summary.invitedCount} pending` : ''}
                          </span>
                        </span>

                        {visibleAvatars.length > 0 && (
                          <div className="flex items-center -space-x-1.5 shrink-0">
                            {visibleAvatars.map((member) => (
                              <Avatar
                                key={member.id}
                                name={member.displayName}
                                avatarUrl={member.avatarUrl}
                                size="xs"
                                className="ring-2 ring-white"
                              />
                            ))}
                            {overflowCount > 0 && (
                              <span className="w-6 h-6 rounded-full bg-[#E6F2FF] border border-[#D4E7FA] ring-2 ring-white text-[10px] font-bold text-[#0B1238] flex items-center justify-center">
                                +{overflowCount}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </div>

                {/* Card Action Footer */}
                <div className="px-5 py-3.5 bg-[#F6FAFF] border-t border-[#E8F2FC] flex items-center justify-between text-xs font-bold text-[#0B1238] group-hover:bg-[#E6F2FF]/70 transition-colors">
                  <span>Open Trip Overview</span>
                  <ArrowRight className="w-4 h-4 text-[#0284C7] group-hover:translate-x-0.5 group-hover:text-[#F28C28] transition-all" />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
