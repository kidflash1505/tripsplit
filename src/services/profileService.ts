import {
  getSupabaseClientOrThrow,
  type SupabaseClientLike,
} from '../lib/supabaseRegistry.ts';
import type { Profile, UpdateProfileInput } from '../types/trip.ts';

interface DbProfileRow {
  id: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

const PROFILE_SELECT_COLUMNS = 'id, email, full_name, avatar_url, created_at, updated_at';

function mapDbProfile(row: DbProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchCurrentUserProfile(
  userId: string,
  client?: SupabaseClientLike,
): Promise<Profile | null> {
  const supabase = getSupabaseClientOrThrow(client);
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_SELECT_COLUMNS)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Unable to load your profile.');
  }

  if (!data) {
    return null;
  }

  return mapDbProfile(data as DbProfileRow);
}

export async function updateCurrentUserProfile(
  userId: string,
  input: UpdateProfileInput,
  client?: SupabaseClientLike,
): Promise<Profile> {
  const trimmedName = input.fullName.trim();
  if (!trimmedName) {
    throw new Error('Full name cannot be blank.');
  }

  const trimmedAvatar = input.avatarUrl?.trim() ?? '';
  let normalizedAvatarUrl: string | null = null;
  if (trimmedAvatar) {
    let parsed: URL;
    try {
      parsed = new URL(trimmedAvatar);
    } catch {
      throw new Error('Avatar URL must be a valid http:// or https:// web address.');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Avatar URL must use http:// or https://.');
    }
    normalizedAvatarUrl = parsed.toString();
  }

  const supabase = getSupabaseClientOrThrow(client);
  // Only update full_name and avatar_url; email and id are immutable under DB rules.
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: trimmedName,
      avatar_url: normalizedAvatarUrl,
    })
    .eq('id', userId)
    .select(PROFILE_SELECT_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message || 'Unable to update your profile.');
  }

  return mapDbProfile(data as DbProfileRow);
}
