import React, { useState } from 'react';
import { AlertCircle, Calendar, CheckCircle2, Mail, MapPin, ShieldCheck, X } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import type { Trip } from '../../types/trip';

export interface PendingInvitationsBannerProps {
  trips: Trip[];
  acceptingTripId: string | null;
  onAcceptInvite: (tripId: string) => Promise<void>;
  onPreviewTrip?: (tripId: string) => void;
}

export const PendingInvitationsBanner: React.FC<PendingInvitationsBannerProps> = ({
  trips,
  acceptingTripId,
  onAcceptInvite,
  onPreviewTrip,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const invitedTrips = trips.filter((trip) => trip.currentUserMembershipStatus === 'invited');

  if (invitedTrips.length === 0 && !error && !successMessage) {
    return null;
  }

  const handleAccept = async (trip: Trip) => {
    setError(null);
    setSuccessMessage(null);
    try {
      await onAcceptInvite(trip.id);
      setSuccessMessage(`You joined "${trip.title}"! Full trip details and route stops are now unlocked.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept this trip invitation.');
    }
  };

  return (
    <div className="space-y-3">
      {successMessage && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-positive-bg border border-positive-border text-xs text-positive font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Dismiss invitation confirmation"
            className="p-1 rounded-lg hover:bg-positive/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss invitation error"
            className="p-1 rounded-lg hover:bg-negative/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {invitedTrips.length > 0 && (
        <div className="rounded-2xl bg-warning-bg/65 border border-warning-border p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-accent-soft border border-accent/25 text-accent flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-base text-ink">
                  Pending Trip {invitedTrips.length === 1 ? 'Invitation' : 'Invitations'} (
                  {invitedTrips.length})
                </h3>
                <p className="text-xs text-ink-secondary">
                  Accept an invitation to unlock route stops and collaborate with your travel group.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {invitedTrips.map((trip) => {
              const isAccepting = acceptingTripId === trip.id;
              return (
                <div
                  key={trip.id}
                  className="bg-surface rounded-xl border border-border-main p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="text-2xl p-2 bg-subtle border border-border-main rounded-xl shrink-0">
                      {trip.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-ink truncate">
                          {trip.title}
                        </span>
                        <Badge variant="orange" size="sm">
                          Invited as {trip.currentUserRole ?? 'member'}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary mt-1">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span>{trip.destination}</span>
                        </span>
                        <span className="flex items-center gap-1 font-mono tabular-nums text-ink">
                          <Calendar className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span>
                            {trip.startDate} → {trip.endDate}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onPreviewTrip && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={Boolean(acceptingTripId)}
                        onClick={() => onPreviewTrip(trip.id)}
                      >
                        Details
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="accent"
                      size="sm"
                      isLoading={isAccepting}
                      disabled={Boolean(acceptingTripId) && !isAccepting}
                      leftIcon={<ShieldCheck className="w-4 h-4" />}
                      onClick={() => void handleAccept(trip)}
                    >
                      Accept Invitation
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
