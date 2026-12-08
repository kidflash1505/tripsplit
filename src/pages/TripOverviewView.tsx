import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Map as MapIcon,
  MapPin,
  Plane,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { InviteMemberModal } from '../components/modals/InviteMemberModal';
import { EditMemberAttendanceModal } from '../components/modals/EditMemberAttendanceModal';
import { ConfirmActionModal } from '../components/modals/ConfirmActionModal';
import { formatMinorUnits } from '../lib/currency';
import {
  buildReinstatementAttendanceOptions,
  canChangeMemberRole,
  canEditMemberAttendance,
  canInviteMembers,
  canReinstateMember,
  canRemoveMember,
  getAllowedInviteRoles,
} from '../lib/memberRules';
import { sortTripStops } from '../lib/routeFormatting';
import type {
  InviteTripMemberInput,
  NavigationPage,
  ReinstateMemberOptions,
  Trip,
  TripMember,
  TripStop,
  UpdateMemberAttendanceInput,
} from '../types/trip';

export interface TripOverviewViewProps {
  trip: Trip | null;
  currentUserId: string;
  currentUserEmail: string;
  stops: TripStop[];
  legsCount: number;
  isStopsLoading: boolean;
  isLoading: boolean;
  error: string | null;
  isMemberMutating: boolean;
  busyMemberId: string | null;
  acceptingTripId: string | null;
  onRetry: () => void;
  onNavigate: (page: NavigationPage) => void;
  onOpenCreateTrip: () => void;
  onInviteMember: (input: InviteTripMemberInput) => Promise<void>;
  onAcceptInvite: (tripId: string) => Promise<void>;
  onChangeMemberRole: (memberId: string, nextRole: 'admin' | 'member') => Promise<void>;
  onUpdateMemberAttendance: (
    memberId: string,
    input: UpdateMemberAttendanceInput,
  ) => Promise<void>;
  onRemoveMember: (member: TripMember) => Promise<void>;
  onReinstateMember: (
    member: TripMember,
    options?: ReinstateMemberOptions,
  ) => Promise<void>;
}

function getTripDayCount(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return 1;
  }
  return Math.round((endMs - startMs) / 86400000) + 1;
}

export const TripOverviewView: React.FC<TripOverviewViewProps> = ({
  trip,
  currentUserId,
  currentUserEmail,
  stops,
  legsCount,
  isStopsLoading,
  isLoading,
  error,
  isMemberMutating,
  busyMemberId,
  acceptingTripId,
  onRetry,
  onNavigate,
  onOpenCreateTrip,
  onInviteMember,
  onAcceptInvite,
  onChangeMemberRole,
  onUpdateMemberAttendance,
  onRemoveMember,
  onReinstateMember,
}) => {
  const [selectedMemberTab, setSelectedMemberTab] = useState<
    'all' | 'active' | 'invited' | 'removed' | 'partial'
  >('all');
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [attendanceTarget, setAttendanceTarget] = useState<TripMember | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TripMember | null>(null);
  const [removeModalError, setRemoveModalError] = useState<string | null>(null);
  const [reinstateTarget, setReinstateTarget] = useState<TripMember | null>(null);
  const [reinstateRepairMode, setReinstateRepairMode] = useState<'clear_stops' | 'full_trip'>(
    'clear_stops',
  );
  const [reinstateModalError, setReinstateModalError] = useState<string | null>(null);
  const [memberSuccess, setMemberSuccess] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedMemberTab('all');
    setIsInviteOpen(false);
    setAttendanceTarget(null);
    setRemoveTarget(null);
    setRemoveModalError(null);
    setReinstateTarget(null);
    setReinstateRepairMode('clear_stops');
    setReinstateModalError(null);
    setMemberSuccess(null);
    setMemberError(null);
  }, [trip?.id]);

  if (isLoading && !trip) {
    return (
      <div className="space-y-6 pb-16 lg:pb-8">
        <LoadingState count={4} type="metric" />
        <LoadingState count={3} type="table" />
      </div>
    );
  }

  if (error && !trip) {
    return (
      <ErrorState
        title="Unable to load trip details"
        message={error}
        onRetry={onRetry}
      />
    );
  }

  if (!trip) {
    return (
      <EmptyState
        title="No trip selected"
        description="Create your first trip to view destinations, trip budgets, and travel circle members."
        actionLabel="Create New Trip"
        onAction={onOpenCreateTrip}
      />
    );
  }

  const actorRole = trip.currentUserRole;
  const actorStatus = trip.currentUserMembershipStatus;
  const userCanInvite = canInviteMembers(actorRole, actorStatus);
  const allowedInviteRoles = getAllowedInviteRoles(actorRole, actorStatus);
  const isAcceptingThisTrip = acceptingTripId === trip.id;

  const activeCount = trip.members.filter((m) => m.membershipStatus === 'active').length;
  const invitedCount = trip.members.filter((m) => m.membershipStatus === 'invited').length;
  const removedCount = trip.members.filter((m) => m.membershipStatus === 'removed').length;
  const partialCount = trip.members.filter((m) => m.isMidTripJoiner || m.isEarlyLeaver).length;

  const filteredMembers = trip.members.filter((m) => {
    if (selectedMemberTab === 'active') return m.membershipStatus === 'active';
    if (selectedMemberTab === 'invited') return m.membershipStatus === 'invited';
    if (selectedMemberTab === 'removed') return m.membershipStatus === 'removed';
    if (selectedMemberTab === 'partial') return m.isMidTripJoiner || m.isEarlyLeaver;
    return true;
  });

  const orderedStops = sortTripStops(stops);
  const stopNameById = new Map<string, string>(
    orderedStops.map((stop, idx) => [stop.id, `${idx + 1}. ${stop.name}`]),
  );

  const reinstatePlan = reinstateTarget
    ? buildReinstatementAttendanceOptions(
        reinstateTarget,
        orderedStops,
        trip.startDate,
        trip.endDate,
      )
    : null;
  const effectiveRepairMode = reinstatePlan?.canKeepDatesOnly ? reinstateRepairMode : 'full_trip';

  const tripDays = getTripDayCount(trip.startDate, trip.endDate);

  const handleInviteSubmit = async (input: InviteTripMemberInput) => {
    setMemberError(null);
    setMemberSuccess(null);
    await onInviteMember(input);
    setMemberSuccess(
      `Invitation created for ${input.displayName} (${input.invitedEmail}). Automated email delivery is not configured—please ask them to sign in with their verified email address to accept.`,
    );
  };

  const handleAcceptCurrentInvite = async () => {
    setMemberError(null);
    setMemberSuccess(null);
    try {
      await onAcceptInvite(trip.id);
      setMemberSuccess(`Welcome aboard! You are now an active member of "${trip.title}".`);
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Unable to accept trip invitation.');
    }
  };

  const handleRoleSelectChange = async (member: TripMember, nextRole: 'admin' | 'member') => {
    if (member.role === nextRole) return;
    setMemberError(null);
    setMemberSuccess(null);
    try {
      await onChangeMemberRole(member.id, nextRole);
      setMemberSuccess(`Updated ${member.displayName}'s role to ${nextRole}.`);
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Unable to update member role.');
    }
  };

  const handleAttendanceSave = async (
    memberId: string,
    input: UpdateMemberAttendanceInput,
  ) => {
    setMemberError(null);
    setMemberSuccess(null);
    await onUpdateMemberAttendance(memberId, input);
    const targetName = trip.members.find((m) => m.id === memberId)?.displayName || 'member';
    setMemberSuccess(`Updated attendance window for ${targetName}.`);
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setRemoveModalError(null);
    setMemberError(null);
    setMemberSuccess(null);

    try {
      await onRemoveMember(removeTarget);
      const label =
        removeTarget.membershipStatus === 'invited'
          ? `Cancelled invitation for ${removeTarget.displayName}.`
          : `Removed ${removeTarget.displayName} from active trip access.`;
      setMemberSuccess(label);
      setRemoveTarget(null);
    } catch (err) {
      setRemoveModalError(err instanceof Error ? err.message : 'Unable to complete removal.');
    }
  };

  const handleConfirmReinstate = async () => {
    if (!reinstateTarget) return;
    setReinstateModalError(null);
    setMemberError(null);
    setMemberSuccess(null);

    const repairAttendance = reinstatePlan?.conflict
      ? effectiveRepairMode === 'clear_stops' && reinstatePlan.canKeepDatesOnly
        ? reinstatePlan.clearStopsPayload
        : reinstatePlan.fullTripPayload
      : undefined;

    try {
      await onReinstateMember(
        reinstateTarget,
        repairAttendance ? { repairAttendance } : undefined,
      );
      setMemberSuccess(
        repairAttendance
          ? `Repaired attendance window and reinstated ${reinstateTarget.displayName} to the trip.`
          : `Reinstated ${reinstateTarget.displayName} to the trip.`,
      );
      setReinstateTarget(null);
    } catch (err) {
      setReinstateModalError(err instanceof Error ? err.message : 'Unable to reinstate member.');
    }
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Trip Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1238] via-[#101C52] to-[#17286E] text-white p-6 sm:p-8 shadow-[0_14px_32px_-10px_rgba(11,18,56,0.32)] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-[#0284C7]/25 blur-3xl"
        />
        <div className="relative z-10 flex items-start gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-white/12 text-3xl flex items-center justify-center shrink-0 border border-white/20 backdrop-blur-xs shadow-inner">
            {trip.emoji}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <Badge variant="azure" size="sm">
                {trip.currency} Trip
              </Badge>
              <Badge
                variant={
                  trip.status === 'ongoing'
                    ? 'green'
                    : trip.status === 'planning'
                    ? 'orange'
                    : 'neutral'
                }
                size="sm"
              >
                {trip.status}
              </Badge>
              {actorStatus === 'invited' && (
                <Badge variant="orange" size="sm">
                  Pending Invite
                </Badge>
              )}
              <span className="text-xs text-[#CBD5E1] flex items-center gap-1.5 font-mono tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>
                  {trip.startDate} — {trip.endDate}
                </span>
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight break-words">
              {trip.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#E2E8F0] mt-1 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#F28C28] shrink-0" />
              <span>{trip.destination}</span>
            </p>
            {trip.description && (
              <p className="text-xs sm:text-sm text-[#CBD5E1] mt-2 leading-relaxed max-w-2xl">
                {trip.description}
              </p>
            )}
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          {actorStatus === 'active' && (
            <Button
              type="button"
              variant="hero"
              size="sm"
              leftIcon={<MapIcon className="w-4 h-4 text-[#38BDF8]" />}
              onClick={() => onNavigate('route-planner')}
            >
              Route Planner ({orderedStops.length})
            </Button>
          )}
          {userCanInvite && (
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={isMemberMutating}
              leftIcon={<UserPlus className="w-4 h-4" />}
              onClick={() => setIsInviteOpen(true)}
            >
              Invite Member
            </Button>
          )}
        </div>
      </div>

      {/* Pending Invite Acceptance Card */}
      {actorStatus === 'invited' && (
        <div className="rounded-3xl bg-gradient-to-r from-[#FFF4E8] via-[#FFF9F2] to-[#F0F7FF] border border-[#F28C28]/45 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="orange" size="sm">
                Action Required
              </Badge>
              <span className="text-xs font-semibold text-[#0B1238] capitalize">
                Invited Role: {actorRole ?? 'member'}
              </span>
            </div>
            <h3 className="text-base font-extrabold text-[#0B1238]">
              Accept your invitation to join {trip.title}
            </h3>
            <p className="text-xs text-[#475569]">
              Accepting activates your membership so you can view the full companion roster and
              multi-stop itinerary.
            </p>
          </div>
          <Button
            type="button"
            variant="accent"
            size="md"
            isLoading={isAcceptingThisTrip}
            disabled={isMemberMutating && !isAcceptingThisTrip}
            leftIcon={<ShieldCheck className="w-4 h-4" />}
            onClick={() => void handleAcceptCurrentInvite()}
          >
            Accept Invitation
          </Button>
        </div>
      )}

      {/* 4 Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Planned Budget
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#F0FDFA] border border-[#99F6E4] text-[#0D9488] flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1.5 font-mono tabular-nums truncate">
            {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
          </p>
          <span className="text-xs text-[#64748B]">Single currency ({trip.currency})</span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Trip Duration
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] text-[#0284C7] flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1.5 tabular-nums">
            {tripDays} {tripDays === 1 ? 'Day' : 'Days'}
          </p>
          <span className="text-xs text-[#64748B] font-mono tabular-nums">
            {trip.startDate}
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Your Role
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#E6F2FF] border border-[#D4E7FA] text-[#0B1238] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1.5 capitalize">
            {actorRole ?? 'Member'}
          </p>
          <span className="text-xs text-[#64748B] capitalize">
            Status: {actorStatus ?? 'active'}
          </span>
        </Card>

        <Card padding="md" className="border border-[#D4E7FA]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Travel Circle
            </span>
            <span className="w-7 h-7 rounded-lg bg-[#FFF4E8] border border-[#F28C28]/30 text-[#B45309] flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-[#0B1238] mt-1.5 tabular-nums">
            {activeCount} Active
          </p>
          <span className="text-xs text-[#64748B]">
            {invitedCount} pending · {removedCount} removed
          </span>
        </Card>
      </div>

      {/* Main Grid: Group Members & Route/Role Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {memberSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-[#F0FDFA] border border-[#99F6E4] text-xs text-[#0F766E] font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
                <span>{memberSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setMemberSuccess(null)}
                aria-label="Dismiss membership notification"
                className="p-1 rounded-lg hover:bg-[#0D9488]/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {memberError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
                <span>{memberError}</span>
              </div>
              <button
                type="button"
                onClick={() => setMemberError(null)}
                aria-label="Dismiss membership error"
                className="p-1 rounded-lg hover:bg-[#E11D48]/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <Card className="border border-[#D4E7FA]">
            <CardHeader layout="column" gap="md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-[#E6F2FF] border border-[#D4E7FA] text-[#0284C7] flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </span>
                    <span>Group Membership & Attendance</span>
                  </CardTitle>
                  <p className="text-xs text-[#64748B] mt-1">
                    {userCanInvite
                      ? 'Manage invitations, roles, partial-trip schedules, and active access.'
                      : 'View companion roles, pending invitations, and attendance schedules.'}
                  </p>
                </div>

                {userCanInvite ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isMemberMutating}
                    leftIcon={<UserPlus className="w-4 h-4" />}
                    onClick={() => setIsInviteOpen(true)}
                  >
                    Invite Member
                  </Button>
                ) : (
                  <Badge variant="neutral" size="sm">
                    Member view
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F0F7FF] rounded-xl border border-[#D4E7FA] self-start">
                {(
                  [
                    { id: 'all', label: `All (${trip.members.length})` },
                    { id: 'active', label: `Active (${activeCount})` },
                    { id: 'invited', label: `Pending (${invitedCount})` },
                    { id: 'removed', label: `Removed (${removedCount})` },
                    { id: 'partial', label: `Mid / Early (${partialCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    type="button"
                    key={tab.id}
                    onClick={() => setSelectedMemberTab(tab.id)}
                    className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                      selectedMemberTab === tab.id
                        ? 'bg-[#0B1238] text-white shadow-xs'
                        : 'text-[#334155] hover:text-[#0B1238] hover:bg-white/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent noPadding className="divide-y divide-[#E8F2FC]">
              {filteredMembers.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#64748B]">
                  No members match the selected filter.
                </div>
              ) : (
                filteredMembers.map((member) => {
                  const isCurrentUser = member.userId === currentUserId;
                  const isBusy = busyMemberId === member.id;
                  const allowRoleChange = canChangeMemberRole(actorRole, actorStatus, member);
                  const allowAttendanceEdit = canEditMemberAttendance(
                    actorRole,
                    actorStatus,
                    member,
                    currentUserId,
                  );
                  const allowRemove = canRemoveMember(
                    actorRole,
                    actorStatus,
                    member,
                    currentUserId,
                  );
                  const allowReinstate = canReinstateMember(actorRole, actorStatus, member);

                  const joinStopLabel = member.joinStopId
                    ? stopNameById.get(member.joinStopId)
                    : undefined;
                  const leaveStopLabel = member.leaveStopId
                    ? stopNameById.get(member.leaveStopId)
                    : undefined;

                  const subtitle = isCurrentUser
                    ? currentUserEmail || 'Your verified account'
                    : member.membershipStatus === 'invited' && member.invitedEmail
                    ? `Invited: ${member.invitedEmail}`
                    : member.membershipStatus === 'removed'
                    ? 'Removed from trip access'
                    : 'Active trip member';

                  return (
                    <div
                      key={member.id}
                      className={`p-4 sm:p-5 space-y-3 transition-colors ${
                        member.membershipStatus === 'removed'
                          ? 'bg-[#F8FAFC]/80 opacity-85'
                          : 'hover:bg-[#F6FAFF]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <Avatar
                            name={member.displayName}
                            avatarUrl={member.avatarUrl}
                            size="lg"
                            className="ring-2 ring-[#D4E7FA] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#0B1238] truncate">
                                {member.displayName}
                                {isCurrentUser ? ' (You)' : ''}
                              </span>

                              {member.role === 'owner' && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-[#0B1238] px-2 py-0.5 rounded-md">
                                  <ShieldCheck className="w-3 h-3 text-[#F28C28]" />
                                  Owner
                                </span>
                              )}
                              {member.role === 'admin' && (
                                <Badge variant="navy" size="sm">
                                  Admin
                                </Badge>
                              )}
                              {member.role === 'member' && (
                                <Badge variant="sky" size="sm">
                                  Member
                                </Badge>
                              )}

                              <Badge
                                variant={
                                  member.membershipStatus === 'active'
                                    ? 'green'
                                    : member.membershipStatus === 'invited'
                                    ? 'orange'
                                    : 'red'
                                }
                                size="sm"
                              >
                                {member.membershipStatus}
                              </Badge>
                            </div>

                            <p className="text-xs text-[#64748B] mt-0.5 truncate">{subtitle}</p>

                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              {member.isMidTripJoiner && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309] bg-[#FFF4E8] px-2 py-0.5 rounded-md border border-[#F28C28]/35">
                                  <Plane className="w-3 h-3 text-[#F28C28]" />
                                  <span>
                                    Mid-Trip Join
                                    {joinStopLabel ? ` at ${joinStopLabel}` : ''}
                                    {member.joinDate ? ` (${member.joinDate})` : ''}
                                  </span>
                                </div>
                              )}
                              {member.isEarlyLeaver && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#BE123C] bg-[#FFF1F2] px-2 py-0.5 rounded-md border border-[#FECDD3]">
                                  <AlertCircle className="w-3 h-3 text-[#E11D48]" />
                                  <span>
                                    Early Leave
                                    {leaveStopLabel ? ` at ${leaveStopLabel}` : ''}
                                    {member.leaveDate ? ` (${member.leaveDate})` : ''}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start border-t sm:border-t-0 pt-2 sm:pt-0 border-[#E8F2FC] shrink-0 text-xs">
                          <span className="text-[11px] text-[#64748B]">Attendance Window</span>
                          <span className="font-mono font-semibold text-[#0B1238] mt-0.5 tabular-nums">
                            {member.joinDate ?? trip.startDate} → {member.leaveDate ?? trip.endDate}
                          </span>
                        </div>
                      </div>

                      {(allowRoleChange ||
                        allowAttendanceEdit ||
                        allowRemove ||
                        allowReinstate) && (
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-[#E8F2FC]">
                          {allowRoleChange && (
                            <label className="inline-flex items-center gap-1.5 text-xs text-[#334155] mr-auto">
                              <span className="font-semibold text-[11px] uppercase tracking-wider text-[#0B1238]">
                                Role
                              </span>
                              <select
                                aria-label={`Role for ${member.displayName}`}
                                value={member.role}
                                disabled={isMemberMutating}
                                onChange={(e) =>
                                  void handleRoleSelectChange(
                                    member,
                                    e.target.value as 'admin' | 'member',
                                  )
                                }
                                className="rounded-lg bg-white border border-[#D4E7FA] px-2.5 py-1 text-xs font-semibold text-[#0B1238] focus:outline-none focus:ring-2 focus:ring-[#0284C7] disabled:opacity-50"
                              >
                                <option value="member">Member</option>
                                <option value="admin">Admin</option>
                              </select>
                            </label>
                          )}

                          {allowAttendanceEdit && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isMemberMutating}
                              leftIcon={<Calendar className="w-3.5 h-3.5 text-[#0284C7]" />}
                              onClick={() => setAttendanceTarget(member)}
                            >
                              Attendance
                            </Button>
                          )}

                          {allowRemove && (
                            <Button
                              type="button"
                              variant="danger-ghost"
                              size="sm"
                              disabled={isMemberMutating}
                              isLoading={isBusy}
                              leftIcon={
                                member.membershipStatus === 'invited' ? (
                                  <Trash2 className="w-3.5 h-3.5" />
                                ) : (
                                  <UserMinus className="w-3.5 h-3.5" />
                                )
                              }
                              onClick={() => {
                                setRemoveModalError(null);
                                setRemoveTarget(member);
                              }}
                            >
                              {member.membershipStatus === 'invited' ? 'Cancel Invite' : 'Remove'}
                            </Button>
                          )}

                          {allowReinstate && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isMemberMutating}
                              isLoading={isBusy}
                              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                              onClick={() => {
                                const plan = buildReinstatementAttendanceOptions(
                                  member,
                                  orderedStops,
                                  trip.startDate,
                                  trip.endDate,
                                );
                                setReinstateRepairMode(
                                  plan.canKeepDatesOnly ? 'clear_stops' : 'full_trip',
                                );
                                setReinstateModalError(null);
                                setReinstateTarget(member);
                              }}
                            >
                              Reinstate
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Route Snapshot, Permissions, & Workspace Links */}
        <div className="space-y-6">
          <Card className="border border-[#D4E7FA]">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#FFF4E8] border border-[#F28C28]/30 text-[#F28C28] flex items-center justify-center shrink-0">
                  <MapIcon className="w-4 h-4" />
                </span>
                <span>Itinerary Snapshot</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs text-[#475569] leading-relaxed">
              {actorStatus !== 'active' ? (
                <p>Accept your trip invitation to view stops and transport connections.</p>
              ) : isStopsLoading ? (
                <p>Loading route stops...</p>
              ) : orderedStops.length === 0 ? (
                <p>No route stops added yet. Build your itinerary in the Route Planner.</p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between font-semibold text-[#0B1238]">
                    <span className="tabular-nums">
                      {orderedStops.length} {orderedStops.length === 1 ? 'Stop' : 'Stops'}
                    </span>
                    <span className="text-[#0284C7] tabular-nums">
                      {legsCount} Transport {legsCount === 1 ? 'Leg' : 'Legs'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F6FAFF] border border-[#D4E7FA] text-[#0B1238] font-semibold">
                    {orderedStops[0].name}
                    {orderedStops.length > 1 && (
                      <> → {orderedStops[orderedStops.length - 1].name}</>
                    )}
                  </div>
                </div>
              )}

              <Button
                variant="azure"
                size="sm"
                className="w-full"
                rightIcon={<ArrowRight className="w-4 h-4" />}
                onClick={() => onNavigate('route-planner')}
              >
                Open Route Planner
              </Button>
            </CardContent>
          </Card>

          <Card className="border border-[#D4E7FA]">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#E6F2FF] border border-[#D4E7FA] text-[#0B1238] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <span>Roles & Permissions</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs text-[#475569] leading-relaxed">
              <div className="p-2.5 rounded-xl bg-[#F6FAFF] border border-[#E8F2FC]">
                <strong className="text-[#0B1238]">Owner:</strong> Full trip and route control; can
                invite admins or members, change roles, and remove members (owners cannot be
                removed).
              </div>
              <div className="p-2.5 rounded-xl bg-[#F6FAFF] border border-[#E8F2FC]">
                <strong className="text-[#0B1238]">Admin:</strong> Can manage route stops and legs,
                invite or remove regular members, and update member attendance.
              </div>
              <div className="p-2.5 rounded-xl bg-[#F6FAFF] border border-[#E8F2FC]">
                <strong className="text-[#0B1238]">Member:</strong> Can view active trip members
                and itinerary details. Access rules are enforced by Supabase RLS.
              </div>
            </CardContent>
          </Card>

          <Card className="border border-[#D4E7FA] bg-white">
            <CardHeader>
              <CardTitle className="text-base">Workspace Sections</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate('route-planner')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F6FAFF] border border-[#E8F2FC] hover:bg-[#E6F2FF] hover:border-[#D4E7FA] text-xs font-semibold text-[#0B1238] transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <MapIcon className="w-4 h-4 text-[#0284C7]" />
                  <span>Route Planner</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0284C7]" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F6FAFF] border border-[#E8F2FC] hover:bg-[#E6F2FF] hover:border-[#D4E7FA] text-xs font-semibold text-[#0B1238] transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Receipt className="w-4 h-4 text-[#F28C28]" />
                  <span>Shared Expenses &amp; Splits</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0284C7]" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('live-balances')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-[#F6FAFF] border border-[#E8F2FC] hover:bg-[#E6F2FF] hover:border-[#D4E7FA] text-xs font-semibold text-[#0B1238] transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Wallet className="w-4 h-4 text-[#0D9488]" />
                  <span>Live Balances & Settlements (Upcoming)</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0284C7]" />
              </button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Member Management Modals */}
      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        trip={trip}
        stops={orderedStops}
        allowedRoles={allowedInviteRoles}
        currentUserEmail={currentUserEmail}
        onInvite={handleInviteSubmit}
      />

      <EditMemberAttendanceModal
        isOpen={Boolean(attendanceTarget)}
        onClose={() => setAttendanceTarget(null)}
        trip={trip}
        member={attendanceTarget}
        stops={orderedStops}
        onSaveAttendance={handleAttendanceSave}
      />

      <ConfirmActionModal
        isOpen={Boolean(removeTarget)}
        onClose={() => {
          setRemoveTarget(null);
          setRemoveModalError(null);
        }}
        onConfirm={handleConfirmRemove}
        title={
          removeTarget?.membershipStatus === 'invited'
            ? 'Cancel Pending Invitation?'
            : 'Remove Trip Member?'
        }
        description={
          removeTarget?.membershipStatus === 'invited'
            ? `Cancel the invitation for ${removeTarget.displayName}?`
            : `Remove ${removeTarget?.displayName ?? 'this member'} from active trip access?`
        }
        details={
          removeTarget && (
            <div className="p-3 rounded-xl bg-[#F6FAFF] border border-[#D4E7FA] text-xs text-[#334155] space-y-1">
              {removeTarget.membershipStatus === 'invited' ? (
                <p>
                  This deletes the pending invitation for{' '}
                  <strong className="text-[#0B1238]">
                    {removeTarget.invitedEmail ?? removeTarget.displayName}
                  </strong>
                  . You can create a new invitation later if needed.
                </p>
              ) : (
                <p>
                  Their membership status will change to{' '}
                  <strong className="text-[#0B1238]">removed</strong>, immediately revoking trip
                  access via Supabase RLS while preserving past ledger history. They cannot rejoin
                  with old invites unless reinstated.
                </p>
              )}
            </div>
          )
        }
        confirmLabel={
          removeTarget?.membershipStatus === 'invited' ? 'Cancel Invitation' : 'Remove Member'
        }
        confirmVariant="danger"
        isConfirming={Boolean(removeTarget && busyMemberId === removeTarget.id)}
        error={removeModalError}
      />

      <ConfirmActionModal
        isOpen={Boolean(reinstateTarget)}
        onClose={() => {
          setReinstateTarget(null);
          setReinstateModalError(null);
        }}
        onConfirm={handleConfirmReinstate}
        title="Reinstate Trip Member?"
        description={`Restore ${reinstateTarget?.displayName ?? 'this member'} to ${
          reinstateTarget?.userId ? 'active access' : 'pending invitation status'
        } on ${trip.title}?`}
        details={
          reinstateTarget && (
            <div className="space-y-3 text-xs">
              {reinstatePlan?.conflict ? (
                <div className="p-3 rounded-xl bg-[#FFF4E8] border border-[#F28C28]/40 text-[#92400E] space-y-2.5">
                  <p className="font-bold text-[#B45309]">
                    Stored Attendance Requires Repair Before Reinstating
                  </p>
                  <p className="text-[#92400E] leading-relaxed">{reinstatePlan.conflict}</p>
                  <div className="space-y-1.5 pt-1">
                    {reinstatePlan.canKeepDatesOnly && (
                      <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg bg-white border border-[#F28C28]/35">
                        <input
                          type="radio"
                          name="reinstate-repair-mode"
                          checked={effectiveRepairMode === 'clear_stops'}
                          onChange={() => setReinstateRepairMode('clear_stops')}
                          className="mt-0.5 accent-[#0B1238]"
                        />
                        <span>
                          <strong className="text-[#0B1238]">
                            Clear stop links & keep date bounds
                          </strong>{' '}
                          ({reinstateTarget.joinDate ?? 'open start'} →{' '}
                          {reinstateTarget.leaveDate ?? 'open end'})
                        </span>
                      </label>
                    )}
                    <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg bg-white border border-[#F28C28]/35">
                      <input
                        type="radio"
                        name="reinstate-repair-mode"
                        checked={effectiveRepairMode === 'full_trip'}
                        onChange={() => setReinstateRepairMode('full_trip')}
                        className="mt-0.5 accent-[#0B1238]"
                      />
                      <span>
                        <strong className="text-[#0B1238]">Reset to Full Trip window</strong> (
                        {trip.startDate} → {trip.endDate}, no stop links)
                      </span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#F6FAFF] border border-[#D4E7FA] text-[#334155] space-y-1">
                  <p>
                    Reinstating restores their trip membership as{' '}
                    <strong className="capitalize text-[#0B1238]">{reinstateTarget.role}</strong>{' '}
                    with their existing attendance window intact.
                  </p>
                </div>
              )}
            </div>
          )
        }
        confirmLabel={
          reinstatePlan?.conflict ? 'Repair Attendance & Reinstate' : 'Reinstate Member'
        }
        confirmVariant="primary"
        isConfirming={Boolean(reinstateTarget && busyMemberId === reinstateTarget.id)}
        error={reinstateModalError}
      />
    </div>
  );
};
