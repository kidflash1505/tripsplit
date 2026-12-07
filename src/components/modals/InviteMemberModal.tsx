import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input, Select } from '../ui/Input';
import { Button } from '../ui/Button';
import { RouteStop, TripMember } from '../../types/trip';

export interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  stops: RouteStop[];
  onInvite: (member: Partial<TripMember>) => void;
}

export const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
  isOpen,
  onClose,
  stops,
  onInvite,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member'>('member');
  const [membershipType, setMembershipType] = useState<'full' | 'mid' | 'early'>('full');
  const [selectedJoinStop, setSelectedJoinStop] = useState(stops[0]?.id || '');
  const [selectedLeaveStop, setSelectedLeaveStop] = useState(stops[stops.length - 1]?.id || '');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError('Please provide member name and email address.');
      return;
    }
    setError('');

    const isMid = membershipType === 'mid';
    const isEarly = membershipType === 'early';

    onInvite({
      name: name.trim(),
      email: email.trim(),
      role,
      avatar: `https://images.unsplash.com/photo-${1534528741775 + Math.floor(Math.random() * 1000)}?w=150&auto=format&fit=crop&q=80`,
      isMidTripJoiner: isMid,
      isEarlyLeaver: isEarly,
      joinStopId: isMid ? selectedJoinStop : undefined,
      leaveStopId: isEarly ? selectedLeaveStop : undefined,
      paidTotal: 0,
      shareTotal: 0,
      netBalance: 0,
    });

    setName('');
    setEmail('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Invite Trip Member"
      description="Add travel companions and configure mid-trip joins or early departure dates."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit} type="button">
            Send Invitation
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
          label="Full Name"
          placeholder="e.g. Maya Patel"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Input
          label="Email Address"
          type="email"
          placeholder="e.g. maya@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Select
          label="Trip Role"
          value={role}
          onChange={(e) => setRole(e.target.value as 'admin' | 'member')}
          options={[
            { value: 'member', label: 'Member (Can view, add expenses & vote)' },
            { value: 'admin', label: 'Admin (Can edit route & manage group)' },
          ]}
        />

        <div>
          <label className="block text-xs font-semibold text-[#11145A] uppercase tracking-wider mb-1.5">
            Trip Participation Schedule
          </label>
          <div className="grid grid-cols-3 gap-2 p-1 bg-[#D9EEFF]/60 rounded-xl">
            <button
              type="button"
              onClick={() => setMembershipType('full')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                membershipType === 'full'
                  ? 'bg-white text-[#11145A] shadow-sm'
                  : 'text-[#172B4D]/70 hover:text-[#11145A]'
              }`}
            >
              Full Trip
            </button>
            <button
              type="button"
              onClick={() => setMembershipType('mid')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                membershipType === 'mid'
                  ? 'bg-white text-[#11145A] shadow-sm'
                  : 'text-[#172B4D]/70 hover:text-[#11145A]'
              }`}
            >
              Mid-Trip Join
            </button>
            <button
              type="button"
              onClick={() => setMembershipType('early')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                membershipType === 'early'
                  ? 'bg-white text-[#11145A] shadow-sm'
                  : 'text-[#172B4D]/70 hover:text-[#11145A]'
              }`}
            >
              Early Departure
            </button>
          </div>
        </div>

        {membershipType === 'mid' && (
          <div className="p-3 bg-[#F0F7FF] rounded-xl border border-[#BCDDFC] space-y-2">
            <p className="text-xs text-[#172B4D]/80">
              TripSplit automatically adjusts expense splits so mid-trip joiners are only allocated costs incurred after their arrival stop.
            </p>
            <Select
              label="Joining at which Stop?"
              value={selectedJoinStop}
              onChange={(e) => setSelectedJoinStop(e.target.value)}
              options={stops.map((s) => ({
                value: s.id,
                label: `Stop ${s.order}: ${s.name} (${s.arrivalDate})`,
              }))}
            />
          </div>
        )}

        {membershipType === 'early' && (
          <div className="p-3 bg-[#F0F7FF] rounded-xl border border-[#BCDDFC] space-y-2">
            <p className="text-xs text-[#172B4D]/80">
              TripSplit automatically stops allocating general group expenses to early leavers after their departure stop.
            </p>
            <Select
              label="Leaving at which Stop?"
              value={selectedLeaveStop}
              onChange={(e) => setSelectedLeaveStop(e.target.value)}
              options={stops.map((s) => ({
                value: s.id,
                label: `Stop ${s.order}: ${s.name} (${s.departureDate})`,
              }))}
            />
          </div>
        )}
      </form>
    </Modal>
  );
};
