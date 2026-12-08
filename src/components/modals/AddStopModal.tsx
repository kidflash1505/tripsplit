import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Info } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { findStopDateConflictsWithMembers } from '../../lib/memberRules';
import {
  buildReorderedStopIds,
  checkMemberStopInversionOnReorder,
  computeAffectedLegsOnInsert,
  computeAffectedLegsOnReorder,
  isValidIsoDate,
  sortTripStops,
} from '../../lib/routeFormatting';
import type {
  CreateTripStopInput,
  Trip,
  TripLeg,
  TripStop,
  UpdateTripStopInput,
} from '../../types/trip';

export interface AddStopModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: Trip;
  stops: TripStop[];
  legs: TripLeg[];
  editingStop: TripStop | null;
  initialPosition?: number | null;
  onCreateStop: (input: CreateTripStopInput) => Promise<void>;
  onUpdateStop: (stopId: string, input: UpdateTripStopInput) => Promise<void>;
}

export const AddStopModal: React.FC<AddStopModalProps> = ({
  isOpen,
  onClose,
  trip,
  stops,
  legs,
  editingStop,
  initialPosition = null,
  onCreateStop,
  onUpdateStop,
}) => {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [arrivalDate, setArrivalDate] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [sequencePosition, setSequencePosition] = useState<number>(1);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  const orderedStops = useMemo(() => sortTripStops(stops), [stops]);
  const editingIndex = editingStop
    ? orderedStops.findIndex((stop) => stop.id === editingStop.id)
    : -1;
  const isEditingTargetMissing = Boolean(isOpen && editingStop && editingIndex === -1);
  const maxPosition = editingStop ? Math.max(1, orderedStops.length) : orderedStops.length + 1;

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (editingStop) {
        const currentPos = editingIndex >= 0 ? editingIndex + 1 : 1;
        setName(editingStop.name);
        setLocation(editingStop.location);
        setArrivalDate(editingStop.arrivalDate);
        setDepartureDate(editingStop.departureDate);
        setSequencePosition(currentPos);
        setNotes(editingStop.notes);
      } else {
        const targetPos =
          typeof initialPosition === 'number' &&
          Number.isInteger(initialPosition) &&
          initialPosition >= 1 &&
          initialPosition <= orderedStops.length + 1
            ? initialPosition
            : orderedStops.length + 1;
        const anchorStop =
          targetPos > 1 ? orderedStops[targetPos - 2] : orderedStops[0];
        const suggestedDate = anchorStop?.departureDate || trip.startDate;
        setName('');
        setLocation('');
        setArrivalDate(suggestedDate);
        setDepartureDate(suggestedDate);
        setSequencePosition(targetPos);
        setNotes('');
      }
      setError(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, editingStop, editingIndex, initialPosition, orderedStops, trip.startDate]);

  useEffect(() => {
    if (!isOpen) return;
    setSequencePosition((prev) => {
      const clamped = Math.max(1, Math.min(maxPosition, prev));
      return clamped === prev ? prev : clamped;
    });
  }, [isOpen, maxPosition]);

  const stopDateConflicts = useMemo(
    () =>
      editingStop && !isEditingTargetMissing
        ? findStopDateConflictsWithMembers(
            editingStop.id,
            arrivalDate,
            departureDate,
            trip.members,
          )
        : [],
    [editingStop, isEditingTargetMissing, arrivalDate, departureDate, trip.members],
  );

  const handleClose = () => {
    if (isSubmitting) return;
    setError(null);
    onClose();
  };

  const getStopNameById = (stopId: string): string =>
    orderedStops.find((stop) => stop.id === stopId)?.name || 'Unknown stop';

  const effectivePosition = Math.max(1, Math.min(maxPosition, sequencePosition));

  let legWarning: string | null = null;
  let memberInversionWarning: string | null = null;

  if (!editingStop) {
    const { splitLeg, removedLegs } = computeAffectedLegsOnInsert(
      orderedStops,
      legs,
      effectivePosition,
    );
    if (removedLegs.length > 0) {
      if (splitLeg && removedLegs.length === 1) {
        legWarning = `Inserting here splits "${getStopNameById(splitLeg.fromStopId)} → ${getStopNameById(splitLeg.toStopId)}" and removes its direct transport leg.`;
      } else {
        const summary = removedLegs
          .map((leg) => `${getStopNameById(leg.fromStopId)} → ${getStopNameById(leg.toStopId)}`)
          .join(', ');
        legWarning = `Inserting here will remove ${removedLegs.length} non-consecutive transport ${
          removedLegs.length === 1 ? 'leg' : 'legs'
        }: ${summary}.`;
      }
    }
  } else if (editingIndex >= 0 && effectivePosition !== editingIndex + 1) {
    const newOrderIds = buildReorderedStopIds(orderedStops, editingStop.id, effectivePosition);
    const { removedLegs } = computeAffectedLegsOnReorder(orderedStops, legs, newOrderIds);
    if (removedLegs.length > 0) {
      const summary = removedLegs
        .map((leg) => `${getStopNameById(leg.fromStopId)} → ${getStopNameById(leg.toStopId)}`)
        .join(', ');
      legWarning = `Moving this stop will remove ${removedLegs.length} non-consecutive transport ${
        removedLegs.length === 1 ? 'leg' : 'legs'
      }: ${summary}.`;
    }
    const invertedMembers = checkMemberStopInversionOnReorder(trip.members, newOrderIds);
    if (invertedMembers.length > 0) {
      const memberNames = invertedMembers.map((member) => member.displayName).join(', ');
      memberInversionWarning = `Cannot move stop to this position because leave stop would precede join stop for: ${memberNames}.`;
    }
  }

  const datesOutsideTrip =
    isValidIsoDate(arrivalDate) &&
    isValidIsoDate(departureDate) &&
    departureDate >= arrivalDate &&
    (arrivalDate < trip.startDate || departureDate > trip.endDate);

  const stopDateConflictSummary =
    stopDateConflicts.length > 0
      ? `Cannot save these stop dates because they conflict with member attendance schedules (${stopDateConflicts.map((c) => c.reason).join('; ')}). Update member attendance first or adjust dates.`
      : null;

  const isFormLocked = isSubmitting || isEditingTargetMissing;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;

    if (isEditingTargetMissing) {
      setError(
        'This stop is no longer present in the itinerary (it may have been deleted in another session). Close this dialog to refresh.',
      );
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Stop name is required.');
      return;
    }

    if (!isValidIsoDate(arrivalDate) || !isValidIsoDate(departureDate)) {
      setError('Please enter valid arrival and departure dates.');
      return;
    }

    if (departureDate < arrivalDate) {
      setError('Departure date must be on or after the arrival date.');
      return;
    }

    if (stopDateConflictSummary) {
      setError(stopDateConflictSummary);
      return;
    }

    if (memberInversionWarning) {
      setError(memberInversionWarning);
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      if (editingStop) {
        await onUpdateStop(editingStop.id, {
          name: trimmedName,
          location: location.trim(),
          arrivalDate,
          departureDate,
          notes,
          targetOrder: effectivePosition,
        });
      } else {
        await onCreateStop({
          name: trimmedName,
          location: location.trim(),
          arrivalDate,
          departureDate,
          notes,
          position: effectivePosition,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save stop.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const positionOptions = editingStop
    ? orderedStops.map((stop, idx) => {
        const pos = idx + 1;
        const label =
          pos === 1
            ? `Stop ${pos} (First stop)`
            : pos === orderedStops.length
            ? `Stop ${pos} (Final stop)`
            : `Stop ${pos} (Currently ${stop.name})`;
        return { value: String(pos), label };
      })
    : Array.from({ length: orderedStops.length + 1 }, (_, idx) => {
        const pos = idx + 1;
        if (orderedStops.length === 0) {
          return { value: '1', label: 'Stop 1 (First stop)' };
        }
        if (pos === 1) {
          return { value: '1', label: `Stop 1 (Before ${orderedStops[0].name})` };
        }
        if (pos === orderedStops.length + 1) {
          return {
            value: String(pos),
            label: `Stop ${pos} (End of route, after ${orderedStops[orderedStops.length - 1].name})`,
          };
        }
        return {
          value: String(pos),
          label: `Stop ${pos} (Between ${orderedStops[pos - 2].name} & ${orderedStops[pos - 1].name})`,
        };
      });

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={editingStop ? `Edit Stop: ${editingStop.name}` : 'Add Route Stop'}
      description="Enter waypoint details, dates, and position along your trip itinerary."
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
            disabled={
              isEditingTargetMissing ||
              Boolean(memberInversionWarning) ||
              Boolean(stopDateConflictSummary)
            }
          >
            {editingStop ? 'Save Stop Changes' : 'Add Stop'}
          </Button>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {isEditingTargetMissing && (
          <div
            role="alert"
            className="p-3 bg-negative-bg border border-negative-border rounded-xl flex items-start gap-2 text-xs text-negative font-medium"
          >
            <AlertCircle className="w-4 h-4 text-negative shrink-0 mt-0.5" />
            <span>
              This stop was deleted or is no longer present in the trip itinerary. Cancel and
              close this dialog to inspect the latest route.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 bg-negative-bg border border-negative-border rounded-xl text-xs text-negative font-medium"
          >
            {error}
          </div>
        )}

        <Input
          label="Stop / City Name"
          placeholder="e.g. Vienna, Austria"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={isFormLocked}
          required
        />

        <Input
          label="Location / Area (Manual Entry)"
          placeholder="e.g. Innere Stadt, Austria"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          disabled={isFormLocked}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Arrival Date"
            type="date"
            value={arrivalDate}
            onChange={(e) => setArrivalDate(e.target.value)}
            disabled={isFormLocked}
            required
          />
          <Input
            label="Departure Date"
            type="date"
            value={departureDate}
            onChange={(e) => setDepartureDate(e.target.value)}
            disabled={isFormLocked}
            required
          />
        </div>

        {datesOutsideTrip && (
          <div className="p-3 rounded-xl bg-subtle border border-border-main flex items-start gap-2 text-xs text-ink-secondary">
            <Info className="w-4 h-4 text-brand shrink-0 mt-0.5" />
            <span>
              Notice: These dates fall outside the trip window ({trip.startDate} to {trip.endDate}
              ). You can still save them if your itinerary extends beyond planned dates.
            </span>
          </div>
        )}

        {stopDateConflictSummary && (
          <div className="p-3 rounded-xl bg-negative-bg border border-negative-border flex items-start gap-2 text-xs text-negative font-medium">
            <AlertCircle className="w-4 h-4 text-negative shrink-0 mt-0.5" />
            <span>{stopDateConflictSummary}</span>
          </div>
        )}

        <Select
          label="Itinerary Position"
          value={String(effectivePosition)}
          onChange={(e) => setSequencePosition(Number(e.target.value))}
          disabled={isFormLocked || positionOptions.length <= 1}
          options={positionOptions}
        />

        {memberInversionWarning && (
          <div className="p-3 rounded-xl bg-negative-bg border border-negative-border flex items-start gap-2 text-xs text-negative font-medium">
            <AlertCircle className="w-4 h-4 text-negative shrink-0 mt-0.5" />
            <span>{memberInversionWarning}</span>
          </div>
        )}

        {legWarning && !memberInversionWarning && !stopDateConflictSummary && (
          <div className="p-3 rounded-xl bg-warning-bg border border-warning-border flex items-start gap-2 text-xs text-warning">
            <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <span>{legWarning}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="stop-notes-input"
            className="block text-xs font-semibold text-ink uppercase tracking-wider mb-1.5"
          >
            Stop Notes (Optional)
          </label>
          <textarea
            id="stop-notes-input"
            rows={3}
            placeholder="Hotel address, check-in window, luggage lockers, or sights..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isFormLocked}
            className="w-full rounded-xl bg-surface border border-border-main hover:border-border-strong text-sm text-ink placeholder:text-ink-muted/70 py-2.5 px-3.5 transition-colors focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand disabled:bg-subtle disabled:cursor-not-allowed"
          />
        </div>
      </form>
    </Modal>
  );
};
