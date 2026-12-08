import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { readPendingJoinCode } from '../lib/joinRoute';
import { isSupabaseConfigured, supabase, supabaseConfigError } from '../lib/supabase';
import {
  executeAuthCallback,
  parseAuthCallbackLocation,
  resendConfirmationForEmail,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
  type AuthActionResult,
  type AuthCallbackOutcome,
  type AuthCallbackSnapshot,
  type SignUpParams,
  type SignUpResult,
} from '../services/authService';

export type { AuthActionResult, SignUpParams, SignUpResult };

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

function captureUrlCallbackSnapshot(): AuthCallbackSnapshot | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return parseAuthCallbackLocation(window.location.search, window.location.hash);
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
  activeCallbackPromise = executeAuthCallback(client, targetSnapshot, clearAuthUrlParams);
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

  const signUp = useCallback(async (params: SignUpParams): Promise<SignUpResult> => {
    const result = await signUpWithEmail(supabase, params, {
      emailRedirectTo: buildAuthEmailRedirectTo(),
      configError: supabaseConfigError,
    });
    if (result.session) {
      setSession(result.session);
      setUser(result.session.user);
    }
    return {
      error: result.error,
      needsEmailConfirmation: result.needsEmailConfirmation,
      alreadyRegisteredHint: result.alreadyRegisteredHint,
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    const result = await signInWithEmail(supabase, email, password, supabaseConfigError);
    if (result.session) {
      setSession(result.session);
      setUser(result.session.user);
      setVerificationError(null);
    }
    return {
      error: result.error,
      emailNotConfirmed: result.emailNotConfirmed,
    };
  }, []);

  const resendConfirmationEmail = useCallback(async (email: string): Promise<AuthActionResult> => {
    return resendConfirmationForEmail(supabase, email, {
      emailRedirectTo: buildAuthEmailRedirectTo(),
      configError: supabaseConfigError,
    });
  }, []);

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    const result = await signOutAccount(supabase, supabaseConfigError);
    if (!result.error) {
      setSession(null);
      setUser(null);
      setVerificationMessage(null);
    }
    return result;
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
