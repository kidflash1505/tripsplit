import { parseStrictMinorUnits } from './currency.ts';
import type {
  ExpenseWithParticipants,
  SettlementRecord,
  TripMember,
} from '../types/trip.ts';

export interface MemberBalanceRow {
  member: TripMember;
  paidMinor: bigint;
  consumedMinor: bigint;
  settledOutgoingMinor: bigint;
  settledIncomingMinor: bigint;
  rawNetMinor: bigint;
  netBalanceMinor: bigint;
}

export interface SuggestedTransfer {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: bigint;
  currency: string;
}

export interface DaySpendPoint {
  date: string;
  totalMinor: bigint;
  count: number;
  percentOfMax: number;
}

export interface TripFinancialSummary {
  currency: string;
  totalTripCostMinor: bigint;
  totalConsumedMinor: bigint;
  totalSettledMinor: bigint;
  totalPendingMinor: bigint;
  totalOutstandingMinor: bigint;
  pendingSettlementCount: number;
  settledSettlementCount: number;
  isReconciled: boolean;
  canMarkSettled: boolean;
  memberBalances: MemberBalanceRow[];
  suggestedTransfers: SuggestedTransfer[];
}

function buildFallbackHistoricalMember(
  memberId: string,
  tripId: string,
): TripMember {
  return {
    id: memberId,
    tripId,
    userId: null,
    invitedEmail: null,
    displayName: 'Former Member',
    avatarUrl: null,
    role: 'member',
    membershipStatus: 'removed',
    joinDate: null,
    leaveDate: null,
    joinStopId: null,
    leaveStopId: null,
    joinedAt: null,
    createdAt: '',
    updatedAt: '',
    isMidTripJoiner: false,
    isEarlyLeaver: false,
  };
}

export function simplifyDebts(
  memberBalances: ReadonlyArray<Pick<MemberBalanceRow, 'member' | 'netBalanceMinor'>>,
  currency: string,
): SuggestedTransfer[] {
  const creditors: Array<{ memberId: string; remainingMinor: bigint }> = [];
  const debtors: Array<{ memberId: string; remainingMinor: bigint }> = [];

  for (const row of memberBalances) {
    if (row.netBalanceMinor > 0n) {
      creditors.push({ memberId: row.member.id, remainingMinor: row.netBalanceMinor });
    } else if (row.netBalanceMinor < 0n) {
      debtors.push({ memberId: row.member.id, remainingMinor: -row.netBalanceMinor });
    }
  }

  if (creditors.length === 0 || debtors.length === 0) {
    return [];
  }

  creditors.sort((a, b) => a.memberId.localeCompare(b.memberId));
  debtors.sort((a, b) => a.memberId.localeCompare(b.memberId));

  const transfers: SuggestedTransfer[] = [];

  // Pass 1: Match exact opposing balances first via O(N) amount index to strictly minimize transfer edges.
  const creditorsByAmount = new Map<bigint, Array<{ memberId: string; remainingMinor: bigint }>>();
  for (const creditor of creditors) {
    const bucket = creditorsByAmount.get(creditor.remainingMinor);
    if (bucket) {
      bucket.push(creditor);
    } else {
      creditorsByAmount.set(creditor.remainingMinor, [creditor]);
    }
  }

  for (const debtor of debtors) {
    if (debtor.remainingMinor <= 0n) continue;
    const bucket = creditorsByAmount.get(debtor.remainingMinor);
    const exactCreditor = bucket?.shift();
    if (exactCreditor && exactCreditor.remainingMinor > 0n) {
      const transferAmount = debtor.remainingMinor;
      transfers.push({
        id: `${debtor.memberId}->${exactCreditor.memberId}`,
        fromMemberId: debtor.memberId,
        toMemberId: exactCreditor.memberId,
        amountMinor: transferAmount,
        currency,
      });
      debtor.remainingMinor = 0n;
      exactCreditor.remainingMinor = 0n;
    }
  }

  // Pass 2: Deterministic greedy largest-creditor / largest-debtor matching.
  const remainingDebtors = debtors
    .filter((d) => d.remainingMinor > 0n)
    .sort((a, b) => {
      if (a.remainingMinor === b.remainingMinor) {
        return a.memberId.localeCompare(b.memberId);
      }
      return a.remainingMinor > b.remainingMinor ? -1 : 1;
    });

  const remainingCreditors = creditors
    .filter((c) => c.remainingMinor > 0n)
    .sort((a, b) => {
      if (a.remainingMinor === b.remainingMinor) {
        return a.memberId.localeCompare(b.memberId);
      }
      return a.remainingMinor > b.remainingMinor ? -1 : 1;
    });

  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < remainingDebtors.length && creditorIndex < remainingCreditors.length) {
    const debtor = remainingDebtors[debtorIndex];
    const creditor = remainingCreditors[creditorIndex];

    if (debtor.remainingMinor <= 0n) {
      debtorIndex += 1;
      continue;
    }
    if (creditor.remainingMinor <= 0n) {
      creditorIndex += 1;
      continue;
    }

    const transferAmount =
      debtor.remainingMinor < creditor.remainingMinor
        ? debtor.remainingMinor
        : creditor.remainingMinor;

    transfers.push({
      id: `${debtor.memberId}->${creditor.memberId}`,
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountMinor: transferAmount,
      currency,
    });

    debtor.remainingMinor -= transferAmount;
    creditor.remainingMinor -= transferAmount;

    if (debtor.remainingMinor === 0n) {
      debtorIndex += 1;
    }
    if (creditor.remainingMinor === 0n) {
      creditorIndex += 1;
    }
  }

  return transfers;
}

export function computeTripFinancialSummary(
  members: ReadonlyArray<TripMember>,
  expenses: ReadonlyArray<ExpenseWithParticipants>,
  settlements: ReadonlyArray<SettlementRecord>,
  currency: string,
): TripFinancialSummary {
  const tripId = members[0]?.tripId ?? expenses[0]?.tripId ?? '';
  const memberById = new Map<string, TripMember>();
  for (const member of members) {
    memberById.set(member.id, member);
  }

  const paidByMember = new Map<string, bigint>();
  const consumedByMember = new Map<string, bigint>();
  const outgoingSettledByMember = new Map<string, bigint>();
  const incomingSettledByMember = new Map<string, bigint>();
  const involvedFinancialMemberIds = new Set<string>();

  let totalTripCostMinor = 0n;
  let totalConsumedMinor = 0n;

  for (const expense of expenses) {
    const expenseAmountMinor = BigInt(
      parseStrictMinorUnits(expense.amountMinor, {
        allowNegative: false,
        allowZero: false,
        fieldLabel: `Expense "${expense.title}" amount`,
      }),
    );

    totalTripCostMinor += expenseAmountMinor;
    involvedFinancialMemberIds.add(expense.paidByMemberId);
    paidByMember.set(
      expense.paidByMemberId,
      (paidByMember.get(expense.paidByMemberId) ?? 0n) + expenseAmountMinor,
    );

    for (const participant of expense.participants) {
      const shareMinor = BigInt(
        parseStrictMinorUnits(participant.shareMinor, {
          allowNegative: false,
          allowZero: true,
          fieldLabel: `Expense "${expense.title}" participant share`,
        }),
      );
      totalConsumedMinor += shareMinor;
      involvedFinancialMemberIds.add(participant.memberId);
      consumedByMember.set(
        participant.memberId,
        (consumedByMember.get(participant.memberId) ?? 0n) + shareMinor,
      );
    }
  }

  let totalSettledMinor = 0n;
  let totalPendingMinor = 0n;
  let settledSettlementCount = 0;
  let pendingSettlementCount = 0;

  for (const settlement of settlements) {
    const amountMinor = BigInt(
      parseStrictMinorUnits(settlement.amountMinor, {
        allowNegative: false,
        allowZero: false,
        fieldLabel: 'Settlement amount',
      }),
    );

    if (settlement.status === 'settled') {
      totalSettledMinor += amountMinor;
      settledSettlementCount += 1;
      involvedFinancialMemberIds.add(settlement.fromMemberId);
      involvedFinancialMemberIds.add(settlement.toMemberId);
      outgoingSettledByMember.set(
        settlement.fromMemberId,
        (outgoingSettledByMember.get(settlement.fromMemberId) ?? 0n) + amountMinor,
      );
      incomingSettledByMember.set(
        settlement.toMemberId,
        (incomingSettledByMember.get(settlement.toMemberId) ?? 0n) + amountMinor,
      );
    } else if (settlement.status === 'pending') {
      totalPendingMinor += amountMinor;
      pendingSettlementCount += 1;
    }
  }

  // Show all active members plus any removed/invited members with actual financial activity.
  const orderedMembers: TripMember[] = [];
  const seenIds = new Set<string>();

  for (const member of members) {
    if (member.membershipStatus === 'active' || involvedFinancialMemberIds.has(member.id)) {
      orderedMembers.push(member);
      seenIds.add(member.id);
    }
  }

  for (const memberId of Array.from(involvedFinancialMemberIds).sort()) {
    if (!seenIds.has(memberId)) {
      orderedMembers.push(
        memberById.get(memberId) ?? buildFallbackHistoricalMember(memberId, tripId),
      );
      seenIds.add(memberId);
    }
  }

  const memberBalances: MemberBalanceRow[] = orderedMembers.map((member) => {
    const paidMinor = paidByMember.get(member.id) ?? 0n;
    const consumedMinor = consumedByMember.get(member.id) ?? 0n;
    const settledOutgoingMinor = outgoingSettledByMember.get(member.id) ?? 0n;
    const settledIncomingMinor = incomingSettledByMember.get(member.id) ?? 0n;
    const rawNetMinor = paidMinor - consumedMinor;
    const netBalanceMinor = rawNetMinor + settledOutgoingMinor - settledIncomingMinor;

    return {
      member,
      paidMinor,
      consumedMinor,
      settledOutgoingMinor,
      settledIncomingMinor,
      rawNetMinor,
      netBalanceMinor,
    };
  });

  memberBalances.sort((a, b) => {
    if (a.netBalanceMinor === b.netBalanceMinor) {
      return a.member.displayName.localeCompare(b.member.displayName);
    }
    return a.netBalanceMinor > b.netBalanceMinor ? -1 : 1;
  });

  let totalNetCheck = 0n;
  let totalOutstandingMinor = 0n;
  for (const row of memberBalances) {
    totalNetCheck += row.netBalanceMinor;
    if (row.netBalanceMinor > 0n) {
      totalOutstandingMinor += row.netBalanceMinor;
    }
  }

  const isReconciled = totalTripCostMinor === totalConsumedMinor && totalNetCheck === 0n;
  const suggestedTransfers = isReconciled ? simplifyDebts(memberBalances, currency) : [];
  const canMarkSettled =
    isReconciled && totalOutstandingMinor === 0n && pendingSettlementCount === 0;

  return {
    currency,
    totalTripCostMinor,
    totalConsumedMinor,
    totalSettledMinor,
    totalPendingMinor,
    totalOutstandingMinor,
    pendingSettlementCount,
    settledSettlementCount,
    isReconciled,
    canMarkSettled,
    memberBalances,
    suggestedTransfers,
  };
}

export function computeDayWiseSpend(
  expenses: ReadonlyArray<Pick<ExpenseWithParticipants, 'expenseDate' | 'amountMinor'>>,
): DaySpendPoint[] {
  const byDate = new Map<string, { totalMinor: bigint; count: number }>();

  for (const expense of expenses) {
    const minor = BigInt(
      parseStrictMinorUnits(expense.amountMinor, {
        allowNegative: false,
        allowZero: false,
        fieldLabel: 'Day-wise expense amount',
      }),
    );
    const existing = byDate.get(expense.expenseDate);
    if (existing) {
      existing.totalMinor += minor;
      existing.count += 1;
    } else {
      byDate.set(expense.expenseDate, { totalMinor: minor, count: 1 });
    }
  }

  const dates = Array.from(byDate.keys()).sort();
  if (dates.length === 0) {
    return [];
  }

  let maxMinor = 0n;
  for (const entry of byDate.values()) {
    if (entry.totalMinor > maxMinor) {
      maxMinor = entry.totalMinor;
    }
  }

  return dates.map((date) => {
    const entry = byDate.get(date)!;
    const percentOfMax =
      maxMinor > 0n ? Math.max(4, Math.round(Number((entry.totalMinor * 1000n) / maxMinor) / 10)) : 0;
    return {
      date,
      totalMinor: entry.totalMinor,
      count: entry.count,
      percentOfMax,
    };
  });
}
