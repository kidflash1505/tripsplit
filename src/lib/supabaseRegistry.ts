import type { SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export type SupabaseClientLike = Pick<SupabaseClient, 'from' | 'rpc'>;

let registeredClient: SupabaseClient | null = null;
let registeredConfigError: string | null = null;

export function registerSupabaseClient(
  client: SupabaseClient | null,
  configError: string | null,
): void {
  registeredClient = client;
  registeredConfigError = configError;
}

export function getRegisteredSupabaseClient(): SupabaseClient | null {
  return registeredClient;
}

export function getSupabaseClientOrThrow(override?: SupabaseClientLike): SupabaseClientLike {
  if (override) {
    return override;
  }
  if (!registeredClient) {
    throw new Error(registeredConfigError ?? 'Supabase client is not configured.');
  }
  return registeredClient;
}
