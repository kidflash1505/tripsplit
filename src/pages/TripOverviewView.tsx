import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Map as MapIcon,
  MapPin,
  Pencil,
  Plane,
  Receipt,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { InviteShareModal } from '../components/modals/InviteShareModal';
import { EditMemberAttendanceModal } from '../components/modals/EditMemberAttendanceModal';
import { ConfirmActionModal } from '../components/modals/ConfirmActionModal';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { DestinationImage } from '../components/ui/DestinationImage';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { Input } from '../components/ui/Input';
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
import { isValidIsoDate, sortTripStops } from '../lib/routeFormatting';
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
  onOpenEditTrip?: (trip: Trip) => void;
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
  onLeaveTrip?: (leaveDate?: string | null) => Promise<void>;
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
  onOpenEditTrip,
  onInviteMember,
  onAcceptInvite,
  onChangeMemberRole,
  onUpdateMemberAttendance,
  onRemoveMember,
  onReinstateMember,
  onLeaveTrip,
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
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveDateInput, setLeaveDateInput] = useState('');
  const [leaveModalError, setLeaveModalError] = useState<string | null>(null);
  const [isLeavingTrip, setIsLeavingTrip] = useState(false);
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
    setIsLeaveModalOpen(false);
    setLeaveDateInput('');
    setLeaveModalError(null);
    setIsLeavingTrip(false);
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
  const userCanEditTrip =
    actorStatus === 'active' && (actorRole === 'owner' || actorRole === 'admin');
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
      `Invitation created for ${input.displayName} (${input.invitedEmail}). Ask them to sign in with their verified email address—or share an invite code link instead.`,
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

  const handleConfirmLeaveTrip = async () => {
    if (!onLeaveTrip) return;
    setLeaveModalError(null);
    setMemberError(null);
    setMemberSuccess(null);

    const trimmedLeave = leaveDateInput.trim();
    if (trimmedLeave && !isValidIsoDate(trimmedLeave)) {
      setLeaveModalError('Leave date must be a valid YYYY-MM-DD calendar date.');
      return;
    }

    setIsLeavingTrip(true);
    try {
      await onLeaveTrip(trimmedLeave || null);
      setIsLeaveModalOpen(false);
    } catch (err) {
      setLeaveModalError(
        err instanceof Error ? err.message : 'Unable to leave this trip right now.',
      );
    } finally {
      setIsLeavingTrip(false);
    }
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Full-Bleed Photographic Destination Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl hero-gradient text-white shadow-lg border border-border-main">
        <DestinationImage
          coverImageUrl={trip.coverImageUrl}
          destination={trip.destination}
          title={trip.title}
          fallbackEmoji={trip.emoji}
          priority
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/35 pointer-events-none" />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 min-h-[220px]">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bg-white/15 text-3xl flex items-center justify-center shrink-0 border border-white/25 backdrop-blur-md shadow-inner">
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
                  <Badge variant="accent" size="sm">
                    Pending Invite
                  </Badge>
                )}
                <span className="text-xs text-white/90 flex items-center gap-1.5 font-mono tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#F4A261]" />
                  <span>
                    {trip.startDate} — {trip.endDate}
                  </span>
                </span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl text-white tracking-tight break-words">
                {trip.title}
              </h2>
              <p className="text-xs sm:text-sm text-white/90 mt-1 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#F4A261] shrink-0" />
                <span>
                  {trip.origin.trim()
                    ? `${trip.origin.trim()} → ${trip.destination}`
                    : trip.destination}
                </span>
              </p>
              {trip.description && (
                <p className="text-xs sm:text-sm text-white/80 mt-2 leading-relaxed max-w-2xl">
                  {trip.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {userCanEditTrip && onOpenEditTrip && (
              <Button
                type="button"
                variant="hero"
                size="sm"
                leftIcon={<Pencil className="w-4 h-4" />}
                onClick={() => onOpenEditTrip(trip)}
              >
                Edit Trip
              </Button>
            )}
            {actorStatus === 'active' && (
              <Button
                type="button"
                variant="hero"
                size="sm"
                leftIcon={<MapIcon className="w-4 h-4" />}
                onClick={() => onNavigate('route-planner')}
              >
                Route Planner ({orderedStops.length})
              </Button>
            )}
            {userCanEditTrip && (
              <Button
                type="button"
                variant="hero"
                size="sm"
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
                onClick={() => onNavigate('analytics-settlement')}
              >
                Settle &amp; Close
              </Button>
            )}
            {actorStatus === 'active' && actorRole !== 'owner' && onLeaveTrip && (
              <Button
                type="button"
                variant="hero"
                size="sm"
                disabled={isMemberMutating || isLeavingTrip}
                leftIcon={<UserMinus className="w-4 h-4" />}
                onClick={() => {
                  setLeaveDateInput('');
                  setLeaveModalError(null);
                  setIsLeaveModalOpen(true);
                }}
              >
                Leave Trip
              </Button>
            )}
            {userCanInvite && (
              <Button
                type="button"
                variant="accent"
                size="sm"
                disabled={isMemberMutating}
                leftIcon={<Share2 className="w-4 h-4" />}
                onClick={() => setIsInviteOpen(true)}
              >
                Invite Friends
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Pending Invite Acceptance Card */}
      {actorStatus === 'invited' && (
        <div className="rounded-2xl bg-warning-bg/70 border border-warning-border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="orange" size="sm">
                Action Required
              </Badge>
              <span className="text-xs font-semibold text-ink capitalize">
                Invited Role: {actorRole ?? 'member'}
              </span>
            </div>
            <h3 className="font-display text-lg text-ink">
              Accept your invitation to join {trip.title}
            </h3>
            <p className="text-xs text-ink-secondary">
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

      {/* Flat Overview Ribbon */}
      <div className="bg-surface rounded-2xl border border-border-main shadow-[var(--shadow-card)] grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border-soft">
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Planned Budget
            </span>
            <Wallet className="w-4 h-4 text-positive shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1.5 font-mono tabular-nums truncate">
            {formatMinorUnits(trip.totalBudgetMinor, trip.currency)}
          </p>
          <span className="text-xs text-ink-muted">Single currency ({trip.currency})</span>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Trip Duration
            </span>
            <Calendar className="w-4 h-4 text-brand shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {tripDays} {tripDays === 1 ? 'Day' : 'Days'}
          </p>
          <span className="text-xs text-ink-muted font-mono tabular-nums">
            {trip.startDate}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Your Role
            </span>
            <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1.5 capitalize">
            {actorRole ?? 'Member'}
          </p>
          <span className="text-xs text-ink-muted capitalize">
            Status: {actorStatus ?? 'active'}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Travel Circle
            </span>
            <Users className="w-4 h-4 text-accent shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {activeCount} Active
          </p>
          <span className="text-xs text-ink-muted">
            {invitedCount} pending · {removedCount} removed
          </span>
        </div>
      </div>

      {/* Main Grid: Group Members & Route/Role Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {memberSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-positive-bg border border-positive-border text-xs text-positive font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{memberSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setMemberSuccess(null)}
                aria-label="Dismiss membership notification"
                className="p-1 rounded-lg hover:bg-positive/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {memberError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-negative-bg border border-negative-border text-xs text-negative font-medium flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{memberError}</span>
              </div>
              <button
                type="button"
                onClick={() => setMemberError(null)}
                aria-label="Dismiss membership error"
                className="p-1 rounded-lg hover:bg-negative/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <Card>
            <CardHeader layout="column" gap="md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-brand-soft border border-brand/20 text-brand flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </span>
                    <span>Group Membership &amp; Attendance</span>
                  </CardTitle>
                  <p className="text-xs text-ink-muted mt-1">
                    {userCanInvite
                      ? 'Share invite links/codes, manage roles, attendance windows, and member access.'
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
                    Invite &amp; Share
                  </Button>
                ) : (
                  <Badge variant="neutral" size="sm">
                    Member view
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-subtle rounded-xl border border-border-main self-start">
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
                        ? 'bg-brand text-brand-fg shadow-xs'
                        : 'text-ink-secondary hover:text-ink hover:bg-surface/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent noPadding className="divide-y divide-border-soft">
              {filteredMembers.length === 0 ? (
                <div className="p-8 text-center text-xs text-ink-muted">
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
                          ? 'bg-subtle/40 opacity-80'
                          : 'hover:bg-subtle/40'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <Avatar
                            name={member.displayName}
                            avatarUrl={member.avatarUrl}
                            size="lg"
                            className="ring-2 ring-border-main shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-ink truncate">
                                {member.displayName}
                                {isCurrentUser ? ' (You)' : ''}
                              </span>

                              {member.role === 'owner' && (
                                <Badge variant="brand" size="sm" icon={<ShieldCheck className="w-3 h-3" />}>
                                  Owner
                                </Badge>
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

                            <p className="text-xs text-ink-muted mt-0.5 truncate">{subtitle}</p>

                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              {member.isMidTripJoiner && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-warning bg-warning-bg px-2 py-0.5 rounded-md border border-warning-border">
                                  <Plane className="w-3 h-3" />
                                  <span>
                                    Mid-Trip Join
                                    {joinStopLabel ? ` at ${joinStopLabel}` : ''}
                                    {member.joinDate ? ` (${member.joinDate})` : ''}
                                  </span>
                                </div>
                              )}
                              {member.isEarlyLeaver && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-negative bg-negative-bg px-2 py-0.5 rounded-md border border-negative-border">
                                  <AlertCircle className="w-3 h-3" />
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

                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start border-t sm:border-t-0 pt-2 sm:pt-0 border-border-soft shrink-0 text-xs">
                          <span className="text-[11px] text-ink-muted">Attendance Window</span>
                          <span className="font-mono font-semibold text-ink mt-0.5 tabular-nums">
                            {member.joinDate ?? trip.startDate} → {member.leaveDate ?? trip.endDate}
                          </span>
                        </div>
                      </div>

                      {(allowRoleChange ||
                        allowAttendanceEdit ||
                        allowRemove ||
                        allowReinstate) && (
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-border-soft">
                          {allowRoleChange && (
                            <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary mr-auto">
                              <span className="font-semibold text-[11px] uppercase tracking-wider text-ink">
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
                                className="rounded-lg bg-surface border border-border-main px-2.5 py-1 text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-50"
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
                              leftIcon={<Calendar className="w-3.5 h-3.5 text-brand" />}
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

        {/* Right Column */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-accent-soft border border-accent/25 text-accent flex items-center justify-center shrink-0">
                  <MapIcon className="w-4 h-4" />
                </span>
                <span>Itinerary Snapshot</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs text-ink-secondary leading-relaxed">
              {actorStatus !== 'active' ? (
                <p>Accept your trip invitation to view stops and transport connections.</p>
              ) : isStopsLoading ? (
                <p>Loading route stops...</p>
              ) : orderedStops.length === 0 ? (
                <p>No route stops added yet. Build your itinerary in the Route Planner.</p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between font-semibold text-ink">
                    <span className="tabular-nums">
                      {orderedStops.length} {orderedStops.length === 1 ? 'Stop' : 'Stops'}
                    </span>
                    <span className="text-brand tabular-nums">
                      {legsCount} Transport {legsCount === 1 ? 'Leg' : 'Legs'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-subtle/70 border border-border-main text-ink font-semibold">
                    {orderedStops[0].name}
                    {orderedStops.length > 1 && (
                      <> → {orderedStops[orderedStops.length - 1].name}</>
                    )}
                  </div>
                </div>
              )}

              <Button
                variant="primary"
                size="sm"
                className="w-full"
                rightIcon={<ArrowRight className="w-4 h-4" />}
                onClick={() => onNavigate('route-planner')}
              >
                Open Route Planner
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-brand-soft border border-brand/25 text-brand flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <span>Roles &amp; Permissions</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs text-ink-secondary leading-relaxed">
              <div className="p-2.5 rounded-xl bg-subtle/60 border border-border-soft">
                <strong className="text-ink">Owner:</strong> Full trip and route control; can create
                invite codes, appoint admins/members, and manage roles.
              </div>
              <div className="p-2.5 rounded-xl bg-subtle/60 border border-border-soft">
                <strong className="text-ink">Admin:</strong> Can manage route stops, generate invite
                codes, invite/remove regular members, and update attendance.
              </div>
              <div className="p-2.5 rounded-xl bg-subtle/60 border border-border-soft">
                <strong className="text-ink">Member:</strong> Can view companions, itinerary details,
                and add shared expenses. Invite codes always grant the Member role.
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Workspace Sections</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate('route-planner')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-subtle/55 border border-border-soft hover:bg-hover-tint/60 text-xs font-semibold text-ink transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <MapIcon className="w-4 h-4 text-brand" />
                  <span>Route Planner</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-brand" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-subtle/55 border border-border-soft hover:bg-hover-tint/60 text-xs font-semibold text-ink transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Receipt className="w-4 h-4 text-accent" />
                  <span>Shared Expenses &amp; Splits</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-brand" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('live-balances')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-subtle/55 border border-border-soft hover:bg-hover-tint/60 text-xs font-semibold text-ink transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Wallet className="w-4 h-4 text-positive" />
                  <span>Live Balances &amp; Settlements</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-brand" />
              </button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Invite Links, Codes & Email Invitations Modal */}
      <InviteShareModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        trip={trip}
        stops={orderedStops}
        allowedRoles={allowedInviteRoles}
        currentUserEmail={currentUserEmail}
        onInviteByEmail={handleInviteSubmit}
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
            <div className="p-3 rounded-xl bg-subtle/60 border border-border-main text-xs text-ink-secondary space-y-1">
              {removeTarget.membershipStatus === 'invited' ? (
                <p>
                  This deletes the pending invitation for{' '}
                  <strong className="text-ink">
                    {removeTarget.invitedEmail ?? removeTarget.displayName}
                  </strong>
                  . You can create a new invitation later if needed.
                </p>
              ) : (
                <p>
                  Their membership status will change to{' '}
                  <strong className="text-ink">removed</strong>, immediately revoking trip access via
                  Supabase RLS while preserving past ledger history. They cannot rejoin with
                  invite codes unless reinstated.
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
                <div className="p-3 rounded-xl bg-warning-bg border border-warning-border text-ink space-y-2.5">
                  <p className="font-bold text-warning">
                    Stored Attendance Requires Repair Before Reinstating
                  </p>
                  <p className="text-ink-secondary leading-relaxed">{reinstatePlan.conflict}</p>
                  <div className="space-y-1.5 pt-1">
                    {reinstatePlan.canKeepDatesOnly && (
                      <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg bg-surface border border-warning-border">
                        <input
                          type="radio"
                          name="reinstate-repair-mode"
                          checked={effectiveRepairMode === 'clear_stops'}
                          onChange={() => setReinstateRepairMode('clear_stops')}
                          className="mt-0.5 accent-[var(--brand-primary)]"
                        />
                        <span>
                          <strong className="text-ink">
                            Clear stop links &amp; keep date bounds
                          </strong>{' '}
                          ({reinstateTarget.joinDate ?? 'open start'} →{' '}
                          {reinstateTarget.leaveDate ?? 'open end'})
                        </span>
                      </label>
                    )}
                    <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg bg-surface border border-warning-border">
                      <input
                        type="radio"
                        name="reinstate-repair-mode"
                        checked={effectiveRepairMode === 'full_trip'}
                        onChange={() => setReinstateRepairMode('full_trip')}
                        className="mt-0.5 accent-[var(--brand-primary)]"
                      />
                      <span>
                        <strong className="text-ink">Reset to Full Trip window</strong> (
                        {trip.startDate} → {trip.endDate}, no stop links)
                      </span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-subtle/60 border border-border-main text-ink-secondary space-y-1">
                  <p>
                    Reinstating restores their trip membership as{' '}
                    <strong className="capitalize text-ink">{reinstateTarget.role}</strong> with
                    their existing attendance window intact.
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

      <ConfirmActionModal
        isOpen={isLeaveModalOpen}
        onClose={() => {
          if (isLeavingTrip) return;
          setIsLeaveModalOpen(false);
          setLeaveModalError(null);
        }}
        onConfirm={handleConfirmLeaveTrip}
        title={`Leave "${trip.title}"?`}
        description="You will be removed from active access and excluded from future trip expenses."
        details={
          <div className="space-y-3 text-xs">
            <p className="text-ink-secondary leading-relaxed">
              Your past payments and historical expense shares remain intact so group balances and
              settlements stay mathematically accurate.
            </p>
            <Input
              label="Leave Date (Optional)"
              type="date"
              value={leaveDateInput}
              onChange={(e) => setLeaveDateInput(e.target.value)}
              disabled={isLeavingTrip}
              helperText={`Optional departure date (${trip.startDate} to ${trip.endDate}). Leave blank to record today's date.`}
            />
          </div>
        }
        confirmLabel="Leave Trip"
        confirmVariant="danger"
        isConfirming={isLeavingTrip}
        error={leaveModalError}
      />
    </div>
  );
};
