import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { EmailOtpType, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { readPendingJoinCode } from '../lib/joinRoute';
import { isSupabaseConfigured, supabase, supabaseConfigError } from '../lib/supabase';

function buildAuthEmailRedirectTo(): string | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  const url = new URL(window.location.origin);
  const pendingCode = readPendingJoinCode();
  if (pendingCode) {
    url.searchParams.set('join', pendingCode);
  }
  return url.toString();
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
}

export interface AuthActionResult {
  error: string | null;
  emailNotConfirmed?: boolean;
}

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isConfigured: boolean;
  configError: string | null;
  verificationMessage: string | null;
  verificationError: string | null;
  clearVerificationFeedback: () => void;
  signUp: (params: SignUpParams) => Promise<SignUpResult>;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  resendConfirmationEmail: (email: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const EMAIL_NOT_CONFIRMED_PATTERN = /email not confirmed/i;

interface AuthCallbackSnapshot {
  key: string;
  callbackError: string | null;
  callbackErrorCode: string | null;
  callbackErrorDesc: string | null;
  tokenHash: string | null;
  otpType: string | null;
  hasPkceCode: boolean;
  hasHashTokens: boolean;
}

interface AuthCallbackOutcome {
  verificationMessage: string | null;
  verificationError: string | null;
  hasPkceOrImplicitCallback: boolean;
}

function captureUrlCallbackSnapshot(): AuthCallbackSnapshot | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const searchParams = new URLSearchParams(window.location.search);
  const hashString = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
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

function clearAuthUrlParams(): void {
  if (typeof window === 'undefined') {
    return;
  }

  const url = new URL(window.location.href);
  const authQueryKeys = ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description'];
  let modified = false;

  for (const key of authQueryKeys) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      modified = true;
    }
  }

  const hash = url.hash ?? '';
  if (
    hash.includes('access_token=') ||
    hash.includes('refresh_token=') ||
    hash.includes('error=') ||
    hash.includes('error_description=')
  ) {
    url.hash = '';
    modified = true;
  }

  if (modified) {
    const cleanSearch = url.searchParams.toString();
    const nextUrl = `${url.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${url.hash}`;
    window.history.replaceState({}, document.title, nextUrl);
  }
}

// Capture any callback params synchronously at module load so React StrictMode's
// mount -> cleanup -> mount cycle shares one verification execution and result.
const initialLoadCallbackSnapshot: AuthCallbackSnapshot | null = captureUrlCallbackSnapshot();
let activeCallbackKey: string | null = null;
let activeCallbackPromise: Promise<AuthCallbackOutcome> | null = null;

function processAuthCallbackOnce(client: SupabaseClient): Promise<AuthCallbackOutcome> {
  const targetSnapshot = captureUrlCallbackSnapshot() ?? initialLoadCallbackSnapshot;

  if (!targetSnapshot) {
    return Promise.resolve({
      verificationMessage: null,
      verificationError: null,
      hasPkceOrImplicitCallback: false,
    });
  }

  if (activeCallbackPromise && activeCallbackKey === targetSnapshot.key) {
    return activeCallbackPromise;
  }

  activeCallbackKey = targetSnapshot.key;
  activeCallbackPromise = (async (): Promise<AuthCallbackOutcome> => {
    let verificationMessage: string | null = null;
    let verificationError: string | null = null;

    try {
      if (
        targetSnapshot.callbackError ||
        targetSnapshot.callbackErrorCode ||
        targetSnapshot.callbackErrorDesc
      ) {
        if (targetSnapshot.callbackErrorCode === 'otp_expired') {
          verificationError =
            'Your confirmation link has expired or was already used. Request a new verification email or sign in if already confirmed.';
        } else {
          verificationError =
            targetSnapshot.callbackErrorDesc ??
            'Unable to complete email verification. Please request a new confirmation email.';
        }
        clearAuthUrlParams();
      }

      if (
        targetSnapshot.tokenHash &&
        (targetSnapshot.otpType === 'signup' || targetSnapshot.otpType === 'email')
      ) {
        const { error: otpError } = await client.auth.verifyOtp({
          token_hash: targetSnapshot.tokenHash,
          type: targetSnapshot.otpType as EmailOtpType,
        });
        if (otpError) {
          verificationError = otpError.message;
        } else {
          verificationMessage = 'Email verified! You are now signed in.';
        }
        clearAuthUrlParams();
      }
    } catch (err) {
      verificationError =
        err instanceof Error ? err.message : 'Unable to complete email verification.';
      clearAuthUrlParams();
    }

    return {
      verificationMessage,
      verificationError,
      hasPkceOrImplicitCallback: targetSnapshot.hasPkceCode || targetSnapshot.hasHashTokens,
    };
  })();

  return activeCallbackPromise;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const clearVerificationFeedback = useCallback(() => {
    setVerificationMessage(null);
    setVerificationError(null);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    let isInitialBootstrapComplete = false;
    const client = supabase;

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted || !isInitialBootstrapComplete) {
        return;
      }
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (event === 'SIGNED_OUT') {
        setVerificationMessage(null);
      }
    });

    const initializeSession = async () => {
      try {
        const callbackOutcome = await processAuthCallbackOnce(client);
        const { data, error } = await client.auth.getSession();
        if (!isMounted) {
          return;
        }

        let nextVerificationMessage = callbackOutcome.verificationMessage;
        let nextVerificationError = callbackOutcome.verificationError;

        if (error) {
          nextVerificationError = nextVerificationError ?? error.message;
        } else {
          setSession(data.session);
          setUser(data.session?.user ?? null);

          if (callbackOutcome.hasPkceOrImplicitCallback) {
            if (data.session && !nextVerificationError && !nextVerificationMessage) {
              nextVerificationMessage = 'Email verified! Welcome to TripSplit.';
            }
            clearAuthUrlParams();
          }
        }

        if (nextVerificationMessage) {
          setVerificationMessage(nextVerificationMessage);
        }
        if (nextVerificationError) {
          setVerificationError(nextVerificationError);
        }
      } catch (err) {
        if (isMounted) {
          setVerificationError(
            err instanceof Error ? err.message : 'Unable to restore authentication session.',
          );
        }
      } finally {
        if (isMounted) {
          isInitialBootstrapComplete = true;
          setIsLoading(false);
        }
      }
    };

    void initializeSession();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback(
    async ({ email, password, fullName }: SignUpParams): Promise<SignUpResult> => {
      if (!supabase) {
        return {
          error: supabaseConfigError ?? 'Supabase client is not configured.',
          needsEmailConfirmation: false,
        };
      }

      const trimmedEmail = email.trim();
      const trimmedName = fullName?.trim();
      const emailRedirectTo = buildAuthEmailRedirectTo();

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo,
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

      setSession(data.session);
      setUser(data.session.user);
      return {
        error: null,
        needsEmailConfirmation: false,
      };
    },
    [],
  );

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    if (!supabase) {
      return {
        error: supabaseConfigError ?? 'Supabase client is not configured.',
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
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

    setSession(data.session);
    setUser(data.session.user);
    setVerificationError(null);
    return { error: null };
  }, []);

  const resendConfirmationEmail = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!supabase) {
      return {
        error: supabaseConfigError ?? 'Supabase client is not configured.',
      };
    }

    const emailRedirectTo = buildAuthEmailRedirectTo();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: emailRedirectTo ? { emailRedirectTo } : undefined,
    });

    return {
      error: error ? error.message : null,
    };
  }, []);

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    if (!supabase) {
      return {
        error: supabaseConfigError ?? 'Supabase client is not configured.',
      };
    }

    const { error } = await supabase.auth.signOut();
    if (error) {
      return { error: error.message };
    }

    setSession(null);
    setUser(null);
    setVerificationMessage(null);
    return { error: null };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isLoading,
      isConfigured: isSupabaseConfigured,
      configError: supabaseConfigError,
      verificationMessage,
      verificationError,
      clearVerificationFeedback,
      signUp,
      signIn,
      resendConfirmationEmail,
      signOut,
    }),
    [
      user,
      session,
      isLoading,
      verificationMessage,
      verificationError,
      clearVerificationFeedback,
      signUp,
      signIn,
      resendConfirmationEmail,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
