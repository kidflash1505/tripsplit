import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { TripMember, ExpenseCategory, SplitType, Expense } from '../../types/trip';

export interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: TripMember[];
  currency?: string;
  onAddExpense: (newExpense: Partial<Expense>) => void;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  isOpen,
  onClose,
  members,
  currency = 'USD',
  onAddExpense,
}) => {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [paidBy, setPaidBy] = useState(members[0]?.id || '');
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>(
    members.map((m) => m.id)
  );
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const toggleParticipant = (memberId: string) => {
    if (selectedParticipants.includes(memberId)) {
      if (selectedParticipants.length === 1) return; // Keep at least one
      setSelectedParticipants(selectedParticipants.filter((id) => id !== memberId));
    } else {
      setSelectedParticipants([...selectedParticipants, memberId]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!title.trim() || isNaN(numericAmount) || numericAmount <= 0) {
      setError('Please provide a valid title and positive expense amount.');
      return;
    }
    if (selectedParticipants.length === 0) {
      setError('At least one member must be included in the split.');
      return;
    }

    let calculatedSplits = [];
    if (splitType === 'equal') {
      const splitAmount = parseFloat((numericAmount / selectedParticipants.length).toFixed(2));
      calculatedSplits = selectedParticipants.map((id) => ({
        memberId: id,
        amount: splitAmount,
      }));
    } else {
      // Exact split
      let sum = 0;
      calculatedSplits = selectedParticipants.map((id) => {
        const val = parseFloat(exactAmounts[id] || '0');
        sum += val;
        return {
          memberId: id,
          amount: val,
        };
      });

      if (Math.abs(sum - numericAmount) > 0.1) {
        setError(`Exact splits sum to ${currency} ${sum.toFixed(2)}, which does not match total ${currency} ${numericAmount.toFixed(2)}.`);
        return;
      }
    }

    setError('');
    onAddExpense({
      title: title.trim(),
      amount: numericAmount,
      category,
      paidByMemberId: paidBy || members[0]?.id,
      splitType,
      splits: calculatedSplits,
      notes: notes.trim(),
      date: new Date().toISOString().split('T')[0],
    });

    // Reset
    setTitle('');
    setAmount('');
    setNotes('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Group Expense"
      description="Record shared payments with equal or exact participant allocations."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit} type="button">
            Save Expense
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
          label="Expense Title"
          placeholder="e.g. Zurich Alpine Chalet Stay or Group Lunch"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={`Amount (${currency})`}
            type="number"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            options={[
              { value: 'food', label: '🍽️ Food & Dining' },
              { value: 'stay', label: '🏨 Lodging & Stay' },
              { value: 'transport', label: '🚆 Transport' },
              { value: 'activities', label: '🎟️ Activities' },
              { value: 'shopping', label: '🛍️ Shopping' },
              { value: 'other', label: '✨ Other' },
            ]}
          />
        </div>

        <Select
          label="Paid By"
          value={paidBy}
          onChange={(e) => setPaidBy(e.target.value)}
          options={members.map((m) => ({
            value: m.id,
            label: `${m.displayName} ${m.isMidTripJoiner ? '(Mid-trip)' : ''} ${m.isEarlyLeaver ? '(Early leaver)' : ''}`,
          }))}
        />

        {/* Split Type Selector */}
        <div>
          <label className="block text-xs font-semibold text-[#11145A] uppercase tracking-wider mb-1.5">
            Split Mode
          </label>
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#D9EEFF]/60 rounded-xl">
            <button
              type="button"
              onClick={() => setSplitType('equal')}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                splitType === 'equal'
                  ? 'bg-white text-[#11145A] shadow-sm'
                  : 'text-[#172B4D]/70 hover:text-[#11145A]'
              }`}
            >
              Split Equally
            </button>
            <button
              type="button"
              onClick={() => setSplitType('exact')}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                splitType === 'exact'
                  ? 'bg-white text-[#11145A] shadow-sm'
                  : 'text-[#172B4D]/70 hover:text-[#11145A]'
              }`}
            >
              Exact Amounts
            </button>
          </div>
        </div>

        {/* Participant Selection */}
        <div>
          <label className="block text-xs font-semibold text-[#11145A] uppercase tracking-wider mb-1.5">
            Split Between Members ({selectedParticipants.length})
          </label>
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {members.map((member) => {
              const isSelected = selectedParticipants.includes(member.id);
              return (
                <div
                  key={member.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border transition-colors ${
                    isSelected ? 'bg-white border-[#BCDDFC]' : 'bg-slate-50 border-slate-200 opacity-60'
                  }`}
                >
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-[#11145A]">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleParticipant(member.id)}
                      className="rounded text-[#11145A] focus:ring-[#11145A] w-4 h-4"
                    />
                    <span>{member.displayName}</span>
                    {member.isMidTripJoiner && (
                      <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                        Mid-trip
                      </span>
                    )}
                    {member.isEarlyLeaver && (
                      <span className="text-[10px] bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded">
                        Early leave
                      </span>
                    )}
                  </label>

                  {splitType === 'exact' && isSelected ? (
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-[#172B4D]/60">$</span>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={exactAmounts[member.id] || ''}
                        onChange={(e) =>
                          setExactAmounts({
                            ...exactAmounts,
                            [member.id]: e.target.value,
                          })
                        }
                        className="w-20 text-xs px-2 py-1 rounded-lg border border-[#BCDDFC] text-right font-mono"
                      />
                    </div>
                  ) : splitType === 'equal' && isSelected && amount ? (
                    <span className="text-xs font-mono text-[#172B4D]/70 tabular-nums">
                      {currency} {(parseFloat(amount || '0') / (selectedParticipants.length || 1)).toFixed(2)}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <Input
          label="Notes / Receipt Reference"
          placeholder="Optional notes or confirmation number"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </form>
    </Modal>
  );
};
