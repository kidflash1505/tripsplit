import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { registerSupabaseClient } from './supabaseRegistry.ts';

const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
const supabaseUrl = metaEnv?.VITE_SUPABASE_URL?.trim() ?? '';
const supabasePublishableKey = metaEnv?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

export function validateSupabaseConfig(url: string, publishableKey: string): string | null {
  const missingVars: string[] = [];

  if (!url) {
    missingVars.push('VITE_SUPABASE_URL');
  }
  if (!publishableKey) {
    missingVars.push('VITE_SUPABASE_PUBLISHABLE_KEY');
  }

  if (missingVars.length > 0) {
    return `Missing required environment variable(s): ${missingVars.join(', ')}.`;
  }

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return 'VITE_SUPABASE_URL must use http:// or https://.';
    }
  } catch {
    return 'VITE_SUPABASE_URL must be a valid URL (for example, https://your-project-ref.supabase.co).';
  }

  if (publishableKey.startsWith('sb_secret_')) {
    return 'VITE_SUPABASE_PUBLISHABLE_KEY cannot use a secret or service-role key in browser code.';
  }

  return null;
}

export const supabaseConfigError: string | null = validateSupabaseConfig(
  supabaseUrl,
  supabasePublishableKey,
);

export const isSupabaseConfigured: boolean = supabaseConfigError === null;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'tripsplit-auth-session',
      },
    })
  : null;

registerSupabaseClient(supabase, supabaseConfigError);

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(supabaseConfigError ?? 'Supabase client is not configured.');
  }
  return supabase;
}
