import type {
  MembershipStatus,
  TripMember,
  TripMemberRole,
  TripStop,
  UpdateMemberAttendanceInput,
} from '../types/trip';

const EMAIL_LOCAL_PART_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_LABEL_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const ALPHA_TLD_PATTERN = /^[A-Za-z]{2,63}$/;
const PUNYCODE_TLD_PATTERN = /^xn--[A-Za-z0-9](?:[A-Za-z0-9-]{0,57}[A-Za-z0-9])?$/i;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254 || /\s/.test(trimmed)) {
    return false;
  }

  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex !== trimmed.lastIndexOf('@')) {
    return false;
  }

  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !EMAIL_LOCAL_PART_PATTERN.test(localPart)
  ) {
    return false;
  }

  if (
    !domainPart ||
    domainPart.length > 253 ||
    domainPart.startsWith('.') ||
    domainPart.endsWith('.') ||
    domainPart.includes('..')
  ) {
    return false;
  }

  const labels = domainPart.split('.');
  if (labels.length < 2) {
    return false;
  }

  if (!labels.every((label) => DOMAIN_LABEL_PATTERN.test(label))) {
    return false;
  }

  const tld = labels[labels.length - 1];
  return ALPHA_TLD_PATTERN.test(tld) || PUNYCODE_TLD_PATTERN.test(tld);
}

export function validateIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function validateAttendanceWindow(
  input: UpdateMemberAttendanceInput,
  stops: TripStop[],
): string | null {
  if (input.joinDate !== null && !validateIsoDate(input.joinDate)) {
    return 'Join date must be a valid calendar date (YYYY-MM-DD).';
  }

  if (input.leaveDate !== null && !validateIsoDate(input.leaveDate)) {
    return 'Leave date must be a valid calendar date (YYYY-MM-DD).';
  }

  if (input.joinDate !== null && input.leaveDate !== null && input.leaveDate < input.joinDate) {
    return 'Leave date cannot be earlier than join date.';
  }

  const orderedStops = [...stops].sort(
    (a, b) => a.stopOrder - b.stopOrder || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  const joinIndex = input.joinStopId
    ? orderedStops.findIndex((stop) => stop.id === input.joinStopId)
    : -1;
  const joinStop = joinIndex >= 0 ? orderedStops[joinIndex] : null;
  if (input.joinStopId && !joinStop) {
    return 'Selected join stop does not belong to this trip.';
  }

  const leaveIndex = input.leaveStopId
    ? orderedStops.findIndex((stop) => stop.id === input.leaveStopId)
    : -1;
  const leaveStop = leaveIndex >= 0 ? orderedStops[leaveIndex] : null;
  if (input.leaveStopId && !leaveStop) {
    return 'Selected leave stop does not belong to this trip.';
  }

  if (joinStop && leaveStop && leaveIndex < joinIndex) {
    return `Leave stop (${leaveStop.name}) cannot come before join stop (${joinStop.name}) in the itinerary.`;
  }

  if (joinStop && input.leaveDate !== null && input.leaveDate < joinStop.arrivalDate) {
    return `Leave date (${input.leaveDate}) cannot precede the arrival date of join stop ${joinStop.name} (${joinStop.arrivalDate}).`;
  }

  if (joinStop && input.joinDate !== null && input.joinDate > joinStop.departureDate) {
    return `Join date (${input.joinDate}) cannot be after the departure date of join stop ${joinStop.name} (${joinStop.departureDate}).`;
  }

  if (leaveStop && input.joinDate !== null && input.joinDate > leaveStop.departureDate) {
    return `Join date (${input.joinDate}) cannot be after the departure date of leave stop ${leaveStop.name} (${leaveStop.departureDate}).`;
  }

  if (leaveStop && input.leaveDate !== null && input.leaveDate < leaveStop.arrivalDate) {
    return `Leave date (${input.leaveDate}) cannot precede the arrival date of leave stop ${leaveStop.name} (${leaveStop.arrivalDate}).`;
  }

  return null;
}

export interface StopDateConflict {
  member: TripMember;
  reason: string;
}

export function findStopDateConflictsWithMembers(
  stopId: string,
  nextArrivalDate: string,
  nextDepartureDate: string,
  members: TripMember[],
): StopDateConflict[] {
  if (
    !validateIsoDate(nextArrivalDate) ||
    !validateIsoDate(nextDepartureDate) ||
    nextDepartureDate < nextArrivalDate
  ) {
    return [];
  }

  const conflicts: StopDateConflict[] = [];

  for (const member of members) {
    if (member.membershipStatus === 'removed') {
      continue;
    }

    const reasons: string[] = [];

    if (member.joinStopId === stopId) {
      if (member.leaveDate !== null && member.leaveDate < nextArrivalDate) {
        reasons.push(`leave date (${member.leaveDate}) would precede arrival (${nextArrivalDate})`);
      }
      if (member.joinDate !== null && member.joinDate > nextDepartureDate) {
        reasons.push(`join date (${member.joinDate}) would fall after departure (${nextDepartureDate})`);
      }
    }

    if (member.leaveStopId === stopId) {
      if (member.joinDate !== null && member.joinDate > nextDepartureDate) {
        reasons.push(`join date (${member.joinDate}) would fall after departure (${nextDepartureDate})`);
      }
      if (member.leaveDate !== null && member.leaveDate < nextArrivalDate) {
        reasons.push(`leave date (${member.leaveDate}) would precede arrival (${nextArrivalDate})`);
      }
    }

    if (reasons.length > 0) {
      conflicts.push({
        member,
        reason: `${member.displayName}: ${reasons.join('; ')}`,
      });
    }
  }

  return conflicts;
}

export interface ReinstatementAttendancePlan {
  conflict: string | null;
  canKeepDatesOnly: boolean;
  clearStopsPayload: UpdateMemberAttendanceInput;
  fullTripPayload: UpdateMemberAttendanceInput;
}

export function buildReinstatementAttendanceOptions(
  member: TripMember,
  stops: TripStop[],
  tripStartDate: string,
  tripEndDate: string,
): ReinstatementAttendancePlan {
  const currentPayload: UpdateMemberAttendanceInput = {
    joinDate: member.joinDate,
    leaveDate: member.leaveDate,
    joinStopId: member.joinStopId,
    leaveStopId: member.leaveStopId,
  };

  const clearStopsPayload: UpdateMemberAttendanceInput = {
    joinDate: member.joinDate,
    leaveDate: member.leaveDate,
    joinStopId: null,
    leaveStopId: null,
  };

  const fullTripPayload: UpdateMemberAttendanceInput = {
    joinDate: tripStartDate,
    leaveDate: tripEndDate,
    joinStopId: null,
    leaveStopId: null,
  };

  const conflict = validateAttendanceWindow(currentPayload, stops);
  const hadStopLinks = Boolean(member.joinStopId || member.leaveStopId);
  const canKeepDatesOnly =
    hadStopLinks && validateAttendanceWindow(clearStopsPayload, stops) === null;

  return {
    conflict,
    canKeepDatesOnly,
    clearStopsPayload,
    fullTripPayload,
  };
}

export interface TripMemberSummary {
  activeMembers: TripMember[];
  invitedMembers: TripMember[];
  removedMembers: TripMember[];
  activeCount: number;
  invitedCount: number;
  removedCount: number;
  activePartialCount: number;
}

export function summarizeTripMembers(members: TripMember[]): TripMemberSummary {
  const activeMembers = members.filter((member) => member.membershipStatus === 'active');
  const invitedMembers = members.filter((member) => member.membershipStatus === 'invited');
  const removedMembers = members.filter((member) => member.membershipStatus === 'removed');
  const activePartialCount = activeMembers.filter(
    (member) => member.isMidTripJoiner || member.isEarlyLeaver,
  ).length;

  return {
    activeMembers,
    invitedMembers,
    removedMembers,
    activeCount: activeMembers.length,
    invitedCount: invitedMembers.length,
    removedCount: removedMembers.length,
    activePartialCount,
  };
}

export function canInviteMembers(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
): boolean {
  return actorStatus === 'active' && (actorRole === 'owner' || actorRole === 'admin');
}

export function getAllowedInviteRoles(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null = 'active',
): Array<'admin' | 'member'> {
  if (actorStatus !== 'active') {
    return [];
  }
  if (actorRole === 'owner') {
    return ['member', 'admin'];
  }
  if (actorRole === 'admin') {
    return ['member'];
  }
  return [];
}

export function canChangeMemberRole(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
  target: TripMember,
): boolean {
  if (actorStatus !== 'active' || actorRole !== 'owner') {
    return false;
  }
  if (target.role === 'owner' || target.membershipStatus === 'removed') {
    return false;
  }
  return true;
}

export function canRemoveMember(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
  target: TripMember,
  currentUserId: string,
): boolean {
  if (actorStatus !== 'active') {
    return false;
  }
  if (target.role === 'owner' || target.membershipStatus === 'removed') {
    return false;
  }
  if (target.userId && target.userId === currentUserId) {
    return false;
  }
  if (actorRole === 'owner') {
    return true;
  }
  if (actorRole === 'admin') {
    return target.role === 'member';
  }
  return false;
}

export function canReinstateMember(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
  target: TripMember,
): boolean {
  if (actorStatus !== 'active' || target.membershipStatus !== 'removed' || target.role === 'owner') {
    return false;
  }
  if (!target.userId && !target.invitedEmail) {
    return false;
  }
  if (actorRole === 'owner') {
    return true;
  }
  if (actorRole === 'admin') {
    return target.role === 'member';
  }
  return false;
}

export function canEditMemberAttendance(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
  target: TripMember,
  currentUserId: string,
): boolean {
  if (actorStatus !== 'active' || target.membershipStatus === 'removed') {
    return false;
  }
  if (actorRole === 'owner') {
    return true;
  }
  if (actorRole === 'admin') {
    return target.role === 'member' || target.userId === currentUserId;
  }
  return false;
}

export function canManageRoute(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
): boolean {
  return actorStatus === 'active' && (actorRole === 'owner' || actorRole === 'admin');
}
