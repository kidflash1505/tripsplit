import { isMissingRpcError } from '../lib/routeFormatting';
import { getSupabaseClient, isSupabaseConfigured, supabase } from '../lib/supabase';
import { parseThemePreference, type ThemePreference } from '../lib/theme';

export async function fetchUserThemePreference(): Promise<ThemePreference | null> {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }

  const { data, error } = await supabase.rpc('get_my_theme_preference');
  if (error) {
    if (isMissingRpcError(error, 'get_my_theme_preference')) {
      return null;
    }
    // Fail softly so a missing migration or transient network blip never blocks login.
    return null;
  }

  return parseThemePreference(data);
}

export async function saveUserThemePreference(preference: ThemePreference): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) {
    return false;
  }

  const client = getSupabaseClient();
  const { error } = await client.rpc('set_my_theme_preference', {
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
