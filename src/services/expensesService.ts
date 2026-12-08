import { isValidReceiptUrl } from '../lib/expenseAttendance';
import {
  EXPENSE_LEDGER_RPC_MISSING_MESSAGE,
  mapExpenseServiceError,
  validateAndMapExpenseSnapshotRows,
} from '../lib/expenseSnapshot';
import {
  isValidExpenseCategory,
  isValidSplitType,
  validateExpenseSplitPayload,
} from '../lib/expenseSplitting';
import { isMissingRpcError, isValidIsoDate } from '../lib/routeFormatting';
import { getSupabaseClient } from '../lib/supabase';
import type {
  CreateExpenseInput,
  ExpenseCategory,
  ExpenseWithParticipants,
  SplitType,
  UpdateExpenseInput,
} from '../types/trip';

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

export async function fetchTripExpenses(tripId: string): Promise<ExpenseWithParticipants[]> {
  const supabase = getSupabaseClient();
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
): Promise<string> {
  const normalized = validateAndNormalizeExpenseInput(input);
  const supabase = getSupabaseClient();

  const { data, error } = await supabase.rpc('create_expense_with_participants', {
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
): Promise<string> {
  const normalized = validateAndNormalizeExpenseInput(input);
  const supabase = getSupabaseClient();

  const { data, error } = await supabase.rpc('update_expense_with_participants_checked', {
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

  if (error) {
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

export async function deleteTripExpense(tripId: string, expenseId: string): Promise<void> {
  const supabase = getSupabaseClient();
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
