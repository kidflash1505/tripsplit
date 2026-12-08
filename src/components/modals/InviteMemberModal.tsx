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
      title="Invite Travel Companion"
      description="Add group members and configure mid-trip arrivals or early departure milestones."
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="azure" size="sm" onClick={handleSubmit} type="button">
            Send Invitation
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
            { value: 'member', label: 'Member (Can view, log expenses & split)' },
            { value: 'admin', label: 'Admin (Can edit route & manage group)' },
          ]}
        />

        <div>
          <label className="block text-xs font-bold text-[#0B1238] uppercase tracking-wider mb-1.5">
            Attendance Schedule
          </label>
          <div className="grid grid-cols-3 gap-2 p-1 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA]">
            <button
              type="button"
              onClick={() => setMembershipType('full')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                membershipType === 'full'
                  ? 'bg-white text-[#0B1238] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1238]'
              }`}
            >
              Full Trip
            </button>
            <button
              type="button"
              onClick={() => setMembershipType('mid')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                membershipType === 'mid'
                  ? 'bg-white text-[#0B1238] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1238]'
              }`}
            >
              Mid-Trip Join
            </button>
            <button
              type="button"
              onClick={() => setMembershipType('early')}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                membershipType === 'early'
                  ? 'bg-white text-[#0B1238] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1238]'
              }`}
            >
              Early Leave
            </button>
          </div>
        </div>

        {membershipType === 'mid' && (
          <div className="p-3 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA] space-y-2">
            <p className="text-xs text-[#1E293B] leading-relaxed">
              TripSplit automatically adjusts expense calculations so mid-trip joiners are only allocated costs incurred on or after their arrival destination.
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
          <div className="p-3 bg-[#F0F8FF] rounded-xl border border-[#D4E7FA] space-y-2">
            <p className="text-xs text-[#1E293B] leading-relaxed">
              TripSplit automatically halts allocation of general group costs to early leavers following their departure waypoint.
            </p>
            <Select
              label="Departing at which Stop?"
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
