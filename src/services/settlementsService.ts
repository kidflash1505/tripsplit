import { parseStrictMinorUnits } from '../lib/currency.ts';
import {
  getSupabaseClientOrThrow,
  type SupabaseClientLike,
} from '../lib/supabaseRegistry.ts';
import type {
  CreateSettlementInput,
  SettlementRecord,
  SettlementStatus,
} from '../types/trip.ts';

interface DbSettlementRow {
  id: string;
  trip_id: string;
  from_member_id: string;
  to_member_id: string;
  amount_minor: number | string;
  currency: string;
  status: SettlementStatus;
  payment_method: string;
  payment_reference: string;
  settled_at: string | null;
  recorded_by: string | null;
  reverses_settlement_id: string | null;
  created_at: string;
  updated_at: string;
}

const SETTLEMENT_SELECT_COLUMNS =
  'id, trip_id, from_member_id, to_member_id, amount_minor, currency, status, payment_method, payment_reference, settled_at, recorded_by, reverses_settlement_id, created_at, updated_at';

function mapSettlementRow(row: DbSettlementRow): SettlementRecord {
  const amountMinor = parseStrictMinorUnits(row.amount_minor, {
    allowNegative: false,
    allowZero: false,
    fieldLabel: 'Settlement amount',
  });

  return {
    id: row.id,
    tripId: row.trip_id,
    fromMemberId: row.from_member_id,
    toMemberId: row.to_member_id,
    amountMinor,
    currency: row.currency,
    status: row.status,
    paymentMethod: row.payment_method ?? '',
    paymentReference: row.payment_reference ?? '',
    settledAt: row.settled_at,
    recordedBy: row.recorded_by,
    reversesSettlementId: row.reverses_settlement_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSettlementError(
  err: { code?: string; message?: string } | null | undefined,
  fallback: string,
): Error {
  const code = err?.code;
  const msg = err?.message ?? '';
  if (code === '42501') {
    return new Error(
      msg || 'Only the payer, recipient, or a trip owner/admin can record or update this settlement.',
    );
  }
  if (code === '23514' || code === '22023') {
    return new Error(msg || 'Invalid settlement details or immutable ledger rule violated.');
  }
  return new Error(msg || fallback);
}

export async function fetchTripSettlements(
  tripId: string,
  client?: SupabaseClientLike,
): Promise<SettlementRecord[]> {
  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('settlements')
    .select(SETTLEMENT_SELECT_COLUMNS)
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false });

  if (error) {
    throw mapSettlementError(error, 'Unable to load trip settlements.');
  }

  return ((data ?? []) as DbSettlementRow[]).map(mapSettlementRow);
}

export async function createTripSettlement(
  tripId: string,
  userId: string,
  currency: string,
  input: CreateSettlementInput,
  client?: SupabaseClientLike,
): Promise<string> {
  const fromMemberId = input.fromMemberId.trim();
  const toMemberId = input.toMemberId.trim();

  if (!fromMemberId || !toMemberId) {
    throw new Error('Select both sender and recipient.');
  }
  if (fromMemberId === toMemberId) {
    throw new Error('Sender and recipient must be different trip members.');
  }
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error('Settlement amount must be a positive amount.');
  }

  const status = input.status ?? 'settled';
  if (status !== 'pending' && status !== 'settled') {
    throw new Error('New settlements must be recorded as settled or pending.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('settlements')
    .insert({
      trip_id: tripId,
      from_member_id: fromMemberId,
      to_member_id: toMemberId,
      amount_minor: input.amountMinor,
      currency: currency.trim().toUpperCase(),
      status,
      payment_method: input.paymentMethod?.trim() ?? '',
      payment_reference: input.paymentReference?.trim() ?? '',
      recorded_by: userId,
    })
    .select('id')
    .single();

  if (error) {
    throw mapSettlementError(error, 'Unable to save settlement record.');
  }

  const inserted = data as { id: string } | null;
  if (!inserted?.id) {
    throw new Error('Settlement saved, but no ID was returned.');
  }

  return inserted.id;
}

export async function updateTripSettlementStatus(
  settlementId: string,
  nextStatus: 'settled' | 'cancelled',
  paymentMethod?: string,
  paymentReference?: string,
  client?: SupabaseClientLike,
): Promise<void> {
  const supabase = getSupabaseClientOrThrow(client);

  const updatePayload: {
    status: 'settled' | 'cancelled';
    payment_method?: string;
    payment_reference?: string;
  } = {
    status: nextStatus,
  };

  // guard_settlement_mutations forbids changing payment_method/reference on cancellation.
  if (nextStatus === 'settled') {
    if (paymentMethod !== undefined) {
      updatePayload.payment_method = paymentMethod.trim();
    }
    if (paymentReference !== undefined) {
      updatePayload.payment_reference = paymentReference.trim();
    }
  }

  const { data, error } = await supabase
    .from('settlements')
    .update(updatePayload)
    .eq('id', settlementId)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapSettlementError(error, 'Unable to update pending settlement.');
  }

  if (!data) {
    throw new Error('Settlement was already finalized or you lack permission to modify it.');
  }
}

export async function reverseTripSettlement(
  tripId: string,
  userId: string,
  original: SettlementRecord,
  client?: SupabaseClientLike,
): Promise<string> {
  if (original.status !== 'settled') {
    throw new Error('Only settled payments can be reversed.');
  }
  if (original.reversesSettlementId) {
    throw new Error('A reversal record cannot itself be reversed.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('settlements')
    .insert({
      trip_id: tripId,
      from_member_id: original.toMemberId,
      to_member_id: original.fromMemberId,
      amount_minor: original.amountMinor,
      currency: original.currency,
      status: 'settled',
      payment_method: original.paymentMethod || 'Reversal',
      payment_reference: original.paymentReference
        ? `Reversal of ${original.paymentReference}`
        : `Reversal #${original.id.slice(0, 8)}`,
      recorded_by: userId,
      reverses_settlement_id: original.id,
    })
    .select('id')
    .single();

  if (error) {
    throw mapSettlementError(error, 'Unable to record reversal entry.');
  }

  const inserted = data as { id: string } | null;
  if (!inserted?.id) {
    throw new Error('Reversal saved, but no ID was returned.');
  }

  return inserted.id;
}
