import { isValidIsoDate, sortTripStops } from './routeFormatting.ts';
import type {
  Expense,
  ExpenseParticipant,
  ExpenseWithParticipants,
  MembershipStatus,
  TripMember,
  TripMemberRole,
  TripStop,
} from '../types/trip.ts';

export type ExpenseMemberEligibilityStatus = 'eligible' | 'requires_stop' | 'ineligible';

export interface ExpenseMemberEligibility {
  member: TripMember;
  status: ExpenseMemberEligibilityStatus;
  reason: string | null;
}

export interface TripMembersExpenseEligibilitySummary {
  evaluations: ExpenseMemberEligibility[];
  eligibleMembers: TripMember[];
  requiresStopMembers: ExpenseMemberEligibility[];
  ineligibleMembers: ExpenseMemberEligibility[];
  activePayers: TripMember[];
}

export type HistoricalParticipantIssueKind =
  | 'removed_or_inactive'
  | 'missing_member'
  | 'ineligible_attendance'
  | 'requires_stop';

export interface HistoricalParticipantIssue {
  participant: ExpenseParticipant;
  member: TripMember | null;
  kind: HistoricalParticipantIssueKind;
  status: ExpenseMemberEligibilityStatus;
  reason: string;
}

export interface ExpenseEditRestriction {
  canEdit: boolean;
  reason: string | null;
  nonActiveParticipants: Array<{
    participant: ExpenseParticipant;
    member: TripMember | null;
  }>;
  blockedParticipants: HistoricalParticipantIssue[];
  requiresStopParticipants: HistoricalParticipantIssue[];
  ineligibleParticipants: HistoricalParticipantIssue[];
}

interface StopIndex {
  orderedStops: TripStop[];
  stopById: Map<string, TripStop>;
  oneBasedById: Map<string, number>;
}

function buildStopIndex(stops: TripStop[]): StopIndex {
  const orderedStops = sortTripStops(stops);
  const stopById = new Map<string, TripStop>();
  const oneBasedById = new Map<string, number>();
  orderedStops.forEach((stop, idx) => {
    stopById.set(stop.id, stop);
    oneBasedById.set(stop.id, idx + 1);
  });
  return { orderedStops, stopById, oneBasedById };
}

function getStopLabel(stop: TripStop, oneBasedById: Map<string, number>): string {
  const pos = oneBasedById.get(stop.id);
  return pos !== undefined ? `#${pos} ${stop.name}` : stop.name;
}

function evaluateMemberExpenseEligibilityIndexed(
  member: TripMember,
  expenseDate: string,
  stopId: string | null,
  stopIndex: StopIndex,
): ExpenseMemberEligibility {
  if (!isValidIsoDate(expenseDate)) {
    return {
      member,
      status: 'ineligible',
      reason: 'Enter a valid expense date (YYYY-MM-DD) to check participant eligibility.',
    };
  }

  if (member.membershipStatus !== 'active') {
    return {
      member,
      status: 'ineligible',
      reason:
        member.membershipStatus === 'invited'
          ? 'Pending invite — member must accept the trip invitation before participating in expenses.'
          : 'Removed member cannot participate in new or edited expenses.',
    };
  }

  if (member.joinDate !== null && expenseDate < member.joinDate) {
    return {
      member,
      status: 'ineligible',
      reason: `Joined on ${member.joinDate}, which is after expense date ${expenseDate}.`,
    };
  }

  if (member.leaveDate !== null && expenseDate > member.leaveDate) {
    return {
      member,
      status: 'ineligible',
      reason: `Departed on ${member.leaveDate}, which is before expense date ${expenseDate}.`,
    };
  }

  const { orderedStops, stopById, oneBasedById } = stopIndex;

  const joinStop = member.joinStopId ? stopById.get(member.joinStopId) ?? null : null;
  if (member.joinStopId && !joinStop) {
    return {
      member,
      status: 'ineligible',
      reason: 'Assigned join stop does not belong to this trip.',
    };
  }

  const leaveStop = member.leaveStopId ? stopById.get(member.leaveStopId) ?? null : null;
  if (member.leaveStopId && !leaveStop) {
    return {
      member,
      status: 'ineligible',
      reason: 'Assigned leave stop does not belong to this trip.',
    };
  }

  if (joinStop && leaveStop && leaveStop.stopOrder < joinStop.stopOrder) {
    return {
      member,
      status: 'ineligible',
      reason: `Attendance window is invalid (${getStopLabel(leaveStop, oneBasedById)} precedes ${getStopLabel(joinStop, oneBasedById)}).`,
    };
  }

  if (stopId !== null) {
    const expenseStop = stopById.get(stopId) ?? null;
    if (!expenseStop) {
      return {
        member,
        status: 'ineligible',
        reason: 'Selected itinerary stop does not belong to this trip.',
      };
    }

    if (joinStop && expenseStop.stopOrder < joinStop.stopOrder) {
      return {
        member,
        status: 'ineligible',
        reason: `Joins at ${getStopLabel(joinStop, oneBasedById)}, after selected stop ${getStopLabel(expenseStop, oneBasedById)}.`,
      };
    }

    if (leaveStop && expenseStop.stopOrder > leaveStop.stopOrder) {
      return {
        member,
        status: 'ineligible',
        reason: `Departs at ${getStopLabel(leaveStop, oneBasedById)}, before selected stop ${getStopLabel(expenseStop, oneBasedById)}.`,
      };
    }

    return {
      member,
      status: 'eligible',
      reason: null,
    };
  }

  if (joinStop || leaveStop) {
    if (joinStop && expenseDate < joinStop.arrivalDate) {
      return {
        member,
        status: 'ineligible',
        reason: `Joins at ${getStopLabel(joinStop, oneBasedById)} (arrives ${joinStop.arrivalDate}), after expense date ${expenseDate}.`,
      };
    }

    if (leaveStop && expenseDate > leaveStop.departureDate) {
      return {
        member,
        status: 'ineligible',
        reason: `Departs at ${getStopLabel(leaveStop, oneBasedById)} (leaves ${leaveStop.departureDate}), before expense date ${expenseDate}.`,
      };
    }

    if (joinStop) {
      const overlappingEarlierStop = orderedStops.find(
        (stop) => stop.stopOrder < joinStop.stopOrder && stop.departureDate >= expenseDate,
      );
      if (overlappingEarlierStop) {
        return {
          member,
          status: 'requires_stop',
          reason: `Select an itinerary stop: ${expenseDate} overlaps earlier stop ${getStopLabel(overlappingEarlierStop, oneBasedById)} before ${member.displayName}'s join stop (${getStopLabel(joinStop, oneBasedById)}).`,
        };
      }
    }

    if (leaveStop) {
      const overlappingLaterStop = orderedStops.find(
        (stop) => stop.stopOrder > leaveStop.stopOrder && stop.arrivalDate <= expenseDate,
      );
      if (overlappingLaterStop) {
        return {
          member,
          status: 'requires_stop',
          reason: `Select an itinerary stop: ${expenseDate} overlaps later stop ${getStopLabel(overlappingLaterStop, oneBasedById)} after ${member.displayName}'s leave stop (${getStopLabel(leaveStop, oneBasedById)}).`,
        };
      }
    }
  }

  return {
    member,
    status: 'eligible',
    reason: null,
  };
}

export function evaluateMemberExpenseEligibility(
  member: TripMember,
  expenseDate: string,
  stopId: string | null,
  stops: TripStop[],
): ExpenseMemberEligibility {
  return evaluateMemberExpenseEligibilityIndexed(member, expenseDate, stopId, buildStopIndex(stops));
}

export function evaluateTripMembersExpenseEligibility(
  members: TripMember[],
  expenseDate: string,
  stopId: string | null,
  stops: TripStop[],
): TripMembersExpenseEligibilitySummary {
  const stopIndex = buildStopIndex(stops);
  const evaluations = members.map((member) =>
    evaluateMemberExpenseEligibilityIndexed(member, expenseDate, stopId, stopIndex),
  );
  const eligibleMembers: TripMember[] = [];
  const requiresStopMembers: ExpenseMemberEligibility[] = [];
  const ineligibleMembers: ExpenseMemberEligibility[] = [];

  for (const item of evaluations) {
    if (item.status === 'eligible') {
      eligibleMembers.push(item.member);
    } else if (item.status === 'requires_stop') {
      requiresStopMembers.push(item);
    } else {
      ineligibleMembers.push(item);
    }
  }

  const activePayers = members.filter((member) => member.membershipStatus === 'active');

  return {
    evaluations,
    eligibleMembers,
    requiresStopMembers,
    ineligibleMembers,
    activePayers,
  };
}

export function getExpenseEditRestriction(
  expense: ExpenseWithParticipants,
  members: TripMember[],
  stops: TripStop[] = [],
  options?: { allowActiveAdminOverride?: boolean },
): ExpenseEditRestriction {
  const allowActiveAdminOverride = Boolean(options?.allowActiveAdminOverride);
  const memberById = new Map<string, TripMember>(members.map((member) => [member.id, member]));
  const stopIndex = buildStopIndex(stops);
  const nonActiveParticipants: ExpenseEditRestriction['nonActiveParticipants'] = [];
  const blockedParticipants: HistoricalParticipantIssue[] = [];
  const requiresStopParticipants: HistoricalParticipantIssue[] = [];
  const ineligibleParticipants: HistoricalParticipantIssue[] = [];

  for (const participant of expense.participants) {
    const member = memberById.get(participant.memberId) ?? null;

    if (!member) {
      nonActiveParticipants.push({ participant, member: null });
      const issue: HistoricalParticipantIssue = {
        participant,
        member: null,
        kind: 'missing_member',
        status: 'ineligible',
        reason: 'Former member record is no longer present on this trip.',
      };
      blockedParticipants.push(issue);
      ineligibleParticipants.push(issue);
      continue;
    }

    if (member.membershipStatus !== 'active') {
      nonActiveParticipants.push({ participant, member });
      const evalResult = evaluateMemberExpenseEligibilityIndexed(
        member,
        expense.expenseDate,
        expense.stopId,
        stopIndex,
      );
      const issue: HistoricalParticipantIssue = {
        participant,
        member,
        kind: 'removed_or_inactive',
        status: 'ineligible',
        reason: evalResult.reason ?? 'Member is no longer active on this trip.',
      };
      blockedParticipants.push(issue);
      ineligibleParticipants.push(issue);
      continue;
    }

    if (allowActiveAdminOverride) {
      continue;
    }

    const evalResult = evaluateMemberExpenseEligibilityIndexed(
      member,
      expense.expenseDate,
      expense.stopId,
      stopIndex,
    );

    if (evalResult.status === 'requires_stop') {
      const issue: HistoricalParticipantIssue = {
        participant,
        member,
        kind: 'requires_stop',
        status: 'requires_stop',
        reason: evalResult.reason ?? 'An explicit itinerary stop is now required for this date.',
      };
      blockedParticipants.push(issue);
      requiresStopParticipants.push(issue);
    } else if (evalResult.status === 'ineligible') {
      const issue: HistoricalParticipantIssue = {
        participant,
        member,
        kind: 'ineligible_attendance',
        status: 'ineligible',
        reason: evalResult.reason ?? 'Attendance dates or stops no longer cover this expense.',
      };
      blockedParticipants.push(issue);
      ineligibleParticipants.push(issue);
    }
  }

  if (blockedParticipants.length === 0) {
    return {
      canEdit: true,
      reason: null,
      nonActiveParticipants: [],
      blockedParticipants: [],
      requiresStopParticipants: [],
      ineligibleParticipants: [],
    };
  }

  const names = blockedParticipants
    .map(({ member }) => (member ? member.displayName : 'a former member'))
    .join(', ');

  return {
    canEdit: false,
    reason: `Editing is locked to preserve historical shares for ${names}. Their current membership, attendance window, or route stop state no longer satisfies validation rules for this expense's date/stop, so modifying the expense would risk dropping historical participants or altering their shares.`,
    nonActiveParticipants,
    blockedParticipants,
    requiresStopParticipants,
    ineligibleParticipants,
  };
}

export function canCreateExpense(actorStatus: MembershipStatus | null): boolean {
  return actorStatus === 'active';
}

export function canManageExpenseRecord(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
  currentUserId: string,
  currentMemberId: string | null,
  expense: Expense,
): boolean {
  if (actorStatus !== 'active') {
    return false;
  }
  if (actorRole === 'owner' || actorRole === 'admin') {
    return true;
  }
  if (expense.createdBy !== null && expense.createdBy === currentUserId) {
    return true;
  }
  if (currentMemberId !== null && expense.paidByMemberId === currentMemberId) {
    return true;
  }
  return false;
}

export function canChangeExpensePayer(
  actorRole: TripMemberRole | null,
  actorStatus: MembershipStatus | null,
  currentUserId: string,
  expense: Expense,
): boolean {
  if (actorStatus !== 'active') {
    return false;
  }
  if (actorRole === 'owner' || actorRole === 'admin') {
    return true;
  }
  return expense.createdBy !== null && expense.createdBy === currentUserId;
}

export function formatLocalDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDefaultExpenseDateForTrip(
  startDate: string,
  endDate: string,
  now: Date = new Date(),
): string {
  const localToday = formatLocalDateIso(now);
  if (localToday >= startDate && localToday <= endDate) {
    return localToday;
  }
  return startDate;
}

export function isValidReceiptUrl(url: string | null | undefined): boolean {
  const trimmed = url?.trim() ?? '';
  if (!trimmed) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
