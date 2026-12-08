import test from 'node:test';
import assert from 'node:assert/strict';
import {
  executeAuthCallback,
  parseAuthCallbackLocation,
  resendConfirmationForEmail,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
  type SupabaseAuthClientLike,
} from '../src/services/authService.ts';
import {
  fetchCurrentUserProfile,
  updateCurrentUserProfile,
} from '../src/services/profileService.ts';
import type { SupabaseClientLike } from '../src/lib/supabaseRegistry.ts';

function createMockAuthClient(overrides: Partial<SupabaseAuthClientLike['auth']> = {}): SupabaseAuthClientLike {
  const defaultAuth = {
    signUp: async () => ({ data: { session: null, user: null }, error: null }),
    signInWithPassword: async () => ({ data: { session: null, user: null }, error: null }),
    resend: async () => ({ data: {}, error: null }),
    signOut: async () => ({ error: null }),
    verifyOtp: async () => ({ data: {}, error: null }),
  };
  return {
    auth: { ...defaultAuth, ...overrides } as unknown as SupabaseAuthClientLike['auth'],
  };
}

test('signUpWithEmail validates email and password before calling Supabase', async () => {
  let called = false;
  const client = createMockAuthClient({
    signUp: (async () => {
      called = true;
      return { data: { session: null, user: null }, error: null };
    }) as unknown as SupabaseAuthClientLike['auth']['signUp'],
  });

  const badEmail = await signUpWithEmail(client, { email: 'not-an-email', password: 'password123' });
  assert.match(badEmail.error ?? '', /valid email/i);
  assert.equal(called, false);

  const shortPass = await signUpWithEmail(client, { email: 'a@example.com', password: '123' });
  assert.match(shortPass.error ?? '', /at least 6 characters/i);
  assert.equal(called, false);
});

test('signUpWithEmail handles email confirmation, duplicate account hint, and unconfigured client', async () => {
  const unconfigured = await signUpWithEmail(null, { email: 'a@example.com', password: 'secret!' }, { configError: 'Missing env' });
  assert.equal(unconfigured.error, 'Missing env');

  const confirmClient = createMockAuthClient({
    signUp: (async () => ({
      data: { session: null, user: { id: 'u1', identities: [] } },
      error: null,
    })) as unknown as SupabaseAuthClientLike['auth']['signUp'],
  });
  const duplicateRes = await signUpWithEmail(confirmClient, {
    email: 'existing@example.com',
    password: 'password123',
    fullName: 'Aarav',
  });
  assert.equal(duplicateRes.error, null);
  assert.equal(duplicateRes.needsEmailConfirmation, true);
  assert.equal(duplicateRes.alreadyRegisteredHint, true);

  const instantClient = createMockAuthClient({
    signUp: (async () => ({
      data: { session: { access_token: 'tok', user: { id: 'u2', email: 'new@example.com' } }, user: { id: 'u2' } },
      error: null,
    })) as unknown as SupabaseAuthClientLike['auth']['signUp'],
  });
  const ok = await signUpWithEmail(instantClient, {
    email: 'new@example.com',
    password: 'password123',
    fullName: 'Meera',
  });
  assert.equal(ok.error, null);
  assert.equal(ok.needsEmailConfirmation, false);
  assert.equal(ok.user?.id, 'u2');
});

test('signInWithEmail maps unconfirmed email, invalid credentials, and successful login', async () => {
  const emptyRes = await signInWithEmail(createMockAuthClient(), '   ', '');
  assert.match(emptyRes.error ?? '', /required/i);

  const unconfirmedClient = createMockAuthClient({
    signInWithPassword: (async () => ({
      data: { session: null, user: null },
      error: { code: 'email_not_confirmed', message: 'Email not confirmed' },
    })) as unknown as SupabaseAuthClientLike['auth']['signInWithPassword'],
  });
  const unconfirmed = await signInWithEmail(unconfirmedClient, 'user@example.com', 'password123');
  assert.equal(unconfirmed.emailNotConfirmed, true);
  assert.match(unconfirmed.error ?? '', /verify your email/i);

  const okClient = createMockAuthClient({
    signInWithPassword: (async () => ({
      data: { session: { access_token: 't1', user: { id: 'u1' } }, user: { id: 'u1' } },
      error: null,
    })) as unknown as SupabaseAuthClientLike['auth']['signInWithPassword'],
  });
  const ok = await signInWithEmail(okClient, 'user@example.com', 'password123');
  assert.equal(ok.error, null);
  assert.equal(ok.user?.id, 'u1');
});

test('parseAuthCallbackLocation and executeAuthCallback handle OTP, PKCE, and expired links', async () => {
  assert.equal(parseAuthCallbackLocation('', ''), null);

  const expiredSnap = parseAuthCallbackLocation('?error=access_denied&error_code=otp_expired', '');
  assert.ok(expiredSnap);
  let cleared = false;
  const expiredOutcome = await executeAuthCallback(createMockAuthClient(), expiredSnap, () => {
    cleared = true;
  });
  assert.equal(cleared, true);
  assert.match(expiredOutcome.verificationError ?? '', /expired/i);

  const otpSnap = parseAuthCallbackLocation('?token_hash=abc123&type=signup', '');
  assert.ok(otpSnap);
  const otpOutcome = await executeAuthCallback(createMockAuthClient(), otpSnap);
  assert.equal(otpOutcome.verificationError, null);
  assert.match(otpOutcome.verificationMessage ?? '', /verified/i);

  const pkceSnap = parseAuthCallbackLocation('?code=pkce_xyz', '');
  assert.ok(pkceSnap?.hasPkceCode);
  const hashSnap = parseAuthCallbackLocation('', '#access_token=a&refresh_token=b');
  assert.ok(hashSnap?.hasHashTokens);
});

test('resendConfirmationForEmail and signOutAccount handle errors and success', async () => {
  const badEmail = await resendConfirmationForEmail(createMockAuthClient(), 'bad');
  assert.match(badEmail.error ?? '', /valid email/i);

  const resendOk = await resendConfirmationForEmail(createMockAuthClient(), 'ok@example.com', {
    emailRedirectTo: 'https://tripsplit-one-kappa.vercel.app',
  });
  assert.equal(resendOk.error, null);

  const signOutErr = await signOutAccount(
    createMockAuthClient({
      signOut: (async () => ({ error: { message: 'Network timeout' } })) as unknown as SupabaseAuthClientLike['auth']['signOut'],
    }),
  );
  assert.equal(signOutErr.error, 'Network timeout');
});

test('profileService loads and validates profile updates including avatar URL security', async () => {
  const capturedUpdates: Array<Record<string, unknown>> = [];
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: 'u1',
              email: 'aarav@example.com',
              full_name: 'Aarav Sharma',
              avatar_url: 'https://example.com/a.jpg',
              created_at: '2026-12-01T00:00:00Z',
              updated_at: '2026-12-01T00:00:00Z',
            },
            error: null,
          }),
        }),
      }),
      update: (payload: Record<string, unknown>) => {
        capturedUpdates.push(payload);
        return {
          eq: () => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: 'u1',
                  email: 'aarav@example.com',
                  full_name: payload.full_name,
                  avatar_url: payload.avatar_url,
                  created_at: '2026-12-01T00:00:00Z',
                  updated_at: '2026-12-02T00:00:00Z',
                },
                error: null,
              }),
            }),
          }),
        };
      },
    }),
    rpc: async () => ({ data: null, error: null }),
  } as unknown as SupabaseClientLike;

  const profile = await fetchCurrentUserProfile('u1', mockClient);
  assert.equal(profile?.fullName, 'Aarav Sharma');

  await assert.rejects(
    () => updateCurrentUserProfile('u1', { fullName: '   ', avatarUrl: null }, mockClient),
    /blank/i,
  );
  await assert.rejects(
    () => updateCurrentUserProfile('u1', { fullName: 'Aarav', avatarUrl: 'javascript:alert(1)' }, mockClient),
    /http:\/\/ or https:\/\//i,
  );

  const updated = await updateCurrentUserProfile(
    'u1',
    { fullName: '  Aarav S.  ', avatarUrl: 'https://example.com/pic.png' },
    mockClient,
  );
  assert.equal(updated.fullName, 'Aarav S.');
  assert.deepEqual(capturedUpdates.at(-1), {
    full_name: 'Aarav S.',
    avatar_url: 'https://example.com/pic.png',
  });
});
