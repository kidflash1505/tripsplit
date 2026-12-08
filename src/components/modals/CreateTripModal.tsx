import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import {
  getCurrencyMinorUnitDigits,
  getCurrencyPlaceholder,
  parseMajorInputToMinorUnits,
} from '../../lib/currency';
import type { CreateTripInput } from '../../types/trip';

export interface CreateTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateTrip: (newTrip: CreateTripInput) => Promise<void>;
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const resetForm = () => {
    setTitle('');
    setDestination('');
    setEmoji('✈️');
    setStartDate('');
    setEndDate('');
    setCurrency('USD');
    setBudget('');
    setDescription('');
    setError('');
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setError('');
    onClose();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSubmitting) return;

    if (!title.trim() || !destination.trim() || !startDate || !endDate) {
      setError('Please fill in title, destination, start date, and end date.');
      return;
    }

    if (endDate < startDate) {
      setError('End date must be on or after the start date.');
      return;
    }

    const parsedBudget = parseMajorInputToMinorUnits(budget, currency);
    if (parsedBudget.error || parsedBudget.minorUnits === null) {
      setError(parsedBudget.error || 'Please enter a valid estimated budget.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await onCreateTrip({
        title: title.trim(),
        destination: destination.trim(),
        emoji,
        startDate,
        endDate,
        currency,
        totalBudgetMinor: parsedBudget.minorUnits,
        description: description.trim(),
      });
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create trip. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const emojiOptions = ['✈️', '🚆', '🚗', '🏔️', '🏖️', '⛵', '🗺️', '🎒'];

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Create New Trip"
      description="Plan routes, invite travel companions, and manage shared expenses together."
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
            Create Trip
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

        <div>
          <label className="block text-xs font-semibold text-[#0B1238] uppercase tracking-wider mb-1.5">
            Trip Icon
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            {emojiOptions.map((em) => (
              <button
                type="button"
                key={em}
                disabled={isSubmitting}
                onClick={() => setEmoji(em)}
                className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center transition-all disabled:opacity-50 ${
                  emoji === em
                    ? 'bg-[#0B1238] text-white shadow-sm ring-2 ring-[#0284C7] ring-offset-1'
                    : 'bg-[#F0F7FF] border border-[#D4E7FA] hover:bg-[#E6F2FF]'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <Input
          label="Trip Title"
          placeholder="e.g. Summer Rail Tour 2026"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={isSubmitting}
          required
        />

        <Input
          label="Destination / Region"
          placeholder="e.g. France, Switzerland & Italy"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          disabled={isSubmitting}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            disabled={isSubmitting}
            required
          />
          <Input
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            disabled={isSubmitting}
            options={[
              { value: 'USD', label: 'USD ($)' },
              { value: 'EUR', label: 'EUR (€)' },
              { value: 'GBP', label: 'GBP (£)' },
              { value: 'INR', label: 'INR (₹)' },
              { value: 'JPY', label: 'JPY (¥)' },
            ]}
          />
          <Input
            label={`Estimated Budget (${currency})`}
            type="text"
            inputMode={getCurrencyMinorUnitDigits(currency) === 0 ? 'numeric' : 'decimal'}
            placeholder={getCurrencyPlaceholder(currency)}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <Input
          label="Trip Description (Optional)"
          placeholder="Brief highlights or goals for the group"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isSubmitting}
        />
      </form>
    </Modal>
  );
};
