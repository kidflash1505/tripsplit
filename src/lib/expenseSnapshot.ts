import { parseStrictMinorUnits } from './currency.ts';
import { isValidExpenseCategory, isValidSplitType } from './expenseSplitting.ts';
import { isValidIsoDate } from './routeFormatting.ts';
import type {
  ExpenseParticipant,
  ExpenseWithParticipants,
} from '../types/trip.ts';

export const EXPENSE_LEDGER_RPC_MISSING_MESSAGE =
  'Expense ledger atomic RPCs require the migration supabase/migrations/20261207000003_expense_ledger_rpcs.sql to be applied in Supabase. Refresh after applying the migration.';

const UUID_PATTERN =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

function stripRawUuids(text: string): string {
  return text.replace(UUID_PATTERN, '').replace(/\s{2,}/g, ' ').trim();
}

function asPlainObject(value: unknown, context: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${context} is malformed.`);
  }
  return value as Record<string, unknown>;
}

function requireNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label} is missing or invalid.`);
  }
  return value;
}

function requireNullableString(value: unknown, label: string): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new Error(`${label} must be a string or null.`);
  }
  return value;
}

function validateAndMapParticipant(
  rawParticipant: unknown,
  expectedTripId: string,
  expectedExpenseId: string,
): ExpenseParticipant {
  const row = asPlainObject(rawParticipant, 'Expense participant snapshot');
  const id = requireNonEmptyString(row.id, 'Participant ID');
  const tripId = requireNonEmptyString(row.trip_id, 'Participant trip ID');
  const expenseId = requireNonEmptyString(row.expense_id, 'Participant expense ID');
  const memberId = requireNonEmptyString(row.member_id, 'Participant member ID');
  const createdAt = requireNonEmptyString(row.created_at, 'Participant created timestamp');
  const updatedAt = requireNonEmptyString(row.updated_at, 'Participant updated timestamp');

  if (tripId !== expectedTripId) {
    throw new Error('Expense participant snapshot belongs to a different trip.');
  }
  if (expenseId !== expectedExpenseId) {
    throw new Error('Expense participant snapshot belongs to a different expense.');
  }

  const shareMinor = parseStrictMinorUnits(
    row.share_minor as number | string | null | undefined,
    {
      allowNegative: false,
      allowZero: true,
      fieldLabel: 'Participant share amount',
    },
  );

  return {
    id,
    tripId,
    expenseId,
    memberId,
    shareMinor,
    createdAt,
    updatedAt,
  };
}

export function validateAndMapExpenseSnapshotRows(
  rawData: unknown,
  expectedTripId: string,
): ExpenseWithParticipants[] {
  if (!Array.isArray(rawData)) {
    throw new Error('Expense ledger snapshot returned an invalid payload.');
  }

  return rawData.map((rawItem, index) => {
    const row = asPlainObject(rawItem, `Expense snapshot row #${index + 1}`);
    const id = requireNonEmptyString(row.id, 'Expense ID');
    const tripId = requireNonEmptyString(row.trip_id, 'Expense trip ID');

    if (tripId !== expectedTripId) {
      throw new Error('Expense ledger snapshot returned an expense from a different trip.');
    }

    const title = requireNonEmptyString(row.title, 'Expense title');
    const currencyRaw = requireNonEmptyString(row.currency, 'Expense currency');
    if (!/^[A-Z]{3}$/.test(currencyRaw)) {
      throw new Error(`Expense currency "${currencyRaw}" is invalid.`);
    }

    const categoryRaw = requireNonEmptyString(row.category, 'Expense category');
    if (!isValidExpenseCategory(categoryRaw)) {
      throw new Error(`Expense category "${categoryRaw}" is invalid.`);
    }

    const splitTypeRaw = requireNonEmptyString(row.split_type, 'Expense split type');
    if (!isValidSplitType(splitTypeRaw)) {
      throw new Error(`Expense split type "${splitTypeRaw}" is invalid.`);
    }

    const expenseDate = requireNonEmptyString(row.expense_date, 'Expense date');
    if (!isValidIsoDate(expenseDate)) {
      throw new Error(`Expense date "${expenseDate}" is invalid.`);
    }

    const paidByMemberId = requireNonEmptyString(row.paid_by_member_id, 'Expense payer ID');
    const createdAt = requireNonEmptyString(row.created_at, 'Expense created timestamp');
    const updatedAt = requireNonEmptyString(row.updated_at, 'Expense updated timestamp');

    if (typeof row.notes !== 'string') {
      throw new Error('Expense notes field is malformed.');
    }

    const stopId = requireNullableString(row.stop_id, 'Expense stop ID');
    const receiptUrl = requireNullableString(row.receipt_url, 'Expense receipt URL');
    const createdBy = requireNullableString(row.created_by, 'Expense creator ID');

    const amountMinor = parseStrictMinorUnits(
      row.amount_minor as number | string | null | undefined,
      {
        allowNegative: false,
        allowZero: false,
        fieldLabel: 'Expense amount',
      },
    );

    if (!Array.isArray(row.participants) || row.participants.length === 0) {
      throw new Error(
        `Expense ledger integrity error: "${title}" is missing participant split allocations.`,
      );
    }

    const seenMembers = new Set<string>();
    let shareSumBig = 0n;
    let minShare: number | null = null;
    let maxShare: number | null = null;

    const participants = row.participants.map((rawParticipant) => {
      const mapped = validateAndMapParticipant(rawParticipant, expectedTripId, id);
      if (seenMembers.has(mapped.memberId)) {
        throw new Error(
          `Expense ledger integrity error: "${title}" contains duplicate participant allocations.`,
        );
      }
      seenMembers.add(mapped.memberId);
      shareSumBig += BigInt(mapped.shareMinor);
      minShare = minShare === null ? mapped.shareMinor : Math.min(minShare, mapped.shareMinor);
      maxShare = maxShare === null ? mapped.shareMinor : Math.max(maxShare, mapped.shareMinor);
      return mapped;
    });

    if (shareSumBig !== BigInt(amountMinor)) {
      throw new Error(
        `Expense ledger integrity error: "${title}" split shares (${shareSumBig.toString()}) do not equal expense total (${amountMinor}).`,
      );
    }

    if (
      splitTypeRaw === 'equal' &&
      minShare !== null &&
      maxShare !== null &&
      maxShare - minShare > 1
    ) {
      throw new Error(
        `Expense ledger integrity error: equal-split expense "${title}" has uneven shares differing by more than 1 minor unit.`,
      );
    }

    return {
      id,
      tripId,
      stopId,
      title,
      amountMinor,
      currency: currencyRaw,
      category: categoryRaw,
      paidByMemberId,
      expenseDate,
      splitType: splitTypeRaw,
      isAdvance: Boolean(row.is_advance),
      adminAttendanceOverride: Boolean(row.admin_attendance_override),
      notes: row.notes,
      receiptUrl,
      createdBy,
      createdAt,
      updatedAt,
      participants,
    };
  });
}

export function mapExpenseServiceError(
  err: { code?: string; message?: string } | null | undefined,
  fallback: string,
): Error {
  const code = err?.code;
  const message = err?.message ?? '';
  const lower = message.toLowerCase();

  if (code === '40001' || lower.includes('was modified by another trip member')) {
    return new Error(
      'This expense was updated by another trip member while you were editing it. Close this dialog to review the latest values and try again.',
    );
  }

  if (code === '42501') {
    if (lower.includes('row-level security') && lower.includes('expenses')) {
      return new Error(
        'You do not have permission to save this change. Only the expense creator or a trip owner/admin can reassign who paid, and only active trip members can record expenses.',
      );
    }
    if (lower.includes('not permitted to update')) {
      return new Error(
        'You do not have permission to edit this expense. Only trip owners/admins, the creator, or the payer can edit it.',
      );
    }
    if (lower.includes('not found or not accessible')) {
      return new Error('You do not have active access to this trip’s expenses.');
    }
    return new Error('You are not authorized to perform this expense operation.');
  }

  if (code === '23514' || code === '22023') {
    if (lower.includes('stop_id is required')) {
      return new Error(
        'One or more selected participants have a stop boundary overlap on this date. Select the matching itinerary stop and try again.',
      );
    }
    if (lower.includes('must be an active trip member')) {
      return new Error(
        'The payer and all split participants must currently have active membership status on this trip.',
      );
    }
    if (
      lower.includes('before join_date') ||
      lower.includes('after leave_date') ||
      lower.includes('before join stop') ||
      lower.includes('after leave stop')
    ) {
      return new Error(
        'One or more selected participants are outside their attendance dates or stops for this expense.',
      );
    }
    if (lower.includes('participant shares sum to')) {
      return new Error('Allocated participant shares must sum exactly to the expense total.');
    }
    if (lower.includes('shares differ by more than 1')) {
      return new Error('Equal-split participant shares cannot differ by more than 1 minor unit.');
    }
    const sanitized = stripRawUuids(message);
    return new Error(sanitized || 'Expense values violate validation or attendance rules.');
  }

  if (code === '23503') {
    return new Error('The selected payer, participant, or route stop is no longer available on this trip.');
  }

  if (code === '23505') {
    return new Error('Each participant can appear only once in an expense split.');
  }

  if (code === 'P0002') {
    return new Error(stripRawUuids(message) || 'The requested expense could not be found.');
  }

  if (code === 'PGRST202') {
    return new Error(
      'Required expense database functions are not deployed in Supabase yet. Apply the TripSplit SQL migrations and retry.',
    );
  }

  return new Error(stripRawUuids(message) || fallback);
}
