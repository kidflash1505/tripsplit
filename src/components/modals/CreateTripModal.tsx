import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Sparkles } from 'lucide-react';
import { Button } from '../ui/Button';
import { DestinationImage } from '../ui/DestinationImage';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import {
  getCurrencyMinorUnitDigits,
  getCurrencyPlaceholder,
  parseMajorInputToMinorUnits,
} from '../../lib/currency';
import {
  DESTINATION_PHOTO_PRESETS,
  isSafeCoverImageUrl,
  matchDestinationPhotoPreset,
  type DestinationPhotoPreset,
} from '../../lib/destinationImages';
import { minorUnitsToMajorInput } from '../../lib/routeFormatting';
import type { CreateTripInput, Trip, TripStatus, UpdateTripInput } from '../../types/trip';

export interface CreateTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTrip?: Trip | null;
  initialPreset?: DestinationPhotoPreset | null;
  onCreateTrip: (newTrip: CreateTripInput) => Promise<void>;
  onUpdateTrip?: (tripId: string, updatedTrip: UpdateTripInput) => Promise<void>;
}

export const CreateTripModal: React.FC<CreateTripModalProps> = ({
  isOpen,
  onClose,
  editingTrip = null,
  initialPreset = null,
  onCreateTrip,
  onUpdateTrip,
}) => {
  const [title, setTitle] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [emoji, setEmoji] = useState('✈️');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [status, setStatus] = useState<TripStatus>('planning');
  const [budget, setBudget] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const wasOpenRef = useRef(false);

  const isEditing = Boolean(editingTrip);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (editingTrip) {
        setTitle(editingTrip.title);
        setOrigin(editingTrip.origin);
        setDestination(editingTrip.destination);
        setEmoji(editingTrip.emoji || '✈️');
        setStartDate(editingTrip.startDate);
        setEndDate(editingTrip.endDate);
        setCurrency(editingTrip.currency);
        setStatus(editingTrip.status);
        setBudget(
          editingTrip.totalBudgetMinor > 0
            ? minorUnitsToMajorInput(
                editingTrip.totalBudgetMinor,
                getCurrencyMinorUnitDigits(editingTrip.currency),
              )
            : '',
        );
        setDescription(editingTrip.description);
        setCoverImageUrl(editingTrip.coverImageUrl ?? '');
      } else if (initialPreset) {
        setTitle(`${initialPreset.label} Getaway`);
        setOrigin('');
        setDestination(`${initialPreset.label}, ${initialPreset.region}`);
        setEmoji(initialPreset.emoji);
        setStartDate('');
        setEndDate('');
        setCurrency(initialPreset.defaultCurrency || 'INR');
        setStatus('planning');
        setBudget('');
        setDescription(initialPreset.subtitle);
        setCoverImageUrl(initialPreset.imageUrl);
      } else {
        setTitle('');
        setOrigin('');
        setDestination('');
        setEmoji('✈️');
        setStartDate('');
        setEndDate('');
        setCurrency('INR');
        setStatus('planning');
        setBudget('');
        setDescription('');
        setCoverImageUrl('');
      }
      setError('');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, editingTrip, initialPreset]);

  const handleClose = () => {
    if (isSubmitting) return;
    setError('');
    onClose();
  };

  const handleSelectPhotoPreset = (preset: DestinationPhotoPreset) => {
    setCoverImageUrl(preset.imageUrl);
    if (!destination.trim()) {
      setDestination(`${preset.label}, ${preset.region}`);
    }
    if (!isEditing && emoji === '✈️') {
      setEmoji(preset.emoji);
    }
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

    const trimmedCover = coverImageUrl.trim();
    const validCover = trimmedCover ? isSafeCoverImageUrl(trimmedCover) : null;
    if (trimmedCover && !validCover) {
      setError('Cover photo URL must use https://, http://, or a curated destination preset.');
      return;
    }

    const autoMatchedPreset = matchDestinationPhotoPreset(destination, title);
    const resolvedCoverToSave = validCover ?? autoMatchedPreset?.imageUrl ?? null;

    setError('');
    setIsSubmitting(true);
    try {
      if (editingTrip && onUpdateTrip) {
        await onUpdateTrip(editingTrip.id, {
          title: title.trim(),
          origin: origin.trim(),
          destination: destination.trim(),
          emoji,
          startDate,
          endDate,
          status,
          totalBudgetMinor: parsedBudget.minorUnits,
          description: description.trim(),
          coverImageUrl: resolvedCoverToSave,
        });
      } else {
        await onCreateTrip({
          title: title.trim(),
          origin: origin.trim(),
          destination: destination.trim(),
          emoji,
          startDate,
          endDate,
          currency,
          totalBudgetMinor: parsedBudget.minorUnits,
          description: description.trim(),
          coverImageUrl: resolvedCoverToSave,
        });
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Unable to ${isEditing ? 'update' : 'create'} trip. Please try again.`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const emojiOptions = ['✈️', '🚆', '🚗', '🏔️', '🏖️', '⛵', '🏰', '🪔'];

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isEditing ? 'Edit Trip Details & Cover' : 'Create New Trip'}
      description={
        isEditing
          ? 'Update trip dates, cover photography, planned budget, or status.'
          : 'Plan routes, pick a destination cover photo, and track shared expenses.'
      }
      maxWidth="lg"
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
            {isEditing ? 'Save Changes' : 'Create Trip'}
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

        {/* Live Cover Photo Preview */}
        <div className="space-y-2.5">
          <div className="relative aspect-[16/8] rounded-2xl overflow-hidden border border-border-main bg-subtle">
            <DestinationImage
              coverImageUrl={coverImageUrl || null}
              destination={destination}
              title={title}
              fallbackEmoji={emoji}
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
            <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/50 text-white text-[11px] font-semibold backdrop-blur-xs">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Live Cover Preview</span>
            </div>
            <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
              <div className="flex items-center gap-2">
                <span className="text-xl">{emoji}</span>
                <p className="font-display text-lg sm:text-xl truncate">
                  {title.trim() || 'Your Trip Title'}
                </p>
              </div>
              <p className="text-xs text-white/85 truncate">
                {destination.trim() || 'Destination preview updates automatically'}
              </p>
            </div>
          </div>

          {/* Curated Destination Photo Picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-ink uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                <span>Curated Destination Photos</span>
              </span>
              {coverImageUrl && (
                <button
                  type="button"
                  onClick={() => setCoverImageUrl('')}
                  className="text-[11px] font-semibold text-brand hover:underline"
                >
                  Auto-match from destination
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {DESTINATION_PHOTO_PRESETS.map((preset) => {
                const isSelected = coverImageUrl === preset.imageUrl;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSelectPhotoPreset(preset)}
                    title={`${preset.label} — ${preset.region}`}
                    className={`relative rounded-xl overflow-hidden border aspect-[16/10] group text-left transition-all ${
                      isSelected
                        ? 'border-brand ring-2 ring-brand/40 scale-[1.02]'
                        : 'border-border-main hover:border-border-strong'
                    }`}
                  >
                    <img
                      src={preset.imageUrl}
                      alt={preset.label}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <span className="absolute bottom-1 left-1.5 right-1 text-[10px] font-bold text-white truncate">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Emoji Picker */}
        <div>
          <label className="block text-[11px] font-bold text-ink uppercase tracking-wider mb-1.5">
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
                    ? 'bg-brand text-brand-fg shadow-sm ring-2 ring-brand/40 ring-offset-1'
                    : 'bg-subtle border border-border-main hover:bg-hover-tint'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <Input
          label="Trip Title"
          placeholder="e.g. Rajasthan Desert Odyssey"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={isSubmitting}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Origin / Starting City (Optional)"
            placeholder="e.g. Delhi, India"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            disabled={isSubmitting}
          />

          <Input
            label="Destination / Region"
            placeholder="e.g. Jaipur & Udaipur, India"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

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

        <div className={`grid ${isEditing ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'} gap-3`}>
          <Select
            label={isEditing ? 'Currency (Fixed)' : 'Currency'}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            disabled={isSubmitting || isEditing}
            options={[
              { value: 'INR', label: 'INR (₹)' },
              { value: 'USD', label: 'USD ($)' },
              { value: 'EUR', label: 'EUR (€)' },
              { value: 'GBP', label: 'GBP (£)' },
              { value: 'JPY', label: 'JPY (¥)' },
            ]}
            helperText={isEditing ? 'Single-currency ledger lock' : undefined}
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
          {isEditing && (
            <Select
              label="Trip Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TripStatus)}
              disabled={isSubmitting}
              options={[
                { value: 'planning', label: 'Planning' },
                { value: 'ongoing', label: 'Ongoing' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
          )}
        </div>

        <Input
          label="Custom Cover Image URL (Optional)"
          placeholder="Select a preset above or paste an https:// image URL"
          value={coverImageUrl}
          onChange={(e) => setCoverImageUrl(e.target.value)}
          disabled={isSubmitting}
          helperText="Leave blank to auto-match a curated photograph from your destination name."
        />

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
