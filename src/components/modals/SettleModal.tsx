import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Select, Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { SettlementTransaction, TripMember } from '../../types/trip';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

export interface SettleModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactions: SettlementTransaction[];
  members: TripMember[];
  currency?: string;
  onConfirmSettlement: (transactionId: string) => void;
}

export const SettleModal: React.FC<SettleModalProps> = ({
  isOpen,
  onClose,
  transactions,
  members,
  currency = 'USD',
  onConfirmSettlement,
}) => {
  const [selectedTxId, setSelectedTxId] = useState<string>(
    transactions.find((t) => t.status === 'suggested')?.id || transactions[0]?.id || ''
  );
  const [paymentMethod, setPaymentMethod] = useState('Revolut / Bank Transfer');
  const [notes, setNotes] = useState('');
  const [isDone, setIsDone] = useState(false);

  const getMemberName = (id: string) => members.find((m) => m.id === id)?.displayName || id;

  const currentTx = transactions.find((t) => t.id === selectedTxId);

  const handleSettle = () => {
    if (selectedTxId) {
      onConfirmSettlement(selectedTxId);
      setIsDone(true);
      setTimeout(() => {
        setIsDone(false);
        onClose();
      }, 1200);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Settle Outstanding Balance"
      description="Record peer payments computed via minimum-transaction resolution."
      maxWidth="md"
      footer={
        !isDone && (
          <>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="success"
              size="sm"
              onClick={handleSettle}
              disabled={!currentTx || currentTx.status === 'settled'}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
            >
              Confirm Settlement
            </Button>
          </>
        )
      }
    >
      {isDone ? (
        <div className="py-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#16A36A]/10 text-[#16A36A] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h4 className="text-base font-bold text-[#11145A]">Settlement Recorded!</h4>
          <p className="text-xs text-[#172B4D]/70">
            The balance between {currentTx && getMemberName(currentTx.fromMemberId)} and{' '}
            {currentTx && getMemberName(currentTx.toMemberId)} has been updated.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <Select
            label="Select Pending Debt Settlement"
            value={selectedTxId}
            onChange={(e) => setSelectedTxId(e.target.value)}
            options={transactions.map((tx) => ({
              value: tx.id,
              label: `${getMemberName(tx.fromMemberId)} owes ${getMemberName(tx.toMemberId)}: ${currency} ${tx.amount.toFixed(2)} [${tx.status.toUpperCase()}]`,
            }))}
          />

          {currentTx && (
            <div className="p-4 bg-[#D9EEFF]/40 rounded-xl border border-[#BCDDFC] flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#172B4D]/60 font-semibold">
                  Sender (Payer)
                </p>
                <p className="text-sm font-bold text-[#11145A]">
                  {getMemberName(currentTx.fromMemberId)}
                </p>
              </div>
              <div className="flex flex-col items-center px-3">
                <span className="text-xs font-mono font-bold text-[#16A36A] tabular-nums">
                  {currency} {currentTx.amount.toFixed(2)}
                </span>
                <ArrowRight className="w-4 h-4 text-[#11145A]" />
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wider text-[#172B4D]/60 font-semibold">
                  Recipient
                </p>
                <p className="text-sm font-bold text-[#11145A]">
                  {getMemberName(currentTx.toMemberId)}
                </p>
              </div>
            </div>
          )}

          <Select
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            options={[
              { value: 'Revolut / Bank Transfer', label: '🏦 Revolut / Bank Transfer' },
              { value: 'UPI / Direct Pay', label: '📱 UPI / Direct Pay' },
              { value: 'Cash in Hand', label: '💵 Cash in Hand' },
              { value: 'Venmo / PayPal', label: '💳 Venmo / PayPal / Zelle' },
            ]}
          />

          <Input
            label="Payment Reference / Note (Optional)"
            placeholder="e.g. Transfer ID #884192"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      )}
    </Modal>
  );
};
