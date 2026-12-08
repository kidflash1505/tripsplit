import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import {
  isValidEmail,
  normalizeEmail,
  validateAttendanceWindow,
} from '../../lib/memberRules';
import { sortTripStops } from '../../lib/routeFormatting';
import type {
  InviteTripMemberInput,
  Trip,
  TripStop,
} from '../../types/trip';

export interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: Trip;
  stops: TripStop[];
  allowedRoles: Array<'admin' | 'member'>;
  currentUserEmail?: string;
  onInvite: (input: InviteTripMemberInput) => Promise<void>;
}

export const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
  isOpen,
  onClose,
  trip,
  stops,
  allowedRoles,
  currentUserEmail,
  onInvite,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member'>(allowedRoles[0] ?? 'member');
  const [scheduleMode, setScheduleMode] = useState<'full' | 'custom'>('full');
  const [joinStopId, setJoinStopId] = useState('');
  const [leaveStopId, setLeaveStopId] = useState('');
  const [joinDate, setJoinDate] = useState(trip.startDate);
  const [leaveDate, setLeaveDate] = useState(trip.endDate);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  const orderedStops = useMemo(() => sortTripStops(stops), [stops]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setDisplayName('');
      setEmail('');
      setRole(allowedRoles.includes('member') ? 'member' : (allowedRoles[0] ?? 'member'));
      setScheduleMode('full');
      setJoinStopId('');
      setLeaveStopId('');
      setJoinDate(trip.startDate);
      setLeaveDate(trip.endDate);
      setError(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, allowedRoles, trip.startDate, trip.endDate]);

  const handleClose = () => {
    if (isSubmitting) return;
    setError(null);
    onClose();
  };

  const handleJoinStopChange = (nextStopId: string) => {
    setJoinStopId(nextStopId);
    const chosenStop = orderedStops.find((stop) => stop.id === nextStopId);
    if (chosenStop) {
      setJoinDate(chosenStop.arrivalDate);
    } else if (!joinDate) {
      setJoinDate(trip.startDate);
    }
  };

  const handleLeaveStopChange = (nextStopId: string) => {
    setLeaveStopId(nextStopId);
    const chosenStop = orderedStops.find((stop) => stop.id === nextStopId);
    if (chosenStop) {
      setLeaveDate(chosenStop.departureDate);
    } else if (!leaveDate) {
      setLeaveDate(trip.endDate);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Please enter the invitee full name.');
      return;
    }

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address (for example, maya@example.com).');
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    if (currentUserEmail && normalizeEmail(currentUserEmail) === normalizedEmail) {
      setError('You are already a member of this trip and cannot invite your own email address.');
      return;
    }

    const duplicateInvite = trip.members.some(
      (member) =>
        member.invitedEmail !== null && normalizeEmail(member.invitedEmail) === normalizedEmail,
    );
    if (duplicateInvite) {
      setError('An invitation for this email address already exists on this trip.');
      return;
    }

    const effectiveRole: 'admin' | 'member' = allowedRoles.includes(role)
      ? role
      : (allowedRoles[0] ?? 'member');

    const attendancePayload =
      scheduleMode === 'full'
        ? {
            joinDate: trip.startDate,
            leaveDate: trip.endDate,
            joinStopId: null,
            leaveStopId: null,
          }
        : {
            joinDate: joinDate.trim() || null,
            leaveDate: leaveDate.trim() || null,
            joinStopId: joinStopId || null,
            leaveStopId: leaveStopId || null,
          };

    const attendanceError = validateAttendanceWindow(attendancePayload, orderedStops);
    if (attendanceError) {
      setError(attendanceError);
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onInvite({
        displayName: trimmedName,
        invitedEmail: normalizedEmail,
        role: effectiveRole,
        ...attendancePayload,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create invitation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const roleOptions = allowedRoles.map((value) =>
    value === 'admin'
      ? { value: 'admin', label: 'Admin (Can manage route & invite members)' }
      : { value: 'member', label: 'Member (Can participate & view trip)' },
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Invite Trip Member"
      description={`Add a companion to ${trip.title} and configure full or partial attendance.`}
      maxWidth="md"
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClose}
            type="button"
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleSubmit()}
            type="button"
            isLoading={isSubmitting}
          >
            Create Invitation
          </Button>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 bg-negative-bg border border-negative-border rounded-xl text-xs text-negative font-medium"
          >
            {error}
          </div>
        )}

        <div className="p-3 rounded-xl bg-subtle border border-border-main flex items-start gap-2.5 text-xs text-ink-secondary">
          <Info className="w-4 h-4 text-brand shrink-0 mt-0.5" />
          <span>
            No automated email will be sent. Saving creates a pending invitation in TripSplit—ask
            the invitee to sign in with their verified email address to accept it.
          </span>
        </div>

        <Input
          label="Full Name"
          placeholder="e.g. Maya Patel"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={isSubmitting}
          required
        />

        <Input
          label="Email Address"
          type="email"
          placeholder="e.g. maya@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isSubmitting}
          required
        />

        <Select
          label="Trip Role"
          value={role}
          onChange={(e) => setRole(e.target.value as 'admin' | 'member')}
          disabled={isSubmitting || roleOptions.length <= 1}
          options={roleOptions}
          helperText={
            allowedRoles.includes('admin')
              ? 'Owners can invite Admins or Members.'
              : 'As an Admin, you can invite new Members (only the Trip Owner can appoint Admins).'
          }
        />

        <div>
          <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-1.5">
            Participation Schedule
          </label>
          <div className="grid grid-cols-2 gap-2 p-1 bg-subtle border border-border-main rounded-xl">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setScheduleMode('full')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                scheduleMode === 'full'
                  ? 'bg-brand text-brand-fg shadow-xs'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface/70'
              }`}
            >
              Full Trip ({trip.startDate} → {trip.endDate})
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setScheduleMode('custom')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                scheduleMode === 'custom'
                  ? 'bg-brand text-brand-fg shadow-xs'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface/70'
              }`}
            >
              Mid-Trip Join / Early Leave
            </button>
          </div>
        </div>

        {scheduleMode === 'custom' && (
          <div className="p-3.5 bg-subtle/65 rounded-2xl border border-border-main space-y-3">
            <p className="text-xs text-ink-secondary">
              Set the dates or route stops this traveler will attend. Future expense splits will
              respect this attendance window.
            </p>

            {orderedStops.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Joining Stop (Optional)"
                  value={joinStopId}
                  onChange={(e) => handleJoinStopChange(e.target.value)}
                  disabled={isSubmitting}
                  options={[
                    { value: '', label: 'Any / Full start' },
                    ...orderedStops.map((stop, idx) => ({
                      value: stop.id,
                      label: `${idx + 1}. ${stop.name} (${stop.arrivalDate})`,
                    })),
                  ]}
                />

                <Select
                  label="Leaving Stop (Optional)"
                  value={leaveStopId}
                  onChange={(e) => handleLeaveStopChange(e.target.value)}
                  disabled={isSubmitting}
                  options={[
                    { value: '', label: 'Any / Full end' },
                    ...orderedStops.map((stop, idx) => ({
                      value: stop.id,
                      label: `${idx + 1}. ${stop.name} (${stop.departureDate})`,
                    })),
                  ]}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Join Date"
                type="date"
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                disabled={isSubmitting}
              />
              <Input
                label="Leave Date"
                type="date"
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
};
