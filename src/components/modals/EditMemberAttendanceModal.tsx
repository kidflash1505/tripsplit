import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { validateAttendanceWindow } from '../../lib/memberRules';
import { sortTripStops } from '../../lib/routeFormatting';
import type {
  Trip,
  TripMember,
  TripStop,
  UpdateMemberAttendanceInput,
} from '../../types/trip';

export interface EditMemberAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: Trip;
  member: TripMember | null;
  stops: TripStop[];
  onSaveAttendance: (memberId: string, input: UpdateMemberAttendanceInput) => Promise<void>;
}

export const EditMemberAttendanceModal: React.FC<EditMemberAttendanceModalProps> = ({
  isOpen,
  onClose,
  trip,
  member,
  stops,
  onSaveAttendance,
}) => {
  const [joinStopId, setJoinStopId] = useState('');
  const [leaveStopId, setLeaveStopId] = useState('');
  const [joinDate, setJoinDate] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  const orderedStops = useMemo(() => sortTripStops(stops), [stops]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current && member) {
      setJoinStopId(member.joinStopId ?? '');
      setLeaveStopId(member.leaveStopId ?? '');
      setJoinDate(member.joinDate ?? '');
      setLeaveDate(member.leaveDate ?? '');
      setError(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, member]);

  if (!member) {
    return null;
  }

  const handleClose = () => {
    if (isSaving) return;
    setError(null);
    onClose();
  };

  const handleJoinStopChange = (nextStopId: string) => {
    setJoinStopId(nextStopId);
    const chosenStop = orderedStops.find((stop) => stop.id === nextStopId);
    if (chosenStop) {
      setJoinDate(chosenStop.arrivalDate);
    }
  };

  const handleLeaveStopChange = (nextStopId: string) => {
    setLeaveStopId(nextStopId);
    const chosenStop = orderedStops.find((stop) => stop.id === nextStopId);
    if (chosenStop) {
      setLeaveDate(chosenStop.departureDate);
    }
  };

  const handleResetFullTrip = () => {
    setJoinStopId('');
    setLeaveStopId('');
    setJoinDate(trip.startDate);
    setLeaveDate(trip.endDate);
    setError(null);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSaving) return;

    const payload: UpdateMemberAttendanceInput = {
      joinDate: joinDate.trim() || null,
      leaveDate: leaveDate.trim() || null,
      joinStopId: joinStopId || null,
      leaveStopId: leaveStopId || null,
    };

    const validationError = validateAttendanceWindow(payload, orderedStops);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSaveAttendance(member.id, payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save attendance changes.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Edit Attendance Window"
      description="Record mid-trip join or early departure stops and dates for this member."
      maxWidth="md"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isSaving}
            onClick={() => void handleSubmit()}
          >
            Save Attendance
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

        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-subtle/60 border border-border-main">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={member.displayName} avatarUrl={member.avatarUrl} size="md" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink truncate">{member.displayName}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <Badge variant="navy" size="sm">
                  {member.role}
                </Badge>
                <Badge
                  variant={member.membershipStatus === 'invited' ? 'orange' : 'green'}
                  size="sm"
                >
                  {member.membershipStatus}
                </Badge>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={handleResetFullTrip}
          >
            Full Trip
          </Button>
        </div>

        <div className="p-3 rounded-xl bg-info-bg border border-info-border flex items-start gap-2.5 text-xs text-ink-secondary">
          <Info className="w-4 h-4 text-info shrink-0 mt-0.5" />
          <span>
            Updating attendance affects only future expense participation checks; existing saved
            expense records remain unchanged.
          </span>
        </div>

        {orderedStops.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Join Stop (Optional)"
              value={joinStopId}
              onChange={(e) => handleJoinStopChange(e.target.value)}
              disabled={isSaving}
              options={[
                { value: '', label: 'None (Date / trip start)' },
                ...orderedStops.map((stop, idx) => ({
                  value: stop.id,
                  label: `${idx + 1}. ${stop.name} (${stop.arrivalDate})`,
                })),
              ]}
            />

            <Select
              label="Leave Stop (Optional)"
              value={leaveStopId}
              onChange={(e) => handleLeaveStopChange(e.target.value)}
              disabled={isSaving}
              options={[
                { value: '', label: 'None (Date / trip end)' },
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
            disabled={isSaving}
            helperText="Leave blank for open start"
          />
          <Input
            label="Leave Date"
            type="date"
            value={leaveDate}
            onChange={(e) => setLeaveDate(e.target.value)}
            disabled={isSaving}
            helperText="Leave blank for open end"
          />
        </div>
      </form>
    </Modal>
  );
};
