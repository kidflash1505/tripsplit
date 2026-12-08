import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, ShieldAlert, Wallet } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import {
  formatMinorUnits,
  getCurrencyMinorUnitDigits,
  getCurrencyPlaceholder,
} from '../../lib/currency';
import { parseExpenseAmountToMinorUnits } from '../../lib/expenseSplitting';
import { minorUnitsToMajorInput } from '../../lib/routeFormatting';
import type { SuggestedTransfer } from '../../lib/settlementEngine';
import type { CreateSettlementInput, SettlementStatus, Trip } from '../../types/trip';

export interface SettleModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: Trip;
  currentUserId: string;
  suggestedTransfers: SuggestedTransfer[];
  initialTransfer?: SuggestedTransfer | null;
  onRecordSettlement: (input: CreateSettlementInput) => Promise<void>;
}

const PAYMENT_METHOD_OPTIONS = [
  { value: 'UPI', label: 'UPI (GPay / PhonePe / Paytm)' },
  { value: 'Bank Transfer', label: 'Bank Transfer (IMPS / NEFT / RTGS)' },
  { value: 'Cash', label: 'Cash Handover' },
  { value: 'Card / Wallet', label: 'Card / Wallet' },
];

export const SettleModal: React.FC<SettleModalProps> = ({
  isOpen,
  onClose,
  trip,
  currentUserId,
  suggestedTransfers,
  initialTransfer = null,
  onRecordSettlement,
}) => {
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string>('');
  const [fromMemberId, setFromMemberId] = useState('');
  const [toMemberId, setToMemberId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentReference, setPaymentReference] = useState('');
  const [status, setStatus] = useState<Extract<SettlementStatus, 'settled' | 'pending'>>('settled');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  const currencyDigits = getCurrencyMinorUnitDigits(trip.currency);

  const selectableMembers = useMemo(() => {
    const active = trip.members.filter((m) => m.membershipStatus === 'active');
    const seen = new Set(active.map((m) => m.id));
    const extras = trip.members.filter(
      (m) =>
        !seen.has(m.id) &&
        (suggestedTransfers.some((t) => t.fromMemberId === m.id || t.toMemberId === m.id) ||
          initialTransfer?.fromMemberId === m.id ||
          initialTransfer?.toMemberId === m.id),
    );
    return [...active, ...extras];
  }, [trip.members, suggestedTransfers, initialTransfer]);

  const memberNameById = useMemo(
    () => new Map(trip.members.map((m) => [m.id, m.displayName])),
    [trip.members],
  );

  const actorMember = useMemo(
    () =>
      trip.members.find(
        (m) => m.userId === currentUserId && m.membershipStatus === 'active',
      ) ?? null,
    [trip.members, currentUserId],
  );

  const isAdminOrOwner = Boolean(
    actorMember && (actorMember.role === 'owner' || actorMember.role === 'admin'),
  );

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      setIsSubmitting(false);
      return;
    }

    if (!wasOpenRef.current) {
      const targetTransfer = initialTransfer ?? suggestedTransfers[0] ?? null;
      if (targetTransfer) {
        setSelectedSuggestionId(targetTransfer.id);
        setFromMemberId(targetTransfer.fromMemberId);
        setToMemberId(targetTransfer.toMemberId);
        setAmountInput(minorUnitsToMajorInput(targetTransfer.amountMinor, currencyDigits));
      } else {
        const defaultFrom =
          actorMember?.id ?? selectableMembers[0]?.id ?? '';
        const defaultTo =
          selectableMembers.find((m) => m.id !== defaultFrom)?.id ?? '';
        setSelectedSuggestionId('');
        setFromMemberId(defaultFrom);
        setToMemberId(defaultTo);
        setAmountInput('');
      }
      setPaymentMethod('UPI');
      setPaymentReference('');
      setStatus('settled');
      setError(null);
    }
    wasOpenRef.current = true;
  }, [isOpen, initialTransfer, suggestedTransfers, selectableMembers, actorMember, currencyDigits]);

  const handleSelectSuggestion = (transferId: string) => {
    setSelectedSuggestionId(transferId);
    setError(null);
    const match = suggestedTransfers.find((t) => t.id === transferId);
    if (!match) return;
    setFromMemberId(match.fromMemberId);
    setToMemberId(match.toMemberId);
    setAmountInput(minorUnitsToMajorInput(match.amountMinor, currencyDigits));
  };

  const canRecordPair = Boolean(
    actorMember &&
      (isAdminOrOwner || actorMember.id === fromMemberId || actorMember.id === toMemberId),
  );

  const parsedAmount = useMemo(
    () =>
      parseExpenseAmountToMinorUnits(amountInput, trip.currency, {
        fieldLabel: 'Settlement amount',
      }),
    [amountInput, trip.currency],
  );

  const handleClose = () => {
    if (isSubmitting) return;
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!fromMemberId || !toMemberId) {
      setError('Select both sender and recipient.');
      return;
    }
    if (fromMemberId === toMemberId) {
      setError('Sender and recipient must be different trip members.');
      return;
    }
    if (!canRecordPair) {
      setError(
        'Only the payer, the recipient, or an active trip owner/admin can record this transfer.',
      );
      return;
    }
    if (parsedAmount.error || parsedAmount.minorUnits === null || parsedAmount.minorUnits <= 0) {
      setError(parsedAmount.error ?? 'Enter a valid positive settlement amount.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onRecordSettlement({
        fromMemberId,
        toMemberId,
        amountMinor: parsedAmount.minorUnits,
        status,
        paymentMethod,
        paymentReference: paymentReference.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record settlement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const fromLabel = memberNameById.get(fromMemberId) ?? 'Sender';
  const toLabel = memberNameById.get(toMemberId) ?? 'Recipient';

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Record Peer Settlement"
      description={`Log a real settlement in ${trip.currency} to update live trip balances immediately.`}
      maxWidth="md"
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="record-settlement-form"
            variant="success"
            size="sm"
            isLoading={isSubmitting}
            disabled={!canRecordPair || selectableMembers.length < 2}
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
          >
            {status === 'settled' ? 'Confirm Payment Settled' : 'Save Pending Transfer'}
          </Button>
        </>
      }
    >
      <form id="record-settlement-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-negative-bg border border-negative-border flex items-start gap-2 text-xs text-negative font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {suggestedTransfers.length > 0 && (
          <Select
            label="Quick Fill from Minimized Settlement Plan"
            value={selectedSuggestionId}
            onChange={(e) => handleSelectSuggestion(e.target.value)}
            disabled={isSubmitting}
            options={[
              { value: '', label: 'Custom peer transfer...' },
              ...suggestedTransfers.map((t) => ({
                value: t.id,
                label: `${memberNameById.get(t.fromMemberId) ?? 'Traveler'} pays ${
                  memberNameById.get(t.toMemberId) ?? 'Traveler'
                }: ${formatMinorUnits(t.amountMinor, trip.currency)}`,
              })),
            ]}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Sender (Who Paid)"
            value={fromMemberId}
            onChange={(e) => {
              setSelectedSuggestionId('');
              setFromMemberId(e.target.value);
            }}
            disabled={isSubmitting}
            options={selectableMembers.map((m) => ({
              value: m.id,
              label:
                m.userId === currentUserId
                  ? `${m.displayName} (You)`
                  : m.membershipStatus !== 'active'
                  ? `${m.displayName} (${m.membershipStatus})`
                  : m.displayName,
            }))}
          />

          <Select
            label="Recipient (Who Received)"
            value={toMemberId}
            onChange={(e) => {
              setSelectedSuggestionId('');
              setToMemberId(e.target.value);
            }}
            disabled={isSubmitting}
            options={selectableMembers.map((m) => ({
              value: m.id,
              label:
                m.userId === currentUserId
                  ? `${m.displayName} (You)`
                  : m.membershipStatus !== 'active'
                  ? `${m.displayName} (${m.membershipStatus})`
                  : m.displayName,
            }))}
          />
        </div>

        {fromMemberId && toMemberId && fromMemberId !== toMemberId && (
          <div className="p-3.5 rounded-2xl bg-subtle/75 border border-border-main flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Sender
              </p>
              <p className="text-xs font-bold text-ink truncate">{fromLabel}</p>
            </div>
            <div className="flex flex-col items-center shrink-0 px-2">
              <ArrowRight className="w-4 h-4 text-accent" />
              <span className="font-mono text-xs font-extrabold text-brand tabular-nums mt-0.5">
                {parsedAmount.minorUnits !== null && parsedAmount.minorUnits > 0
                  ? formatMinorUnits(parsedAmount.minorUnits, trip.currency)
                  : getCurrencyPlaceholder(trip.currency)}
              </span>
            </div>
            <div className="min-w-0 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Recipient
              </p>
              <p className="text-xs font-bold text-ink truncate">{toLabel}</p>
            </div>
          </div>
        )}

        {!canRecordPair && (
          <div className="p-3 rounded-xl bg-warning-bg border border-warning-border flex items-start gap-2 text-xs text-warning">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Permission notice: Standard members may only record payments they send or receive.
              Ask a trip owner or admin to log transfers between other members.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label={`Amount (${trip.currency})`}
            type="text"
            inputMode={currencyDigits === 0 ? 'numeric' : 'decimal'}
            placeholder={getCurrencyPlaceholder(trip.currency)}
            value={amountInput}
            onChange={(e) => {
              setSelectedSuggestionId('');
              setAmountInput(e.target.value);
            }}
            disabled={isSubmitting}
            error={amountInput.trim() !== '' ? (parsedAmount.error ?? undefined) : undefined}
            required
          />

          <Select
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            disabled={isSubmitting}
            options={PAYMENT_METHOD_OPTIONS}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Ledger Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'settled' | 'pending')}
            disabled={isSubmitting}
            options={[
              { value: 'settled', label: 'Settled (Completed Now)' },
              { value: 'pending', label: 'Pending (Requested / Initiated)' },
            ]}
          />

          <Input
            label="Payment Reference (Optional)"
            placeholder="e.g. UPI UTR #849201 or cash note"
            value={paymentReference}
            onChange={(e) => setPaymentReference(e.target.value)}
            disabled={isSubmitting}
            leftIcon={<Wallet className="w-4 h-4" />}
          />
        </div>
      </form>
    </Modal>
  );
};
