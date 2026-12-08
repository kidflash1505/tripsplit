import { isMissingRpcError } from '../lib/routeFormatting.ts';
import {
  getRegisteredSupabaseClient,
  type SupabaseClientLike,
} from '../lib/supabaseRegistry.ts';
import { parseThemePreference, type ThemePreference } from '../lib/theme.ts';

export async function fetchUserThemePreference(
  client?: SupabaseClientLike | null,
): Promise<ThemePreference | null> {
  const activeClient = client !== undefined ? client : getRegisteredSupabaseClient();
  if (!activeClient) {
    return null;
  }

  const { data, error } = await activeClient.rpc('get_my_theme_preference');
  if (error) {
    if (isMissingRpcError(error, 'get_my_theme_preference')) {
      return null;
    }
    // Fail softly so a missing migration or transient network blip never blocks login.
    return null;
  }

  return parseThemePreference(data);
}

export async function saveUserThemePreference(
  preference: ThemePreference,
  client?: SupabaseClientLike | null,
): Promise<boolean> {
  const activeClient = client !== undefined ? client : getRegisteredSupabaseClient();
  if (!activeClient) {
    return false;
  }

  const { error } = await activeClient.rpc('set_my_theme_preference', {
    p_mode: preference.mode,
    p_palette: preference.palette,
  });

  if (error) {
    if (isMissingRpcError(error, 'set_my_theme_preference')) {
      return false;
    }
    throw new Error(error.message || 'Unable to save theme preference.');
  }

  return true;
}
