import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Compass,
  Loader2,
  LogIn,
  MapPin,
  Plane,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { DestinationImage } from '../components/ui/DestinationImage';
import { Input } from '../components/ui/Input';
import { formatInviteCode, savePendingJoinCode } from '../lib/joinRoute';
import {
  previewTripInviteCode,
  redeemTripInviteCode,
} from '../services/inviteCodesService';
import type { TripInvitePreview } from '../types/trip';

export interface JoinTripViewProps {
  inviteCode: string;
  isAuthenticated: boolean;
  userEmail?: string;
  onRequestAuth: (mode: 'signin' | 'signup', preview: TripInvitePreview | null) => void;
  onJoinedTrip: (tripId: string) => Promise<void>;
  onDismissJoinRoute: () => void;
}

export const JoinTripView: React.FC<JoinTripViewProps> = ({
  inviteCode,
  isAuthenticated,
  userEmail,
  onRequestAuth,
  onJoinedTrip,
  onDismissJoinRoute,
}) => {
  const formattedCode = formatInviteCode(inviteCode);
  const [preview, setPreview] = useState<TripInvitePreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [customAttendance, setCustomAttendance] = useState(false);
  const [joinDate, setJoinDate] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingPreview(true);
    setPreviewError(null);
    setJoinError(null);

    void previewTripInviteCode(inviteCode)
      .then((result) => {
        if (cancelled) return;
        setPreview(result);
        if (result.trip) {
          setJoinDate(result.trip.startDate);
          setLeaveDate(result.trip.endDate);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPreviewError(
          err instanceof Error ? err.message : 'Unable to verify this trip invite link.',
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingPreview(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [inviteCode]);

  const handleJoinNow = async () => {
    setJoinError(null);
    setIsJoining(true);
    try {
      const result = await redeemTripInviteCode(
        inviteCode,
        customAttendance
          ? {
              joinDate: joinDate.trim() || null,
              leaveDate: leaveDate.trim() || null,
            }
          : undefined,
      );
      await onJoinedTrip(result.tripId);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join this trip.');
    } finally {
      setIsJoining(false);
    }
  };

  const handleAuthRedirect = (mode: 'signin' | 'signup') => {
    savePendingJoinCode(formattedCode);
    onRequestAuth(mode, preview);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-2xl space-y-5">
        {/* Top Brand Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand text-brand-fg flex items-center justify-center shadow-xs">
              <Plane className="w-4 h-4 -rotate-45" />
            </div>
            <span className="font-display text-2xl text-ink">
              Trip<span className="text-accent">Split</span>
            </span>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onDismissJoinRoute}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            {isAuthenticated ? 'Back to Workspace' : 'Go to Sign In'}
          </Button>
        </div>

        <Card>
          {isLoadingPreview ? (
            <CardContent className="p-10 text-center space-y-3">
              <Loader2 className="w-7 h-7 text-brand animate-spin mx-auto" />
              <p className="font-display text-xl text-ink">Verifying invite link...</p>
              <p className="text-xs font-mono text-ink-muted">Code: {formattedCode}</p>
            </CardContent>
          ) : previewError ? (
            <CardContent className="p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-negative-bg border border-negative-border text-negative flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h1 className="font-display text-2xl text-ink">Could not load trip invitation</h1>
              <p className="text-sm text-ink-secondary">{previewError}</p>
              <div className="flex justify-center gap-3 pt-2">
                <Button variant="outline" size="sm" onClick={onDismissJoinRoute}>
                  Continue to TripSplit
                </Button>
              </div>
            </CardContent>
          ) : !preview || preview.status !== 'valid' || !preview.trip ? (
            <CardContent className="p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-warning-bg border border-warning-border text-warning flex items-center justify-center mx-auto">
                <Compass className="w-6 h-6" />
              </div>
              <div>
                <Badge variant="orange" size="sm">
                  Invite {preview?.status ?? 'invalid'}
                </Badge>
                <h1 className="font-display text-2xl text-ink mt-2">
                  Invite Link Unavailable
                </h1>
                <p className="text-sm text-ink-secondary mt-1.5 max-w-md mx-auto">
                  {preview?.message ??
                    'This invite code is no longer active. Ask your trip organizer for a new code.'}
                </p>
              </div>
              <p className="text-xs font-mono text-ink-muted">Checked code: {formattedCode}</p>
              <div className="pt-2">
                <Button variant="primary" size="md" onClick={onDismissJoinRoute}>
                  {isAuthenticated ? 'Return to Dashboard' : 'Sign In to TripSplit'}
                </Button>
              </div>
            </CardContent>
          ) : (
            <div>
              {/* Cover Image Preview */}
              <div className="relative aspect-[16/9] bg-subtle overflow-hidden">
                <DestinationImage
                  coverImageUrl={preview.trip.coverImageUrl}
                  destination={preview.trip.destination}
                  title={preview.trip.title}
                  fallbackEmoji={preview.trip.emoji}
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <div className="absolute top-4 left-4 flex items-center gap-2">
                  <Badge variant="green" size="md">
                    Trip Invitation
                  </Badge>
                  <span className="px-2.5 py-1 rounded-lg bg-black/50 text-white font-mono text-xs backdrop-blur-xs border border-white/20">
                    {formattedCode}
                  </span>
                </div>
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl">{preview.trip.emoji}</span>
                    <h1 className="font-display text-2xl sm:text-3xl leading-tight">
                      {preview.trip.title}
                    </h1>
                  </div>
                  <p className="text-sm text-white/90 flex items-center gap-1.5 mt-1.5">
                    <MapPin className="w-4 h-4 text-white shrink-0" />
                    <span>{preview.trip.destination}</span>
                  </p>
                </div>
              </div>

              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-subtle/60 border border-border-main flex items-center gap-3">
                    <Calendar className="w-4 h-4 text-brand shrink-0" />
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                        Travel Dates
                      </span>
                      <span className="font-mono text-xs font-bold text-ink tabular-nums">
                        {preview.trip.startDate} → {preview.trip.endDate}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-subtle/60 border border-border-main flex items-center gap-3">
                    <Users className="w-4 h-4 text-brand shrink-0" />
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                        Travel Group
                      </span>
                      <span className="text-xs font-bold text-ink">
                        {preview.trip.activeMemberCount} active{' '}
                        {preview.trip.activeMemberCount === 1 ? 'traveler' : 'travelers'}
                      </span>
                    </div>
                  </div>
                </div>

                {joinError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{joinError}</span>
                  </div>
                )}

                {isAuthenticated ? (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-subtle/40 border border-border-main space-y-3">
                      <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                        <input
                          type="checkbox"
                          checked={customAttendance}
                          onChange={(e) => setCustomAttendance(e.target.checked)}
                          disabled={isJoining}
                          className="rounded accent-[var(--brand-primary)]"
                        />
                        <span>Adjust my arrival / departure dates (mid-trip join or early leave)</span>
                      </label>

                      {customAttendance && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Input
                            label="My Join Date"
                            type="date"
                            min={preview.trip.startDate}
                            max={preview.trip.endDate}
                            value={joinDate}
                            onChange={(e) => setJoinDate(e.target.value)}
                            disabled={isJoining}
                          />
                          <Input
                            label="My Leave Date"
                            type="date"
                            min={preview.trip.startDate}
                            max={preview.trip.endDate}
                            value={leaveDate}
                            onChange={(e) => setLeaveDate(e.target.value)}
                            disabled={isJoining}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-ink-muted">
                        Signed in{userEmail ? ` as ${userEmail}` : ''}. Joining assigns the{' '}
                        <strong className="text-ink">Member</strong> role.
                      </p>
                      <Button
                        type="button"
                        variant="accent"
                        size="lg"
                        isLoading={isJoining}
                        onClick={() => void handleJoinNow()}
                        leftIcon={<ShieldCheck className="w-4 h-4" />}
                      >
                        Join Trip
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 sm:p-5 rounded-2xl bg-subtle/60 border border-border-main space-y-4">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg text-ink">
                        Sign in to join {preview.trip.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-ink-secondary">
                        Sign in or create a TripSplit account to accept this invite link. You will
                        return right back here as soon as you sign in.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        className="flex-1"
                        onClick={() => handleAuthRedirect('signin')}
                        leftIcon={<LogIn className="w-4 h-4" />}
                      >
                        Sign In to Join
                      </Button>
                      <Button
                        type="button"
                        variant="accent"
                        size="md"
                        className="flex-1"
                        onClick={() => handleAuthRedirect('signup')}
                        leftIcon={<UserPlus className="w-4 h-4" />}
                      >
                        Create Account
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
