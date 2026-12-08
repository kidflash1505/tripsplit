import { isValidEmail, normalizeEmail, validateAttendanceWindow } from '../lib/memberRules.ts';
import {
  getSupabaseClientOrThrow,
  type SupabaseClientLike,
  type SupabaseErrorLike,
} from '../lib/supabaseRegistry.ts';
import type {
  InviteTripMemberInput,
  ReinstateMemberOptions,
  TripMember,
  TripStop,
  UpdateMemberAttendanceInput,
} from '../types/trip.ts';

function mapMemberServiceError(err: SupabaseErrorLike | null | undefined, fallback: string): Error {
  const code = err?.code;
  const message = err?.message ?? '';
  const lower = message.toLowerCase();

  if (code === '23505') {
    if (lower.includes('trip_members_trip_email_uidx')) {
      return new Error('An invitation for this email address already exists on this trip.');
    }
    if (lower.includes('trip_members_trip_user_uidx')) {
      return new Error('This user is already a member of this trip.');
    }
    return new Error('A duplicate membership or invitation already exists for this trip.');
  }

  if (code === '42501') {
    if (lower.includes('verified email')) {
      return new Error(
        'Please confirm your email address in your inbox before accepting an email-based trip invitation.',
      );
    }
    if (lower.includes('removed')) {
      return new Error(
        'Your membership on this trip was removed and cannot be reactivated via invitation. Ask the trip owner or admin to reinstate you.',
      );
    }
    if (lower.includes('owner')) {
      return new Error(message || 'You do not have permission to change the trip owner.');
    }
    return new Error(message || fallback);
  }

  if (code === 'P0002') {
    return new Error(
      'No matching pending invitation was found. Ask the trip owner or admin to verify the invited email address.',
    );
  }

  if (code === '23503') {
    return new Error('The selected attendance stop is no longer available on this trip.');
  }

  if (code === '23514') {
    return new Error(message || 'Attendance dates or stops violate trip membership rules.');
  }

  return new Error(message || fallback);
}

export async function inviteTripMember(
  tripId: string,
  input: InviteTripMemberInput,
  context: {
    existingMembers: TripMember[];
    currentUserEmail?: string;
    stops: TripStop[];
  },
  client?: SupabaseClientLike,
): Promise<string> {
  const displayName = input.displayName.trim();
  if (!displayName) {
    throw new Error('Member full name is required.');
  }

  if (!isValidEmail(input.invitedEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  const normalizedEmail = normalizeEmail(input.invitedEmail);
  if (context.currentUserEmail && normalizeEmail(context.currentUserEmail) === normalizedEmail) {
    throw new Error('You are already on this trip and cannot invite your own email address.');
  }

  const duplicateInvite = context.existingMembers.some(
    (member) =>
      member.invitedEmail !== null && normalizeEmail(member.invitedEmail) === normalizedEmail,
  );
  if (duplicateInvite) {
    throw new Error('An invitation for this email address already exists on this trip.');
  }

  if (input.role !== 'admin' && input.role !== 'member') {
    throw new Error('Invited members must use the Admin or Member role.');
  }

  const attendanceError = validateAttendanceWindow(
    {
      joinDate: input.joinDate,
      leaveDate: input.leaveDate,
      joinStopId: input.joinStopId,
      leaveStopId: input.leaveStopId,
    },
    context.stops,
  );
  if (attendanceError) {
    throw new Error(attendanceError);
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('trip_members')
    .insert({
      trip_id: tripId,
      user_id: null,
      invited_email: normalizedEmail,
      display_name: displayName,
      avatar_url: null,
      role: input.role,
      membership_status: 'invited',
      join_date: input.joinDate,
      leave_date: input.leaveDate,
      join_stop_id: input.joinStopId,
      leave_stop_id: input.leaveStopId,
      joined_at: null,
    })
    .select('id')
    .single();

  if (error) {
    throw mapMemberServiceError(error, 'Unable to create trip invitation.');
  }

  const inserted = data as { id: string } | null;
  if (!inserted?.id) {
    throw new Error('Invitation was created, but no member ID was returned.');
  }

  return inserted.id;
}

export async function acceptTripInvitation(
  tripId: string,
  client?: SupabaseClientLike,
): Promise<string> {
  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase.rpc('accept_trip_invite', {
    p_trip_id: tripId,
  });

  if (error) {
    throw mapMemberServiceError(error, 'Unable to accept trip invitation.');
  }

  if (typeof data !== 'string' || !data) {
    throw new Error('Invitation accepted, but no member ID was returned.');
  }

  return data;
}

export async function updateTripMemberRole(
  tripId: string,
  memberId: string,
  nextRole: 'admin' | 'member',
  client?: SupabaseClientLike,
): Promise<void> {
  if (nextRole !== 'admin' && nextRole !== 'member') {
    throw new Error('Role must be Admin or Member.');
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('trip_members')
    .update({ role: nextRole })
    .eq('trip_id', tripId)
    .eq('id', memberId)
    .neq('role', 'owner')
    .neq('membership_status', 'removed')
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapMemberServiceError(error, 'Unable to update member role.');
  }

  if (!data) {
    throw new Error(
      'Unable to change this member role. Only the trip owner can modify roles for active or invited members.',
    );
  }
}

export async function updateTripMemberAttendance(
  tripId: string,
  memberId: string,
  input: UpdateMemberAttendanceInput,
  stops: TripStop[],
  client?: SupabaseClientLike,
): Promise<void> {
  const attendanceError = validateAttendanceWindow(input, stops);
  if (attendanceError) {
    throw new Error(attendanceError);
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('trip_members')
    .update({
      join_date: input.joinDate,
      leave_date: input.leaveDate,
      join_stop_id: input.joinStopId,
      leave_stop_id: input.leaveStopId,
    })
    .eq('trip_id', tripId)
    .eq('id', memberId)
    .neq('membership_status', 'removed')
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapMemberServiceError(error, 'Unable to update member attendance.');
  }

  if (!data) {
    throw new Error(
      'Unable to update member attendance. You may lack permission or the member record changed.',
    );
  }
}

export async function removeTripMember(
  tripId: string,
  member: TripMember,
  client?: SupabaseClientLike,
): Promise<void> {
  if (member.role === 'owner') {
    throw new Error('The trip owner cannot be removed from the trip.');
  }

  if (member.membershipStatus === 'removed') {
    throw new Error('This member has already been removed from the trip.');
  }

  const supabase = getSupabaseClientOrThrow(client);

  if (member.membershipStatus === 'invited') {
    const { data, error } = await supabase
      .from('trip_members')
      .delete()
      .eq('trip_id', tripId)
      .eq('id', member.id)
      .eq('membership_status', 'invited')
      .select('id')
      .maybeSingle();

    if (error) {
      throw mapMemberServiceError(error, 'Unable to cancel invitation.');
    }

    if (!data) {
      throw new Error(
        'Unable to cancel this invitation. You may lack permission or the invitee already joined.',
      );
    }
    return;
  }

  const { data, error } = await supabase
    .from('trip_members')
    .update({ membership_status: 'removed' })
    .eq('trip_id', tripId)
    .eq('id', member.id)
    .eq('membership_status', 'active')
    .neq('role', 'owner')
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapMemberServiceError(error, 'Unable to remove trip member.');
  }

  if (!data) {
    throw new Error(
      'Unable to remove this member. You may lack permission or their status already changed.',
    );
  }
}

export async function reinstateTripMember(
  tripId: string,
  member: TripMember,
  stops: TripStop[],
  options?: ReinstateMemberOptions,
  client?: SupabaseClientLike,
): Promise<void> {
  if (member.role === 'owner') {
    throw new Error('The trip owner is already active.');
  }

  if (member.membershipStatus !== 'removed') {
    throw new Error('Only removed members can be reinstated.');
  }

  if (!member.userId && !member.invitedEmail) {
    throw new Error(
      'This removed member no longer has a linked account or invited email and cannot be reinstated.',
    );
  }

  const effectiveAttendance: UpdateMemberAttendanceInput = options?.repairAttendance ?? {
    joinDate: member.joinDate,
    leaveDate: member.leaveDate,
    joinStopId: member.joinStopId,
    leaveStopId: member.leaveStopId,
  };

  const attendanceError = validateAttendanceWindow(effectiveAttendance, stops);
  if (attendanceError) {
    throw new Error(
      `Cannot reinstate ${member.displayName} because their attendance window conflicts with the current route: ${attendanceError}`,
    );
  }

  const nextStatus = member.userId ? 'active' : 'invited';
  const nextJoinedAt =
    nextStatus === 'active' ? (member.joinedAt ?? new Date().toISOString()) : null;

  const updatePayload: {
    membership_status: 'active' | 'invited';
    joined_at: string | null;
    join_date?: string | null;
    leave_date?: string | null;
    join_stop_id?: string | null;
    leave_stop_id?: string | null;
  } = {
    membership_status: nextStatus,
    joined_at: nextJoinedAt,
  };

  if (options?.repairAttendance) {
    updatePayload.join_date = options.repairAttendance.joinDate;
    updatePayload.leave_date = options.repairAttendance.leaveDate;
    updatePayload.join_stop_id = options.repairAttendance.joinStopId;
    updatePayload.leave_stop_id = options.repairAttendance.leaveStopId;
  }

  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('trip_members')
    .update(updatePayload)
    .eq('trip_id', tripId)
    .eq('id', member.id)
    .eq('membership_status', 'removed')
    .neq('role', 'owner')
    .select('id')
    .maybeSingle();

  if (error) {
    throw mapMemberServiceError(error, 'Unable to reinstate member.');
  }

  if (!data) {
    throw new Error(
      'Unable to reinstate this member. You may lack permission or the member record changed.',
    );
  }
}

export async function leaveTripMembership(
  tripId: string,
  leaveDate?: string | null,
  client?: SupabaseClientLike,
): Promise<string> {
  const supabase = getSupabaseClientOrThrow(client);
  const trimmedLeaveDate = leaveDate?.trim() || null;

  const { data, error } = await supabase.rpc('leave_trip', {
    p_trip_id: tripId,
    p_leave_date: trimmedLeaveDate,
  });

  if (error) {
    throw mapMemberServiceError(error, 'Unable to leave this trip.');
  }

  if (typeof data !== 'string' || !data) {
    throw new Error('Membership updated, but no member ID was returned.');
  }

  return data;
}
