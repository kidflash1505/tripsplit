import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  KeyRound,
  MapPin,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DestinationImage } from '../ui/DestinationImage';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { extractCodeFromTextOrUrl, formatInviteCode } from '../../lib/joinRoute';
import {
  previewTripInviteCode,
  redeemTripInviteCode,
} from '../../services/inviteCodesService';
import type { TripInvitePreview } from '../../types/trip';

export interface JoinTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string | null;
  onJoinedTrip: (tripId: string) => Promise<void>;
}

export const JoinTripModal: React.FC<JoinTripModalProps> = ({
  isOpen,
  onClose,
  initialCode = null,
  onJoinedTrip,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [preview, setPreview] = useState<TripInvitePreview | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [customAttendance, setCustomAttendance] = useState(false);
  const [joinDate, setJoinDate] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const lookupCode = async (rawCode: string) => {
    const extracted = extractCodeFromTextOrUrl(rawCode);
    if (!extracted) {
      setError('Enter a trip invite code or paste a /join/... invite link.');
      setPreview(null);
      return;
    }

    setError(null);
    setIsChecking(true);
    try {
      const result = await previewTripInviteCode(extracted);
      if (!isMountedRef.current) return;
      setPreview(result);
      if (result.trip) {
        setJoinDate(result.trip.startDate);
        setLeaveDate(result.trip.endDate);
      }
      if (result.status !== 'valid') {
        setError(result.message);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setPreview(null);
        setError(err instanceof Error ? err.message : 'Unable to check this invite code.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsChecking(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const seeded = initialCode ? formatInviteCode(initialCode) : '';
      setCodeInput(seeded);
      setPreview(null);
      setError(null);
      setCustomAttendance(false);
      setJoinDate('');
      setLeaveDate('');
      if (seeded) {
        void lookupCode(seeded);
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialCode]);

  const handleClose = () => {
    if (isChecking || isJoining) return;
    onClose();
  };

  const handleRedeem = async () => {
    const extracted = extractCodeFromTextOrUrl(codeInput);
    if (!extracted) {
      setError('Enter a valid invite code first.');
      return;
    }

    setError(null);
    setIsJoining(true);
    try {
      const res = await redeemTripInviteCode(
        extracted,
        customAttendance
          ? {
              joinDate: joinDate.trim() || null,
              leaveDate: leaveDate.trim() || null,
            }
          : undefined,
      );
      await onJoinedTrip(res.tripId);
      if (isMountedRef.current) {
        onClose();
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to join trip with this code.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsJoining(false);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Join a Trip with Invite Code"
      description="Paste a shareable link or enter a trip invite code from your trip organizer."
      maxWidth="md"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={isChecking || isJoining}
          >
            Cancel
          </Button>
          {preview?.status === 'valid' && preview.trip ? (
            <Button
              type="button"
              variant="accent"
              size="sm"
              isLoading={isJoining}
              onClick={() => void handleRedeem()}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
            >
              Join Trip as Member
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isChecking}
              onClick={() => void lookupCode(codeInput)}
              leftIcon={<Search className="w-4 h-4" />}
            >
              Preview Trip
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookupCode(codeInput);
          }}
          className="flex flex-col sm:flex-row gap-2 items-end"
        >
          <Input
            label="Invite Code or Share Link"
            placeholder="e.g. K7M9P-4X2QR or /join/K7M9P-4X2QR"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              if (preview) {
                setPreview(null);
              }
              if (error) {
                setError(null);
              }
            }}
            leftIcon={<KeyRound className="w-4 h-4" />}
            disabled={isChecking || isJoining}
            className="font-mono uppercase"
          />
          <Button
            type="submit"
            variant="secondary"
            size="md"
            isLoading={isChecking}
            disabled={isJoining}
            className="shrink-0 w-full sm:w-auto"
          >
            Look Up
          </Button>
        </form>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {preview?.status === 'valid' && preview.trip && (
          <div className="rounded-2xl border border-border-main overflow-hidden bg-surface shadow-xs space-y-3">
            <div className="relative aspect-[16/9] bg-subtle">
              <DestinationImage
                coverImageUrl={preview.trip.coverImageUrl}
                destination={preview.trip.destination}
                title={preview.trip.title}
                fallbackEmoji={preview.trip.emoji}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute top-3 left-3">
                <Badge variant="green" size="sm">
                  Valid Invite
                </Badge>
              </div>
              <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{preview.trip.emoji}</span>
                  <h3 className="font-display text-xl truncate">{preview.trip.title}</h3>
                </div>
                <p className="text-xs text-white/90 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{preview.trip.destination}</span>
                </p>
              </div>
            </div>

            <div className="px-4 pb-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                <span className="inline-flex items-center gap-1.5 font-mono text-ink">
                  <Calendar className="w-3.5 h-3.5 text-brand" />
                  <span>
                    {preview.trip.startDate} → {preview.trip.endDate}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <Users className="w-3.5 h-3.5 text-brand" />
                  <span>{preview.trip.activeMemberCount} active travelers</span>
                </span>
              </div>

              <div className="pt-2 border-t border-border-soft space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customAttendance}
                    onChange={(e) => setCustomAttendance(e.target.checked)}
                    disabled={isJoining}
                    className="rounded accent-[var(--brand-primary)]"
                  />
                  <span>I am joining mid-trip or leaving early</span>
                </label>

                {customAttendance && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-subtle/60 border border-border-main">
                    <Input
                      label="Your Join Date"
                      type="date"
                      min={preview.trip.startDate}
                      max={preview.trip.endDate}
                      value={joinDate}
                      onChange={(e) => setJoinDate(e.target.value)}
                      disabled={isJoining}
                    />
                    <Input
                      label="Your Leave Date"
                      type="date"
                      min={preview.trip.startDate}
                      max={preview.trip.endDate}
                      value={leaveDate}
                      onChange={(e) => setLeaveDate(e.target.value)}
                      disabled={isJoining}
                    />
                  </div>
                )}

                <p className="text-[11px] text-ink-muted">
                  You will join as a standard <strong>Member</strong> and only participate in expenses
                  within your attendance dates.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
