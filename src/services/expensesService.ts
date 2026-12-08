import { isValidReceiptUrl } from '../lib/expenseAttendance.ts';
import {
  EXPENSE_LEDGER_RPC_MISSING_MESSAGE,
  mapExpenseServiceError,
  validateAndMapExpenseSnapshotRows,
} from '../lib/expenseSnapshot.ts';
import {
  isValidExpenseCategory,
  isValidSplitType,
  validateExpenseSplitPayload,
} from '../lib/expenseSplitting.ts';
import { isMissingRpcError, isValidIsoDate } from '../lib/routeFormatting.ts';
import {
  getSupabaseClientOrThrow,
  type SupabaseClientLike,
} from '../lib/supabaseRegistry.ts';
import type {
  CreateExpenseInput,
  ExpenseCategory,
  ExpenseWithParticipants,
  SplitType,
  UpdateExpenseInput,
} from '../types/trip.ts';

function validateAndNormalizeExpenseInput(input: CreateExpenseInput): {
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  expenseDate: string;
  splitType: SplitType;
  participantsJson: Array<{ member_id: string; share_minor: number }>;
  stopId: string | null;
  notes: string;
  receiptUrl: string | null;
} {
  const title = input.title.trim();
  if (!title) {
    throw new Error('Expense description is required.');
  }

  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error('Expense amount must be a valid positive amount.');
  }

  if (!isValidExpenseCategory(input.category)) {
    throw new Error('Select a valid expense category.');
  }

  const paidByMemberId = input.paidByMemberId.trim();
  if (!paidByMemberId) {
    throw new Error('Select who paid for this expense.');
  }

  if (!isValidIsoDate(input.expenseDate)) {
    throw new Error('Enter a valid expense date (YYYY-MM-DD).');
  }

  if (!isValidSplitType(input.splitType)) {
    throw new Error('Split type must be equal or exact.');
  }

  const splitError = validateExpenseSplitPayload(
    input.amountMinor,
    input.splitType,
    input.participants,
  );
  if (splitError) {
    throw new Error(splitError);
  }

  const trimmedReceiptUrl = input.receiptUrl?.trim() ?? '';
  if (trimmedReceiptUrl && !isValidReceiptUrl(trimmedReceiptUrl)) {
    throw new Error('Receipt URL must use http:// or https://.');
  }

  return {
    title,
    amountMinor: input.amountMinor,
    category: input.category,
    paidByMemberId,
    expenseDate: input.expenseDate,
    splitType: input.splitType,
    participantsJson: input.participants.map((p) => ({
      member_id: p.memberId.trim(),
      share_minor: p.shareMinor,
    })),
    stopId: input.stopId?.trim() || null,
    notes: input.notes.trim(),
    receiptUrl: trimmedReceiptUrl || null,
  };
}

export async function fetchTripExpenses(
  tripId: string,
  client?: SupabaseClientLike,
): Promise<ExpenseWithParticipants[]> {
  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase.rpc('get_trip_expenses_with_participants', {
    p_trip_id: tripId,
  });

  if (error) {
    if (isMissingRpcError(error, 'get_trip_expenses_with_participants')) {
      throw new Error(EXPENSE_LEDGER_RPC_MISSING_MESSAGE);
    }
    throw mapExpenseServiceError(error, 'Unable to load trip expenses.');
  }

  return validateAndMapExpenseSnapshotRows(data, tripId);
}

export async function createTripExpense(
  tripId: string,
  input: CreateExpenseInput,
  client?: SupabaseClientLike,
): Promise<string> {
  const normalized = validateAndNormalizeExpenseInput(input);
  const supabase = getSupabaseClientOrThrow(client);
  const useV2 = Boolean(input.isAdvance || input.adminAttendanceOverride);

  const { data, error } = useV2
    ? await supabase.rpc('create_expense_with_participants_v2', {
        p_trip_id: tripId,
        p_title: normalized.title,
        p_amount_minor: normalized.amountMinor,
        p_category: normalized.category,
        p_paid_by_member_id: normalized.paidByMemberId,
        p_expense_date: normalized.expenseDate,
        p_split_type: normalized.splitType,
        p_participants: normalized.participantsJson,
        p_stop_id: normalized.stopId,
        p_notes: normalized.notes,
        p_receipt_url: normalized.receiptUrl,
        p_is_advance: Boolean(input.isAdvance),
        p_allow_admin_override: Boolean(input.adminAttendanceOverride),
      })
    : await supabase.rpc('create_expense_with_participants', {
        p_trip_id: tripId,
        p_title: normalized.title,
        p_amount_minor: normalized.amountMinor,
        p_category: normalized.category,
        p_paid_by_member_id: normalized.paidByMemberId,
        p_expense_date: normalized.expenseDate,
        p_split_type: normalized.splitType,
        p_participants: normalized.participantsJson,
        p_stop_id: normalized.stopId,
        p_notes: normalized.notes,
        p_receipt_url: normalized.receiptUrl,
      });

  if (error) {
    if (useV2 && isMissingRpcError(error, 'create_expense_with_participants_v2')) {
      throw new Error(
        'Advance expenses and admin attendance overrides require applying migration 20261208000005_competition_core_enhancements.sql.',
      );
    }
    throw mapExpenseServiceError(error, 'Unable to create expense.');
  }

  if (typeof data !== 'string' || !data) {
    throw new Error('Expense was saved, but no expense ID was returned.');
  }

  return data;
}

export async function updateTripExpense(
  expenseId: string,
  input: UpdateExpenseInput,
  client?: SupabaseClientLike,
): Promise<string> {
  const normalized = validateAndNormalizeExpenseInput(input);
  const supabase = getSupabaseClientOrThrow(client);
  const wantsV2Flag = Boolean(input.isAdvance || input.adminAttendanceOverride);
  const tryV2 =
    input.isAdvance !== undefined || input.adminAttendanceOverride !== undefined;

  let data: unknown = null;
  let error: { code?: string; message?: string; details?: string; hint?: string } | null = null;

  if (tryV2) {
    const v2Result = await supabase.rpc('update_expense_with_participants_v2', {
      p_expense_id: expenseId,
      p_title: normalized.title,
      p_amount_minor: normalized.amountMinor,
      p_category: normalized.category,
      p_paid_by_member_id: normalized.paidByMemberId,
      p_expense_date: normalized.expenseDate,
      p_split_type: normalized.splitType,
      p_participants: normalized.participantsJson,
      p_stop_id: normalized.stopId,
      p_notes: normalized.notes,
      p_receipt_url: normalized.receiptUrl,
      p_expected_updated_at: input.expectedUpdatedAt ?? null,
      p_is_advance: Boolean(input.isAdvance),
      p_allow_admin_override: Boolean(input.adminAttendanceOverride),
    });

    if (
      v2Result.error &&
      isMissingRpcError(v2Result.error, 'update_expense_with_participants_v2') &&
      !wantsV2Flag
    ) {
      const fallbackResult = await supabase.rpc('update_expense_with_participants_checked', {
        p_expense_id: expenseId,
        p_title: normalized.title,
        p_amount_minor: normalized.amountMinor,
        p_category: normalized.category,
        p_paid_by_member_id: normalized.paidByMemberId,
        p_expense_date: normalized.expenseDate,
        p_split_type: normalized.splitType,
        p_participants: normalized.participantsJson,
        p_stop_id: normalized.stopId,
        p_notes: normalized.notes,
        p_receipt_url: normalized.receiptUrl,
        p_expected_updated_at: input.expectedUpdatedAt ?? null,
      });
      data = fallbackResult.data;
      error = fallbackResult.error;
    } else {
      data = v2Result.data;
      error = v2Result.error;
    }
  } else {
    const checkedResult = await supabase.rpc('update_expense_with_participants_checked', {
      p_expense_id: expenseId,
      p_title: normalized.title,
      p_amount_minor: normalized.amountMinor,
      p_category: normalized.category,
      p_paid_by_member_id: normalized.paidByMemberId,
      p_expense_date: normalized.expenseDate,
      p_split_type: normalized.splitType,
      p_participants: normalized.participantsJson,
      p_stop_id: normalized.stopId,
      p_notes: normalized.notes,
      p_receipt_url: normalized.receiptUrl,
      p_expected_updated_at: input.expectedUpdatedAt ?? null,
    });
    data = checkedResult.data;
    error = checkedResult.error;
  }

  if (error) {
    if (wantsV2Flag && isMissingRpcError(error, 'update_expense_with_participants_v2')) {
      throw new Error(
        'Advance expenses and admin attendance overrides require applying migration 20261208000005_competition_core_enhancements.sql.',
      );
    }
    if (isMissingRpcError(error, 'update_expense_with_participants_checked')) {
      throw new Error(EXPENSE_LEDGER_RPC_MISSING_MESSAGE);
    }
    throw mapExpenseServiceError(error, 'Unable to update expense.');
  }

  if (typeof data !== 'string' || !data) {
    throw new Error('Expense update completed, but no expense ID was returned.');
  }

  return data;
}

export async function deleteTripExpense(
  tripId: string,
  expenseId: string,
  client?: SupabaseClientLike,
): Promise<void> {
  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('expenses')
    .delete()
    .eq('trip_id', tripId)
    .eq('id', expenseId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapExpenseServiceError(error, 'Unable to delete expense.');
  }

  if (!data) {
    throw new Error(
      'Unable to delete this expense. You may lack permission or the expense was already removed.',
    );
  }
}
