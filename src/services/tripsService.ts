import { toSafeIntegerMinor } from '../lib/currency.ts';
import { isSafeCoverImageUrl } from '../lib/destinationImages.ts';
import {
  getSupabaseClientOrThrow,
  type SupabaseClientLike,
  type SupabaseErrorLike,
} from '../lib/supabaseRegistry.ts';
import type {
  CreateTripInput,
  MembershipStatus,
  Trip,
  TripMember,
  TripMemberRole,
  TripStatus,
  UpdateTripInput,
} from '../types/trip.ts';

interface DbTripRow {
  id: string;
  owner_id: string;
  title: string;
  origin?: string | null;
  destination: string;
  description: string;
  cover_image_url: string | null;
  emoji: string;
  start_date: string;
  end_date: string;
  currency: string;
  status: TripStatus;
  total_budget_minor: number | string;
  created_at: string;
  updated_at: string;
  trip_members?: DbTripMemberRow[] | null;
}

interface DbTripMemberRow {
  id: string;
  trip_id: string;
  user_id: string | null;
  invited_email: string | null;
  display_name: string;
  avatar_url: string | null;
  role: TripMemberRole;
  membership_status: MembershipStatus;
  join_date: string | null;
  leave_date: string | null;
  join_stop_id: string | null;
  leave_stop_id: string | null;
  joined_at: string | null;
  created_at: string;
  updated_at: string;
}

const TRIP_SELECT_COLUMNS =
  'id, owner_id, title, origin, destination, description, cover_image_url, emoji, start_date, end_date, currency, status, total_budget_minor, created_at, updated_at';

const TRIP_LEGACY_SELECT_COLUMNS =
  'id, owner_id, title, destination, description, cover_image_url, emoji, start_date, end_date, currency, status, total_budget_minor, created_at, updated_at';

function isMissingOriginColumnError(error: SupabaseErrorLike | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message ?? '').toLowerCase();
  return error.code === '42703' || error.code === 'PGRST204' || (msg.includes('origin') && msg.includes('column'));
}

const TRIP_MEMBER_SELECT_COLUMNS =
  'id, trip_id, user_id, invited_email, display_name, avatar_url, role, membership_status, join_date, leave_date, join_stop_id, leave_stop_id, joined_at, created_at, updated_at';

const TRIP_WITH_MEMBERS_SELECT = `${TRIP_SELECT_COLUMNS}, trip_members(${TRIP_MEMBER_SELECT_COLUMNS})`;
const TRIP_WITH_MEMBERS_LEGACY_SELECT = `${TRIP_LEGACY_SELECT_COLUMNS}, trip_members(${TRIP_MEMBER_SELECT_COLUMNS})`;

const ROLE_SORT_PRIORITY: Record<TripMemberRole, number> = {
  owner: 0,
  admin: 1,
  member: 2,
};

function mapDbTripMember(row: DbTripMemberRow, tripRow: DbTripRow): TripMember {
  const isMidTripJoiner =
    Boolean(row.join_stop_id) || Boolean(row.join_date && row.join_date > tripRow.start_date);
  const isEarlyLeaver =
    Boolean(row.leave_stop_id) || Boolean(row.leave_date && row.leave_date < tripRow.end_date);

  return {
    id: row.id,
    tripId: row.trip_id,
    userId: row.user_id,
    invitedEmail: row.invited_email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    role: row.role,
    membershipStatus: row.membership_status,
    joinDate: row.join_date,
    leaveDate: row.leave_date,
    joinStopId: row.join_stop_id,
    leaveStopId: row.leave_stop_id,
    joinedAt: row.joined_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isMidTripJoiner,
    isEarlyLeaver,
  };
}

function resolveCurrentUserMembership(
  members: TripMember[],
  tripRow: DbTripRow,
  userId: string,
  userEmail?: string,
): {
  status: MembershipStatus | null;
  role: TripMemberRole | null;
} {
  const directMatch = members.find((member) => member.userId === userId);
  if (directMatch) {
    return {
      status: directMatch.membershipStatus,
      role: directMatch.role,
    };
  }

  if (tripRow.owner_id === userId) {
    return {
      status: 'active',
      role: 'owner',
    };
  }

  const normalizedEmail = userEmail?.trim().toLowerCase();
  if (normalizedEmail) {
    const emailInvite = members.find(
      (member) =>
        member.membershipStatus === 'invited' &&
        member.invitedEmail !== null &&
        member.invitedEmail.trim().toLowerCase() === normalizedEmail,
    );
    if (emailInvite) {
      return {
        status: emailInvite.membershipStatus,
        role: emailInvite.role,
      };
    }
  }

  if (members.length === 1 && members[0].membershipStatus === 'invited' && members[0].userId === null) {
    return {
      status: members[0].membershipStatus,
      role: members[0].role,
    };
  }

  return {
    status: null,
    role: null,
  };
}

export async function fetchUserTripsWithMembers(
  userId: string,
  userEmail?: string,
  client?: SupabaseClientLike,
): Promise<Trip[]> {
  const supabase = getSupabaseClientOrThrow(client);

  // Fetch trips and their RLS-filtered members in a single PostgREST round-trip.
  const primaryRes = await supabase
    .from('trips')
    .select(TRIP_WITH_MEMBERS_SELECT)
    .order('created_at', { ascending: false });

  let rawTripsData: unknown = primaryRes.data;
  let tripsError = primaryRes.error;

  if (tripsError && isMissingOriginColumnError(tripsError)) {
    const legacyRes = await supabase
      .from('trips')
      .select(TRIP_WITH_MEMBERS_LEGACY_SELECT)
      .order('created_at', { ascending: false });
    rawTripsData = legacyRes.data;
    tripsError = legacyRes.error;
  }

  if (tripsError) {
    throw new Error(tripsError.message || 'Unable to load your trips.');
  }

  const tripRows = (Array.isArray(rawTripsData) ? rawTripsData : []) as DbTripRow[];
  if (tripRows.length === 0) {
    return [];
  }

  return tripRows.map((tripRow) => {
    const rawMembers = Array.isArray(tripRow.trip_members) ? tripRow.trip_members : [];
    const mappedMembers = rawMembers
      .map((memberRow) => mapDbTripMember(memberRow, tripRow))
      .sort((a, b) => {
        const roleDiff = ROLE_SORT_PRIORITY[a.role] - ROLE_SORT_PRIORITY[b.role];
        if (roleDiff !== 0) {
          return roleDiff;
        }
        return a.createdAt.localeCompare(b.createdAt);
      });

    const currentUserMembership = resolveCurrentUserMembership(
      mappedMembers,
      tripRow,
      userId,
      userEmail,
    );

    return {
      id: tripRow.id,
      ownerId: tripRow.owner_id,
      title: tripRow.title,
      origin: tripRow.origin ?? '',
      destination: tripRow.destination,
      description: tripRow.description,
      coverImageUrl: tripRow.cover_image_url,
      emoji: tripRow.emoji || '✈️',
      startDate: tripRow.start_date,
      endDate: tripRow.end_date,
      currency: tripRow.currency,
      status: tripRow.status,
      totalBudgetMinor: toSafeIntegerMinor(tripRow.total_budget_minor),
      createdAt: tripRow.created_at,
      updatedAt: tripRow.updated_at,
      members: mappedMembers,
      currentUserMembershipStatus: currentUserMembership.status,
      currentUserRole: currentUserMembership.role,
    };
  });
}

export async function createTrip(
  userId: string,
  input: CreateTripInput,
  client?: SupabaseClientLike,
): Promise<string> {
  const title = input.title.trim();
  const origin = input.origin?.trim() ?? '';
  const destination = input.destination.trim();
  const description = input.description.trim();
  const emoji = input.emoji.trim() || '✈️';
  const currency = input.currency.trim().toUpperCase();
  const rawCover = input.coverImageUrl?.trim() ?? '';
  const coverImageUrl = rawCover ? isSafeCoverImageUrl(rawCover) : null;

  if (!title) {
    throw new Error('Trip title is required.');
  }
  if (!destination) {
    throw new Error('Trip destination is required.');
  }
  if (!input.startDate || !input.endDate) {
    throw new Error('Trip start and end dates are required.');
  }
  if (input.endDate < input.startDate) {
    throw new Error('End date must be on or after the start date.');
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error('Currency must be a valid 3-letter ISO code (for example, USD).');
  }
  if (!Number.isSafeInteger(input.totalBudgetMinor) || input.totalBudgetMinor < 0) {
    throw new Error('Estimated budget must be a valid non-negative amount.');
  }
  if (rawCover && !coverImageUrl) {
    throw new Error('Cover photo URL must use https://, http://, or a curated destination path.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const basePayload = {
    owner_id: userId,
    title,
    destination,
    description,
    cover_image_url: coverImageUrl,
    emoji,
    start_date: input.startDate,
    end_date: input.endDate,
    currency,
    status: 'planning' as const,
    total_budget_minor: input.totalBudgetMinor,
  };

  // Database trigger handle_new_trip_owner() automatically creates the owner row in trip_members.
  let { data, error } = await supabase
    .from('trips')
    .insert({ ...basePayload, origin })
    .select('id')
    .single();

  if (error && isMissingOriginColumnError(error)) {
    const legacyInsert = await supabase
      .from('trips')
      .insert(basePayload)
      .select('id')
      .single();
    data = legacyInsert.data;
    error = legacyInsert.error;
  }

  if (error) {
    throw new Error(error.message || 'Unable to create trip.');
  }

  const inserted = data as { id: string } | null;
  if (!inserted?.id) {
    throw new Error('Trip was created, but no trip ID was returned.');
  }

  return inserted.id;
}

export async function updateTrip(
  tripId: string,
  input: UpdateTripInput,
  client?: SupabaseClientLike,
): Promise<void> {
  const title = input.title.trim();
  const origin = input.origin?.trim() ?? '';
  const destination = input.destination.trim();
  const description = input.description.trim();
  const emoji = input.emoji.trim() || '✈️';
  const rawCover = input.coverImageUrl?.trim() ?? '';
  const coverImageUrl = rawCover ? isSafeCoverImageUrl(rawCover) : null;

  if (!title) {
    throw new Error('Trip title is required.');
  }
  if (!destination) {
    throw new Error('Trip destination is required.');
  }
  if (!input.startDate || !input.endDate) {
    throw new Error('Trip start and end dates are required.');
  }
  if (input.endDate < input.startDate) {
    throw new Error('End date must be on or after the start date.');
  }
  if (input.status !== 'planning' && input.status !== 'ongoing' && input.status !== 'completed') {
    throw new Error('Select a valid trip status.');
  }
  if (!Number.isSafeInteger(input.totalBudgetMinor) || input.totalBudgetMinor < 0) {
    throw new Error('Estimated budget must be a valid non-negative amount.');
  }
  if (rawCover && !coverImageUrl) {
    throw new Error('Cover photo URL must use https://, http://, or a curated destination path.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const baseUpdate = {
    title,
    destination,
    description,
    cover_image_url: coverImageUrl,
    emoji,
    start_date: input.startDate,
    end_date: input.endDate,
    status: input.status,
    total_budget_minor: input.totalBudgetMinor,
  };

  let { data, error } = await supabase
    .from('trips')
    .update({ ...baseUpdate, origin })
    .eq('id', tripId)
    .select('id')
    .maybeSingle();

  if (error && isMissingOriginColumnError(error)) {
    const legacyUpdate = await supabase
      .from('trips')
      .update(baseUpdate)
      .eq('id', tripId)
      .select('id')
      .maybeSingle();
    data = legacyUpdate.data;
    error = legacyUpdate.error;
  }

  if (error) {
    throw new Error(error.message || 'Unable to update trip details.');
  }

  if (!data) {
    throw new Error('Unable to update this trip. Only active trip owners or admins can edit trip details.');
  }
}

export async function updateTripStatus(
  tripId: string,
  status: TripStatus,
  client?: SupabaseClientLike,
): Promise<void> {
  if (status !== 'planning' && status !== 'ongoing' && status !== 'completed') {
    throw new Error('Select a valid trip status.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('trips')
    .update({ status })
    .eq('id', tripId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Unable to update trip status.');
  }

  if (!data) {
    throw new Error('Only active trip owners or admins can change trip status.');
  }
}
