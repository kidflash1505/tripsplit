import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { Trip } from '../../types/trip';

export interface CreateTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateTrip: (newTrip: Partial<Trip>) => void;
}

export const CreateTripModal: React.FC<CreateTripModalProps> = ({
  isOpen,
  onClose,
  onCreateTrip,
}) => {
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [emoji, setEmoji] = useState('✈️');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [budget, setBudget] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !destination.trim() || !startDate || !endDate) {
      setError('Please fill in title, destination, and trip dates.');
      return;
    }
    setError('');

    onCreateTrip({
      title: title.trim(),
      destination: destination.trim(),
      emoji,
      startDate,
      endDate,
      currency,
      totalBudget: Number(budget) || 2000,
      description: description.trim() || 'A new group expedition organized with TripSplit.',
      status: 'planning',
    });

    // Reset
    setTitle('');
    setDestination('');
    setBudget('');
    setDescription('');
    onClose();
  };

  const emojiOptions = ['✈️', '🚆', '🚗', '🏔️', '🏖️', '⛵', '🗺️', '🎒'];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create New Expedition"
      description="Design multi-stop routes, invite travelers, and configure budget pools."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="azure" size="sm" onClick={handleSubmit} type="button">
            Create Trip
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-[#FFF1F3] border border-[#FECDD3] rounded-xl text-xs text-[#E11D48] font-semibold">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-[#0B1238] uppercase tracking-wider mb-1.5">
            Expedition Icon
          </label>
          <div className="flex items-center gap-2">
            {emojiOptions.map((em) => (
              <button
                type="button"
                key={em}
                onClick={() => setEmoji(em)}
                className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center transition-all cursor-pointer ${
                  emoji === em
                    ? 'bg-[#0B1238] text-white shadow-sm ring-2 ring-[#0284C7] ring-offset-1'
                    : 'bg-[#F0F8FF] hover:bg-[#E0F2FE] border border-[#D4E7FA]'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <Input
          label="Trip Title"
          placeholder="e.g. Euro Rail Grand Tour 2026"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <Input
          label="Destination / Region"
          placeholder="e.g. France, Switzerland & Italy"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
          <Input
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            options={[
              { value: 'USD', label: 'USD ($)' },
              { value: 'EUR', label: 'EUR (€)' },
              { value: 'GBP', label: 'GBP (£)' },
              { value: 'INR', label: 'INR (₹)' },
              { value: 'JPY', label: 'JPY (¥)' },
            ]}
          />
          <Input
            label="Estimated Budget Pool"
            type="number"
            placeholder="e.g. 4500"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </div>

        <Input
          label="Trip Description (Optional)"
          placeholder="Brief highlights or goals for the group"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </form>
    </Modal>
  );
};
