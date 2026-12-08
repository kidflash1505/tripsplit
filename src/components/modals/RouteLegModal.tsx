import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bus,
  Car,
  Footprints,
  Plane,
  Ship,
  Train,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import {
  getCurrencyMinorUnitDigits,
  getCurrencyPlaceholder,
  parseMajorInputToMinorUnits,
} from '../../lib/currency';
import {
  minorUnitsToMajorInput,
  parseDistanceKmInput,
  parseDurationInputs,
  splitDurationMinutes,
  TRANSPORT_MODES,
  TRANSPORT_MODE_LABELS,
} from '../../lib/routeFormatting';
import type {
  TransportMode,
  TripLeg,
  TripStop,
  UpsertTripLegInput,
} from '../../types/trip';

export interface RouteLegModalProps {
  isOpen: boolean;
  onClose: () => void;
  tripCurrency: string;
  fromStop: TripStop | null;
  toStop: TripStop | null;
  fromStopNumber?: number;
  toStopNumber?: number;
  existingLeg: TripLeg | null;
  onSaveLeg: (input: UpsertTripLegInput, existingLegId: string | null) => Promise<void>;
}

const MODE_ICONS: Record<TransportMode, React.ReactNode> = {
  flight: <Plane className="w-4 h-4" />,
  train: <Train className="w-4 h-4" />,
  car: <Car className="w-4 h-4" />,
  bus: <Bus className="w-4 h-4" />,
  ferry: <Ship className="w-4 h-4" />,
  walking: <Footprints className="w-4 h-4" />,
};

export const RouteLegModal: React.FC<RouteLegModalProps> = ({
  isOpen,
  onClose,
  tripCurrency,
  fromStop,
  toStop,
  fromStopNumber,
  toStopNumber,
  existingLeg,
  onSaveLeg,
}) => {
  const [transportMode, setTransportMode] = useState<TransportMode>('train');
  const [durationHours, setDurationHours] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [distanceKm, setDistanceKm] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [carrier, setCarrier] = useState('');
  const [bookingRef, setBookingRef] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current && fromStop && toStop) {
      setTransportMode(existingLeg?.transportMode ?? 'train');
      const splitDuration = splitDurationMinutes(existingLeg?.durationMinutes ?? null);
      setDurationHours(splitDuration.hours);
      setDurationMinutes(splitDuration.minutes);
      setDistanceKm(
        existingLeg?.distanceKm !== null && existingLeg?.distanceKm !== undefined
          ? String(existingLeg.distanceKm)
          : '',
      );
      setEstimatedCost(
        existingLeg
          ? minorUnitsToMajorInput(
              existingLeg.estimatedCostMinor,
              getCurrencyMinorUnitDigits(tripCurrency),
              { blankIfZero: true },
            )
          : '',
      );
      setCarrier(existingLeg?.carrier ?? '');
      setBookingRef(existingLeg?.bookingRef ?? '');
      setNotes(existingLeg?.notes ?? '');
      setError(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, fromStop, toStop, existingLeg, tripCurrency]);

  if (!fromStop || !toStop) {
    return null;
  }

  const handleClose = () => {
    if (isSubmitting) return;
    setError(null);
    onClose();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const parsedDuration = parseDurationInputs(durationHours, durationMinutes);
    if (parsedDuration.error) {
      setError(parsedDuration.error);
      return;
    }

    const parsedDistance = parseDistanceKmInput(distanceKm);
    if (parsedDistance.error) {
      setError(parsedDistance.error);
      return;
    }

    const parsedCost = parseMajorInputToMinorUnits(estimatedCost, tripCurrency);
    if (parsedCost.error || parsedCost.minorUnits === null) {
      const normalizedError = (parsedCost.error || 'Enter a valid estimated cost.').replace(
        /^Budget\b/,
        'Estimated cost',
      );
      setError(normalizedError);
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSaveLeg(
        {
          fromStopId: fromStop.id,
          toStopId: toStop.id,
          transportMode,
          durationMinutes: parsedDuration.durationMinutes,
          distanceKm: parsedDistance.distanceKm,
          estimatedCostMinor: parsedCost.minorUnits,
          carrier: carrier.trim() || null,
          bookingRef: bookingRef.trim() || null,
          notes: notes.trim(),
        },
        existingLeg?.id ?? null,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transport leg.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={existingLeg ? 'Edit Transport Leg' : 'Add Transport Leg'}
      description="Configure transit details connecting consecutive stops."
      maxWidth="md"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            onClick={() => void handleSubmit()}
          >
            {existingLeg ? 'Save Transport Leg' : 'Add Transport Leg'}
          </Button>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl text-xs text-[#BE123C] font-medium"
          >
            {error}
          </div>
        )}

        {/* From -> To Visual Segment Header */}
        <div className="p-3.5 rounded-2xl bg-[#F6FAFF] border border-[#D4E7FA] flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block">
              From Stop {fromStopNumber ?? fromStop.stopOrder}
            </span>
            <p className="font-bold text-[#0B1238] truncate">{fromStop.name}</p>
            <p className="text-[11px] font-mono text-[#64748B]">{fromStop.departureDate}</p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#F28C28] shrink-0" />
          <div className="min-w-0 text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block">
              To Stop {toStopNumber ?? toStop.stopOrder}
            </span>
            <p className="font-bold text-[#0B1238] truncate">{toStop.name}</p>
            <p className="text-[11px] font-mono text-[#64748B]">{toStop.arrivalDate}</p>
          </div>
        </div>

        {/* Transport Mode Selector */}
        <div>
          <label className="block text-xs font-semibold text-[#0B1238] uppercase tracking-wider mb-1.5">
            Transport Mode
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {TRANSPORT_MODES.map((mode) => {
              const selected = transportMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setTransportMode(mode)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                    selected
                      ? 'bg-[#0B1238] text-white border-[#0B1238] shadow-xs'
                      : 'bg-white text-[#334155] border-[#D4E7FA] hover:border-[#9CC8F5] hover:bg-[#F6FAFF]'
                  }`}
                >
                  <span className={selected ? 'text-[#F28C28]' : 'text-[#0284C7]'}>
                    {MODE_ICONS[mode]}
                  </span>
                  <span className="truncate">{TRANSPORT_MODE_LABELS[mode]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Duration Hours"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 2"
            value={durationHours}
            onChange={(e) => setDurationHours(e.target.value)}
            disabled={isSubmitting}
          />
          <Input
            label="Duration Minutes"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 45"
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Distance (km, Optional)"
            type="text"
            inputMode="decimal"
            placeholder="e.g. 245.5"
            value={distanceKm}
            onChange={(e) => setDistanceKm(e.target.value)}
            disabled={isSubmitting}
          />
          <Input
            label={`Estimated Cost (${tripCurrency})`}
            type="text"
            inputMode={getCurrencyMinorUnitDigits(tripCurrency) === 0 ? 'numeric' : 'decimal'}
            placeholder={getCurrencyPlaceholder(tripCurrency)}
            value={estimatedCost}
            onChange={(e) => setEstimatedCost(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Carrier / Line (Optional)"
            placeholder="e.g. TGV Lyria 9215"
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
            disabled={isSubmitting}
          />
          <Input
            label="Booking Reference (Optional)"
            placeholder="e.g. PNR-4821"
            value={bookingRef}
            onChange={(e) => setBookingRef(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label
            htmlFor="leg-notes-input"
            className="block text-xs font-semibold text-[#0B1238] uppercase tracking-wider mb-1.5"
          >
            Leg Notes (Optional)
          </label>
          <textarea
            id="leg-notes-input"
            rows={2}
            placeholder="Station transfer info, seat numbers, or baggage details..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isSubmitting}
            className="w-full rounded-xl bg-white border border-[#D4E7FA] hover:border-[#9CC8F5] text-sm text-[#0B1238] placeholder-[#64748B]/70 py-2.5 px-3.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:border-[#0284C7] disabled:bg-[#F0F7FF] disabled:cursor-not-allowed"
          />
        </div>
      </form>
    </Modal>
  );
};
