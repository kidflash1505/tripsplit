import { isSafeCoverImageUrl } from '../lib/destinationImages.ts';
import { formatInviteCode, normalizeInviteCode } from '../lib/joinRoute.ts';
import { isMissingRpcError, isValidIsoDate } from '../lib/routeFormatting.ts';
import {
  getSupabaseClientOrThrow,
  type SupabaseClientLike,
  type SupabaseErrorLike,
} from '../lib/supabaseRegistry.ts';
import type {
  CreateInviteCodeInput,
  CreatedTripInviteCode,
  InviteCodeStatus,
  RedeemInviteCodeResult,
  TripInviteCodeSummary,
  TripInvitePreview,
} from '../types/trip.ts';

export const INVITE_CODES_MIGRATION_MISSING_MESSAGE =
  'Trip invite codes require applying database migration 20261208000004_trip_invite_codes_and_theme_preferences.sql in Supabase first.';

function mapInviteCodeError(err: SupabaseErrorLike | null | undefined, fallback: string): Error {
  const code = err?.code;
  const message = err?.message ?? '';

  if (code === '23505') {
    return new Error(message || 'You have already joined this trip or redeemed this invite code.');
  }
  if (code === '42501') {
    return new Error(message || 'You do not have permission to perform this invite action.');
  }
  if (code === 'P0002') {
    return new Error(message || 'Invite code not found or no longer valid.');
  }
  if (code === '22023' || code === '23514') {
    return new Error(message || 'This invite code or attendance window is invalid.');
  }

  return new Error(message || fallback);
}

function asObject(value: unknown, context: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Unexpected response format while ${context}.`);
  }
  return value as Record<string, unknown>;
}

function parseOptionalInt(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function parseIntOrZero(value: unknown): number {
  return parseOptionalInt(value) ?? 0;
}

function parseInviteStatus(value: unknown): InviteCodeStatus {
  if (value === 'active' || value === 'expired' || value === 'revoked' || value === 'exhausted') {
    return value;
  }
  return 'active';
}

export async function createTripInviteCode(
  tripId: string,
  input: CreateInviteCodeInput,
  client?: SupabaseClientLike,
): Promise<CreatedTripInviteCode> {
  if (input.expiresInHours !== null && (input.expiresInHours < 1 || input.expiresInHours > 8760)) {
    throw new Error('Expiration must be between 1 hour and 1 year, or set to never expire.');
  }
  if (input.maxUses !== null && (input.maxUses < 1 || input.maxUses > 1000)) {
    throw new Error('Usage limit must be between 1 and 1,000, or left unlimited.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase.rpc('create_trip_invite_code', {
    p_trip_id: tripId,
    p_expires_in_hours: input.expiresInHours,
    p_max_uses: input.maxUses,
    p_label: (input.label ?? '').trim().slice(0, 80),
  });

  if (error) {
    if (isMissingRpcError(error, 'create_trip_invite_code')) {
      throw new Error(INVITE_CODES_MIGRATION_MISSING_MESSAGE);
    }
    throw mapInviteCodeError(error, 'Unable to generate invite code.');
  }

  const obj = asObject(data, 'creating invite code');
  const rawCode = typeof obj.code === 'string' ? obj.code : '';
  const id = typeof obj.id === 'string' ? obj.id : '';
  if (!id || !rawCode) {
    throw new Error('Invite code was created, but the response payload was incomplete.');
  }

  return {
    id,
    code: formatInviteCode(rawCode),
    codePrefix: typeof obj.code_prefix === 'string' ? obj.code_prefix : normalizeInviteCode(rawCode).slice(0, 4),
    label: typeof obj.label === 'string' ? obj.label : '',
    expiresAt: typeof obj.expires_at === 'string' ? obj.expires_at : null,
    maxUses: parseOptionalInt(obj.max_uses),
    useCount: parseIntOrZero(obj.use_count),
    createdAt: typeof obj.created_at === 'string' ? obj.created_at : new Date().toISOString(),
  };
}

export async function listTripInviteCodes(
  tripId: string,
  client?: SupabaseClientLike,
): Promise<TripInviteCodeSummary[]> {
  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase.rpc('list_trip_invite_codes', {
    p_trip_id: tripId,
  });

  if (error) {
    if (isMissingRpcError(error, 'list_trip_invite_codes')) {
      throw new Error(INVITE_CODES_MIGRATION_MISSING_MESSAGE);
    }
    throw mapInviteCodeError(error, 'Unable to load trip invite codes.');
  }

  if (!Array.isArray(data)) {
    return [];
  }

  return data.map((item) => {
    const obj = asObject(item, 'reading invite codes');
    return {
      id: typeof obj.id === 'string' ? obj.id : '',
      codePrefix: typeof obj.code_prefix === 'string' ? obj.code_prefix : '••••',
      label: typeof obj.label === 'string' ? obj.label : '',
      expiresAt: typeof obj.expires_at === 'string' ? obj.expires_at : null,
      maxUses: parseOptionalInt(obj.max_uses),
      useCount: parseIntOrZero(obj.use_count),
      revokedAt: typeof obj.revoked_at === 'string' ? obj.revoked_at : null,
      lastUsedAt: typeof obj.last_used_at === 'string' ? obj.last_used_at : null,
      createdAt: typeof obj.created_at === 'string' ? obj.created_at : '',
      status: parseInviteStatus(obj.status),
    };
  });
}

export async function revokeTripInviteCode(
  inviteCodeId: string,
  client?: SupabaseClientLike,
): Promise<void> {
  const supabase = getSupabaseClientOrThrow(client);
  const { error } = await supabase.rpc('revoke_trip_invite_code', {
    p_invite_code_id: inviteCodeId,
  });

  if (error) {
    if (isMissingRpcError(error, 'revoke_trip_invite_code')) {
      throw new Error(INVITE_CODES_MIGRATION_MISSING_MESSAGE);
    }
    throw mapInviteCodeError(error, 'Unable to revoke invite code.');
  }
}

export async function previewTripInviteCode(
  code: string,
  client?: SupabaseClientLike,
): Promise<TripInvitePreview> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) {
    return {
      status: 'invalid',
      message: 'Enter an invite code to look up trip details.',
      trip: null,
      expiresAt: null,
      remainingUses: null,
    };
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase.rpc('preview_trip_invite_code', {
    p_code: normalized,
  });

  if (error) {
    if (isMissingRpcError(error, 'preview_trip_invite_code')) {
      throw new Error(INVITE_CODES_MIGRATION_MISSING_MESSAGE);
    }
    throw mapInviteCodeError(error, 'Unable to verify invite code.');
  }

  const obj = asObject(data, 'previewing invite code');
  const rawStatus = obj.status;
  const status: TripInvitePreview['status'] =
    rawStatus === 'valid' ||
    rawStatus === 'revoked' ||
    rawStatus === 'expired' ||
    rawStatus === 'exhausted'
      ? rawStatus
      : 'invalid';

  const rawTrip = obj.trip;
  let trip: TripInvitePreview['trip'] = null;
  if (rawTrip && typeof rawTrip === 'object' && !Array.isArray(rawTrip)) {
    const tripObj = rawTrip as Record<string, unknown>;
    trip = {
      title: typeof tripObj.title === 'string' ? tripObj.title : 'Untitled Trip',
      destination: typeof tripObj.destination === 'string' ? tripObj.destination : 'Shared Trip',
      emoji: typeof tripObj.emoji === 'string' && tripObj.emoji ? tripObj.emoji : '✈️',
      coverImageUrl: isSafeCoverImageUrl(
        typeof tripObj.cover_image_url === 'string' ? tripObj.cover_image_url : null,
      ),
      startDate: typeof tripObj.start_date === 'string' ? tripObj.start_date : '',
      endDate: typeof tripObj.end_date === 'string' ? tripObj.end_date : '',
      activeMemberCount: parseIntOrZero(tripObj.active_member_count),
    };
  }

  return {
    status,
    message: typeof obj.message === 'string' ? obj.message : 'Invite status checked.',
    trip,
    expiresAt: typeof obj.expires_at === 'string' ? obj.expires_at : null,
    remainingUses: parseOptionalInt(obj.remaining_uses),
  };
}

export async function redeemTripInviteCode(
  code: string,
  options?: { joinDate?: string | null; leaveDate?: string | null },
  client?: SupabaseClientLike,
): Promise<RedeemInviteCodeResult> {
  const normalized = normalizeInviteCode(code);
  if (!normalized || normalized.length < 6) {
    throw new Error('Please enter a valid trip invite code.');
  }

  const joinDate = options?.joinDate?.trim() || null;
  const leaveDate = options?.leaveDate?.trim() || null;

  if (joinDate && !isValidIsoDate(joinDate)) {
    throw new Error('Join date must use YYYY-MM-DD format.');
  }
  if (leaveDate && !isValidIsoDate(leaveDate)) {
    throw new Error('Leave date must use YYYY-MM-DD format.');
  }
  if (joinDate && leaveDate && leaveDate < joinDate) {
    throw new Error('Leave date cannot be earlier than join date.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase.rpc('redeem_trip_invite_code', {
    p_code: normalized,
    p_join_date: joinDate,
    p_leave_date: leaveDate,
  });

  if (error) {
    if (isMissingRpcError(error, 'redeem_trip_invite_code')) {
      throw new Error(INVITE_CODES_MIGRATION_MISSING_MESSAGE);
    }
    throw mapInviteCodeError(error, 'Unable to redeem invite code.');
  }

  const obj = asObject(data, 'redeeming invite code');
  const tripId = typeof obj.trip_id === 'string' ? obj.trip_id : '';
  const memberId = typeof obj.member_id === 'string' ? obj.member_id : '';

  if (!tripId || !memberId) {
    throw new Error('You joined the trip, but the server returned an incomplete response.');
  }

  return {
    tripId,
    memberId,
    role: 'member',
  };
}
