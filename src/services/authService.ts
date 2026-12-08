import type { EmailOtpType, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { isValidEmail } from '../lib/memberRules.ts';

export interface AuthActionResult {
  error: string | null;
  emailNotConfirmed?: boolean;
}

export interface SignUpParams {
  email: string;
  password: string;
  fullName?: string;
}

export interface SignUpResult {
  error: string | null;
  needsEmailConfirmation: boolean;
  alreadyRegisteredHint?: boolean;
  session?: Session | null;
  user?: User | null;
}

export interface AuthCallbackSnapshot {
  key: string;
  callbackError: string | null;
  callbackErrorCode: string | null;
  callbackErrorDesc: string | null;
  tokenHash: string | null;
  otpType: string | null;
  hasPkceCode: boolean;
  hasHashTokens: boolean;
}

export interface AuthCallbackOutcome {
  verificationMessage: string | null;
  verificationError: string | null;
  hasPkceOrImplicitCallback: boolean;
}

export type SupabaseAuthClientLike = Pick<SupabaseClient, 'auth'>;

const EMAIL_NOT_CONFIRMED_PATTERN = /email not confirmed/i;

export function parseAuthCallbackLocation(
  search: string,
  hash: string,
): AuthCallbackSnapshot | null {
  const searchParams = new URLSearchParams(search);
  const hashString = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(hashString);

  const callbackError = searchParams.get('error') ?? hashParams.get('error');
  const callbackErrorCode = searchParams.get('error_code') ?? hashParams.get('error_code');
  const callbackErrorDesc =
    searchParams.get('error_description') ?? hashParams.get('error_description');
  const tokenHash = searchParams.get('token_hash');
  const otpType = searchParams.get('type');
  const pkceCode = searchParams.get('code');
  const hashAccessToken = hashParams.get('access_token');
  const hashRefreshToken = hashParams.get('refresh_token');

  const hasCallback = Boolean(
    callbackError ||
      callbackErrorCode ||
      callbackErrorDesc ||
      tokenHash ||
      pkceCode ||
      hashAccessToken ||
      hashRefreshToken,
  );

  if (!hasCallback) {
    return null;
  }

  const key = JSON.stringify({
    callbackError,
    callbackErrorCode,
    callbackErrorDesc,
    tokenHash,
    otpType,
    pkceCode,
    hashAccessToken,
    hashRefreshToken,
  });

  return {
    key,
    callbackError,
    callbackErrorCode,
    callbackErrorDesc,
    tokenHash,
    otpType,
    hasPkceCode: Boolean(pkceCode),
    hasHashTokens: Boolean(hashAccessToken || hashRefreshToken),
  };
}

export async function executeAuthCallback(
  client: SupabaseAuthClientLike,
  snapshot: AuthCallbackSnapshot,
  onClearUrlParams?: () => void,
): Promise<AuthCallbackOutcome> {
  let verificationMessage: string | null = null;
  let verificationError: string | null = null;

  try {
    if (snapshot.callbackError || snapshot.callbackErrorCode || snapshot.callbackErrorDesc) {
      if (snapshot.callbackErrorCode === 'otp_expired') {
        verificationError =
          'Your confirmation link has expired or was already used. Request a new verification email or sign in if already confirmed.';
      } else {
        verificationError =
          snapshot.callbackErrorDesc ??
          'Unable to complete email verification. Please request a new confirmation email.';
      }
      onClearUrlParams?.();
    }

    if (snapshot.tokenHash && (snapshot.otpType === 'signup' || snapshot.otpType === 'email')) {
      const { error: otpError } = await client.auth.verifyOtp({
        token_hash: snapshot.tokenHash,
        type: snapshot.otpType as EmailOtpType,
      });
      if (otpError) {
        verificationError = otpError.message;
      } else {
        verificationMessage = 'Email verified! You are now signed in.';
      }
      onClearUrlParams?.();
    }
  } catch (err) {
    verificationError =
      err instanceof Error ? err.message : 'Unable to complete email verification.';
    onClearUrlParams?.();
  }

  return {
    verificationMessage,
    verificationError,
    hasPkceOrImplicitCallback: snapshot.hasPkceCode || snapshot.hasHashTokens,
  };
}

export async function signUpWithEmail(
  client: SupabaseAuthClientLike | null,
  params: SignUpParams,
  options?: { emailRedirectTo?: string; configError?: string | null },
): Promise<SignUpResult> {
  if (!client) {
    return {
      error: options?.configError ?? 'Supabase client is not configured.',
      needsEmailConfirmation: false,
    };
  }

  const trimmedEmail = params.email.trim();
  if (!isValidEmail(trimmedEmail)) {
    return {
      error: 'Please enter a valid email address.',
      needsEmailConfirmation: false,
    };
  }

  if (params.password.length < 6) {
    return {
      error: 'Password must be at least 6 characters long.',
      needsEmailConfirmation: false,
    };
  }

  const trimmedName = params.fullName?.trim();
  const { data, error } = await client.auth.signUp({
    email: trimmedEmail,
    password: params.password,
    options: {
      emailRedirectTo: options?.emailRedirectTo,
      data: trimmedName ? { full_name: trimmedName } : undefined,
    },
  });

  if (error) {
    return {
      error: error.message,
      needsEmailConfirmation: false,
    };
  }

  if (!data.session) {
    const alreadyRegisteredHint = Boolean(
      data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0,
    );
    return {
      error: null,
      needsEmailConfirmation: true,
      alreadyRegisteredHint,
    };
  }

  return {
    error: null,
    needsEmailConfirmation: false,
    session: data.session,
    user: data.session.user,
  };
}

export async function signInWithEmail(
  client: SupabaseAuthClientLike | null,
  email: string,
  password: string,
  configError?: string | null,
): Promise<AuthActionResult & { session?: Session | null; user?: User | null }> {
  if (!client) {
    return {
      error: configError ?? 'Supabase client is not configured.',
    };
  }

  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    return {
      error: 'Email and password are required.',
    };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: trimmedEmail,
    password,
  });

  if (error) {
    const emailNotConfirmed =
      error.code === 'email_not_confirmed' || EMAIL_NOT_CONFIRMED_PATTERN.test(error.message);
    return {
      error: emailNotConfirmed
        ? 'Please verify your email address before signing in. Check your inbox or resend the confirmation email.'
        : error.message,
      emailNotConfirmed,
    };
  }

  if (!data.session) {
    return {
      error: 'Email verification is required before signing in.',
      emailNotConfirmed: true,
    };
  }

  return {
    error: null,
    session: data.session,
    user: data.session.user,
  };
}

export async function resendConfirmationForEmail(
  client: SupabaseAuthClientLike | null,
  email: string,
  options?: { emailRedirectTo?: string; configError?: string | null },
): Promise<AuthActionResult> {
  if (!client) {
    return {
      error: options?.configError ?? 'Supabase client is not configured.',
    };
  }

  const trimmedEmail = email.trim();
  if (!isValidEmail(trimmedEmail)) {
    return { error: 'Please enter a valid email address.' };
  }

  const { error } = await client.auth.resend({
    type: 'signup',
    email: trimmedEmail,
    options: options?.emailRedirectTo ? { emailRedirectTo: options.emailRedirectTo } : undefined,
  });

  return {
    error: error ? error.message : null,
  };
}

export async function signOutAccount(
  client: SupabaseAuthClientLike | null,
  configError?: string | null,
): Promise<AuthActionResult> {
  if (!client) {
    return {
      error: configError ?? 'Supabase client is not configured.',
    };
  }

  const { error } = await client.auth.signOut();
  return {
    error: error ? error.message : null,
  };
}
