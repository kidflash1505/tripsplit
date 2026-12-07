import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { RouteStop, TransportMode } from '../../types/trip';

export interface AddStopModalProps {
  isOpen: boolean;
  onClose: () => void;
  nextOrder: number;
  onAddStop: (stop: RouteStop) => void;
}

export const AddStopModal: React.FC<AddStopModalProps> = ({
  isOpen,
  onClose,
  nextOrder,
  onAddStop,
}) => {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [arrivalDate, setArrivalDate] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [mode, setMode] = useState<TransportMode>('train');
  const [duration, setDuration] = useState('');
  const [distance, setDistance] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [carrier, setCarrier] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !arrivalDate) {
      setError('Please provide stop name and arrival date.');
      return;
    }
    setError('');

    const newStop: RouteStop = {
      id: `stop-${Date.now()}`,
      name: name.trim(),
      location: location.trim() || name.trim(),
      arrivalDate,
      departureDate: departureDate || arrivalDate,
      order: nextOrder,
      notes: notes.trim(),
      transportToNext: duration
        ? {
            mode,
            duration: duration.trim(),
            distance: distance.trim() || '120 km',
            estCost: Number(cost) || 45,
            carrier: carrier.trim() || undefined,
          }
        : undefined,
    };

    onAddStop(newStop);
    setName('');
    setLocation('');
    setDuration('');
    setCarrier('');
    setNotes('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Multi-Stop Destination"
      description="Plan new route waypoints and specify transport mode to the next leg."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit} type="button">
            Add Stop
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-[#DC4C4C]/10 border border-[#DC4C4C]/30 rounded-xl text-xs text-[#DC4C4C] font-medium">
            {error}
          </div>
        )}

        <Input
          label="Stop / City Name"
          placeholder="e.g. Vienna, Austria"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Input
          label="Detailed Location / Region"
          placeholder="e.g. Inner City & Ringstrasse"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Arrival Date"
            type="date"
            value={arrivalDate}
            onChange={(e) => setArrivalDate(e.target.value)}
            required
          />
          <Input
            label="Departure Date"
            type="date"
            value={departureDate}
            onChange={(e) => setDepartureDate(e.target.value)}
          />
        </div>

        <div className="pt-2 border-t border-[#E8F5FF]">
          <h4 className="text-xs font-bold text-[#11145A] uppercase tracking-wider mb-2">
            Transit to Next Stop (Optional)
          </h4>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Select
              label="Transport Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as TransportMode)}
              options={[
                { value: 'train', label: '🚆 Train / Rail' },
                { value: 'flight', label: '✈️ Flight' },
                { value: 'car', label: '🚗 Car / Rental' },
                { value: 'bus', label: '🚌 Bus / Coach' },
                { value: 'ferry', label: '⛵ Ferry / Boat' },
                { value: 'walking', label: '🚶 Hiking / Walk' },
              ]}
            />
            <Input
              label="Estimated Duration"
              placeholder="e.g. 2h 45m"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Distance / Route"
              placeholder="e.g. 240 km"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
            />
            <Input
              label="Est. Cost per person ($)"
              type="number"
              placeholder="e.g. 65"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </div>

          <div className="mt-3">
            <Input
              label="Carrier / Line Name"
              placeholder="e.g. ÖBB Railjet 162"
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
            />
          </div>
        </div>

        <Input
          label="Stop Notes"
          placeholder="e.g. Hotel check-in code, key sights, luggage storage"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </form>
    </Modal>
  );
};
