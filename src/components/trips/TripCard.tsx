import React from 'react';
import { ArrowRight, Calendar, MapPin, Users, Wallet } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { DestinationImage } from '../ui/DestinationImage';
import { formatMinorUnits } from '../../lib/currency';
import { summarizeTripMembers } from '../../lib/memberRules';
import { isUpcomingTrip } from '../../lib/tripDiscovery';
import type { Trip } from '../../types/trip';

export interface TripCardProps {
  trip: Trip;
  todayIso?: string;
  isSelected?: boolean;
  onOpenTrip: (tripId: string) => void;
}

function getStatusBadgeVariant(status: Trip['status']): 'green' | 'orange' | 'neutral' {
  if (status === 'ongoing') return 'green';
  if (status === 'planning') return 'orange';
  return 'neutral';
}

function getTripDurationDays(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return 1;
  }
  return Math.round((endMs - startMs) / 86400000) + 1;
}

export const TripCard: React.FC<TripCardProps> = ({
  trip,
  todayIso,
  isSelected = false,
  onOpenTrip,
}) => {
  const summary = summarizeTripMembers(trip.members);
  const rosterForAvatars =
    summary.activeMembers.length > 0 ? summary.activeMembers : summary.invitedMembers;
  const visibleAvatars = rosterForAvatars.slice(0, 4);
  const overflowCount = Math.max(0, rosterForAvatars.length - visibleAvatars.length);
  const durationDays = getTripDurationDays(trip.startDate, trip.endDate);
  const upcoming = isUpcomingTrip(trip, todayIso);

  return (
    <article
      className={`group bg-surface rounded-2xl border transition-all duration-200 overflow-hidden flex flex-col justify-between shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] hover:-translate-y-0.5 ${
        isSelected
          ? 'border-brand ring-2 ring-brand/25'
          : 'border-border-main hover:border-border-strong'
      }`}
    >
      <div>
        {/* Editorial Destination Cover Photograph */}
        <button
          type="button"
          onClick={() => onOpenTrip(trip.id)}
          className="relative block w-full aspect-[16/10] overflow-hidden bg-subtle text-left focus:outline-none"
          aria-label={`Open ${trip.title} in ${trip.destination}`}
        >
          <DestinationImage
            coverImageUrl={trip.coverImageUrl}
            destination={trip.destination}
            title={trip.title}
            fallbackEmoji={trip.emoji}
            className="transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent pointer-events-none" />

          {/* Top-left Status Pills */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
            <Badge variant={getStatusBadgeVariant(trip.status)} size="sm">
              {trip.status}
            </Badge>
            {upcoming && trip.status === 'planning' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide bg-black/55 text-white backdrop-blur-xs border border-white/20">
                Upcoming
              </span>
            )}
            {trip.currentUserMembershipStatus === 'invited' && (
              <Badge variant="accent" size="sm">
                Pending Invite
              </Badge>
            )}
          </div>

          {/* Top-right Currency Pill */}
          <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-black/55 text-white backdrop-blur-xs border border-white/20">
            {trip.currency}
          </span>

          {/* Bottom Photographic Caption */}
          <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-md border border-white/25 flex items-center justify-center text-base shrink-0"
                aria-hidden="true"
              >
                {trip.emoji}
              </span>
              <span className="text-xs font-medium text-white/95 truncate flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="truncate">
                  {trip.origin.trim()
                    ? `${trip.origin.trim()} → ${trip.destination}`
                    : trip.destination}
                </span>
              </span>
            </div>
            <span className="text-[11px] font-mono font-semibold text-white/90 bg-black/40 px-2 py-0.5 rounded-md shrink-0">
              {durationDays} {durationDays === 1 ? 'day' : 'days'}
            </span>
          </div>
        </button>

        {/* Body Content */}
        <div className="p-5 space-y-3.5">
          <div>
            <h3 className="font-display text-xl text-ink leading-snug line-clamp-1">
              {trip.title}
            </h3>
            <p className="text-xs text-ink-secondary line-clamp-2 mt-1 min-h-[2.25rem] leading-relaxed">
              {trip.description || 'Collaborative multi-stop itinerary and shared trip expenses.'}
            </p>
          </div>

          {/* Dates & Travelers Row */}
          <div className="space-y-2 text-xs text-ink-secondary pt-1">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-brand shrink-0" />
              <span className="font-mono text-[11px] text-ink tabular-nums">
                {trip.startDate} → {trip.endDate}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 min-w-0">
                <Users className="w-3.5 h-3.5 text-brand shrink-0" />
                <span className="truncate font-medium text-ink">
                  {summary.activeCount} {summary.activeCount === 1 ? 'traveler' : 'travelers'}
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
                      className="ring-2 ring-surface"
                    />
                  ))}
                  {overflowCount > 0 && (
                    <span className="w-6 h-6 rounded-full bg-subtle border border-border-main ring-2 ring-surface text-[10px] font-bold text-ink flex items-center justify-center">
                      +{overflowCount}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Planned Budget Row */}
          <div className="p-3 rounded-xl bg-subtle/65 border border-border-soft flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              <Wallet className="w-3.5 h-3.5 text-positive shrink-0" />
              <span>Planned Budget</span>
            </span>
            <span className="font-mono text-sm font-bold text-ink tabular-nums truncate">
              {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Clear Action Footer */}
      <button
        type="button"
        onClick={() => onOpenTrip(trip.id)}
        className="w-full px-5 py-3.5 bg-subtle/50 border-t border-border-soft flex items-center justify-between text-xs font-bold text-ink hover:bg-hover-tint/60 transition-colors"
      >
        <span>Open Trip</span>
        <ArrowRight className="w-4 h-4 text-brand group-hover:translate-x-0.5 group-hover:text-accent transition-all" />
      </button>
    </article>
  );
};
