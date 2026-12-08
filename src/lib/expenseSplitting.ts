import { parseMajorInputToMinorUnits, parseStrictMinorUnits } from './currency.ts';
import type { ExpenseCategory, ExpenseParticipantInput, SplitType } from '../types/trip.ts';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'food',
  'lodging',
  'transport',
  'activities',
  'shopping',
  'other',
];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  lodging: 'Lodging',
  transport: 'Transport',
  food: 'Food & Dining',
  activities: 'Activities',
  shopping: 'Shopping',
  other: 'Other',
};

export function isValidExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function isValidSplitType(value: string): value is SplitType {
  return value === 'equal' || value === 'exact';
}

export function parseExpenseAmountToMinorUnits(
  rawInput: string,
  currency: string,
  options?: { allowZero?: boolean; fieldLabel?: string },
): { minorUnits: number | null; error: string | null } {
  const fieldLabel = options?.fieldLabel ?? 'Amount';
  const trimmed = rawInput.trim();

  if (trimmed === '') {
    if (options?.allowZero) {
      return { minorUnits: 0, error: null };
    }
    return { minorUnits: null, error: `${fieldLabel} is required.` };
  }

  const parsed = parseMajorInputToMinorUnits(trimmed, currency);
  if (parsed.error || parsed.minorUnits === null) {
    const normalizedError = (parsed.error ?? `${fieldLabel} is invalid.`)
      .replace(/^Budget amount\b/, fieldLabel)
      .replace(/^Budget\b/, fieldLabel);
    return { minorUnits: null, error: normalizedError };
  }

  if (!options?.allowZero && parsed.minorUnits <= 0) {
    return { minorUnits: null, error: `${fieldLabel} must be greater than zero.` };
  }

  return { minorUnits: parsed.minorUnits, error: null };
}

function compareMemberIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function calculateEqualSplit(
  amountMinor: number,
  participantMemberIds: string[],
): { splits: ExpenseParticipantInput[]; error: string | null } {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    return {
      splits: [],
      error: 'Expense amount must be a positive safe integer in minor currency units.',
    };
  }

  if (!Array.isArray(participantMemberIds) || participantMemberIds.length === 0) {
    return {
      splits: [],
      error: 'Select at least one eligible participant for the expense split.',
    };
  }

  const normalizedIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of participantMemberIds) {
    const memberId = typeof rawId === 'string' ? rawId.trim() : '';
    if (!memberId) {
      return { splits: [], error: 'Participant member ID cannot be blank.' };
    }
    if (seen.has(memberId)) {
      return { splits: [], error: 'Duplicate participants are not allowed in an expense split.' };
    }
    seen.add(memberId);
    normalizedIds.push(memberId);
  }

  const sortedIds = [...normalizedIds].sort(compareMemberIds);
  const totalBig = BigInt(amountMinor);
  const countBig = BigInt(sortedIds.length);
  const baseShare = Number(totalBig / countBig);
  const remainder = Number(totalBig % countBig);

  const splits = sortedIds.map((memberId, idx) => ({
    memberId,
    shareMinor: idx < remainder ? baseShare + 1 : baseShare,
  }));

  return { splits, error: null };
}

export interface ExactSplitValidationResult {
  splits: ExpenseParticipantInput[];
  sumMinor: number | null;
  remainingMinor: number | null;
  error: string | null;
}

export function validateExactSplit(
  amountMinor: number,
  splits: ExpenseParticipantInput[],
): ExactSplitValidationResult {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    return {
      splits: [],
      sumMinor: null,
      remainingMinor: null,
      error: 'Expense amount must be a positive safe integer in minor currency units.',
    };
  }

  if (!Array.isArray(splits) || splits.length === 0) {
    return {
      splits: [],
      sumMinor: 0,
      remainingMinor: amountMinor,
      error: 'At least one participant is required for the expense split.',
    };
  }

  const maxSafeBig = BigInt(Number.MAX_SAFE_INTEGER);
  const normalizedSplits: ExpenseParticipantInput[] = [];
  const seen = new Set<string>();
  let sumBig = 0n;

  for (const item of splits) {
    const memberId = typeof item.memberId === 'string' ? item.memberId.trim() : '';
    if (!memberId) {
      return {
        splits: [],
        sumMinor: null,
        remainingMinor: null,
        error: 'Participant member ID cannot be blank.',
      };
    }
    if (seen.has(memberId)) {
      return {
        splits: [],
        sumMinor: null,
        remainingMinor: null,
        error: 'Duplicate participants are not allowed in an expense split.',
      };
    }
    seen.add(memberId);

    if (!Number.isSafeInteger(item.shareMinor) || item.shareMinor < 0) {
      return {
        splits: [],
        sumMinor: null,
        remainingMinor: null,
        error: 'Every participant share must be a non-negative whole minor currency unit.',
      };
    }

    sumBig += BigInt(item.shareMinor);
    if (sumBig > maxSafeBig) {
      return {
        splits: [],
        sumMinor: null,
        remainingMinor: null,
        error: 'Combined participant shares exceed the safe integer currency limit.',
      };
    }

    normalizedSplits.push({
      memberId,
      shareMinor: item.shareMinor,
    });
  }

  const sumMinor = Number(sumBig);
  const remainingBig = BigInt(amountMinor) - sumBig;
  const absRemaining = remainingBig < 0n ? -remainingBig : remainingBig;
  const remainingMinor = absRemaining <= maxSafeBig ? Number(remainingBig) : null;

  if (remainingBig > 0n) {
    return {
      splits: normalizedSplits,
      sumMinor,
      remainingMinor,
      error: 'Allocated participant shares are less than the total expense amount.',
    };
  }

  if (remainingBig < 0n) {
    return {
      splits: normalizedSplits,
      sumMinor,
      remainingMinor,
      error: 'Allocated participant shares exceed the total expense amount.',
    };
  }

  return {
    splits: normalizedSplits,
    sumMinor,
    remainingMinor: 0,
    error: null,
  };
}

export interface ExactSplitInputsEvaluation {
  splits: ExpenseParticipantInput[];
  shareErrorsByMemberId: Record<string, string>;
  allocatedMinor: number | null;
  remainingMinor: number | null;
  overflowError: string | null;
  error: string | null;
}

export function parseAndValidateExactSplitInputs(
  amountMinor: number | null,
  participantMemberIds: string[],
  rawSharesByMemberId: Record<string, string>,
  currency: string,
): ExactSplitInputsEvaluation {
  const shareErrorsByMemberId: Record<string, string> = {};
  const parsedSplits: ExpenseParticipantInput[] = [];
  const seen = new Set<string>();
  const maxSafeBig = BigInt(Number.MAX_SAFE_INTEGER);
  let sumBig = 0n;
  let overflowError: string | null = null;
  let duplicateError: string | null = null;

  for (const rawId of participantMemberIds) {
    const memberId = rawId.trim();
    if (!memberId) {
      duplicateError = 'Participant member ID cannot be blank.';
      continue;
    }
    if (seen.has(memberId)) {
      duplicateError = 'Duplicate participants are not allowed in an expense split.';
      continue;
    }
    seen.add(memberId);

    const rawShare = rawSharesByMemberId[memberId] ?? '';
    const parsedShare = parseExpenseAmountToMinorUnits(rawShare, currency, {
      allowZero: true,
      fieldLabel: 'Share',
    });

    if (parsedShare.error || parsedShare.minorUnits === null) {
      shareErrorsByMemberId[memberId] = parsedShare.error ?? 'Invalid share amount.';
      continue;
    }

    sumBig += BigInt(parsedShare.minorUnits);
    if (sumBig > maxSafeBig) {
      overflowError = 'Combined participant shares exceed the safe integer currency limit.';
      break;
    }

    parsedSplits.push({
      memberId,
      shareMinor: parsedShare.minorUnits,
    });
  }

  const allocatedMinor = overflowError ? null : Number(sumBig);
  const validTotal = amountMinor !== null && Number.isSafeInteger(amountMinor) && amountMinor > 0;
  let remainingMinor: number | null = null;
  if (!overflowError && validTotal) {
    const remainingBig = BigInt(amountMinor) - sumBig;
    const absRemaining = remainingBig < 0n ? -remainingBig : remainingBig;
    remainingMinor = absRemaining <= maxSafeBig ? Number(remainingBig) : null;
  }

  if (participantMemberIds.length === 0) {
    return {
      splits: [],
      shareErrorsByMemberId,
      allocatedMinor: 0,
      remainingMinor: validTotal ? amountMinor : null,
      overflowError: null,
      error: 'Select at least one eligible participant for the expense split.',
    };
  }

  if (duplicateError) {
    return {
      splits: [],
      shareErrorsByMemberId,
      allocatedMinor,
      remainingMinor,
      overflowError,
      error: duplicateError,
    };
  }

  if (overflowError) {
    return {
      splits: [],
      shareErrorsByMemberId,
      allocatedMinor: null,
      remainingMinor: null,
      overflowError,
      error: overflowError,
    };
  }

  if (Object.keys(shareErrorsByMemberId).length > 0) {
    const firstMemberError = Object.values(shareErrorsByMemberId)[0];
    return {
      splits: [],
      shareErrorsByMemberId,
      allocatedMinor,
      remainingMinor,
      overflowError: null,
      error: firstMemberError,
    };
  }

  if (!validTotal) {
    return {
      splits: parsedSplits,
      shareErrorsByMemberId,
      allocatedMinor,
      remainingMinor: null,
      overflowError: null,
      error: 'Enter a valid positive total expense amount.',
    };
  }

  const exactValidation = validateExactSplit(amountMinor, parsedSplits);
  return {
    splits: exactValidation.splits,
    shareErrorsByMemberId,
    allocatedMinor,
    remainingMinor: exactValidation.remainingMinor,
    overflowError: null,
    error: exactValidation.error,
  };
}

export function validateExpenseSplitPayload(
  amountMinor: number,
  splitType: SplitType,
  splits: ExpenseParticipantInput[],
): string | null {
  if (!isValidSplitType(splitType)) {
    return 'Split type must be either equal or exact.';
  }

  const exactCheck = validateExactSplit(amountMinor, splits);
  if (exactCheck.error) {
    return exactCheck.error;
  }

  if (splitType === 'equal') {
    let minShare = exactCheck.splits[0].shareMinor;
    let maxShare = exactCheck.splits[0].shareMinor;
    for (const s of exactCheck.splits) {
      if (s.shareMinor < minShare) minShare = s.shareMinor;
      if (s.shareMinor > maxShare) maxShare = s.shareMinor;
    }
    if (maxShare - minShare > 1) {
      return 'Equal split shares cannot differ by more than 1 minor currency unit.';
    }
  }

  return null;
}

export function sumExpenseAmountsMinorBigInt(
  expenses: ReadonlyArray<{ amountMinor: number }>,
): bigint {
  let total = 0n;
  for (const item of expenses) {
    const safeMinor = parseStrictMinorUnits(item.amountMinor, {
      allowNegative: false,
      allowZero: true,
      fieldLabel: 'Expense amount',
    });
    total += BigInt(safeMinor);
  }
  return total;
}

export function sumExpenseAmountsMinor(expenses: ReadonlyArray<{ amountMinor: number }>): number {
  const total = sumExpenseAmountsMinorBigInt(expenses);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(
      'Combined expense total exceeds safe JavaScript integer precision; use BigInt accumulation.',
    );
  }
  return Number(total);
}
