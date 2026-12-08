import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTripInviteCode,
  INVITE_CODES_MIGRATION_MISSING_MESSAGE,
  listTripInviteCodes,
  previewTripInviteCode,
  redeemTripInviteCode,
  revokeTripInviteCode,
} from '../src/services/inviteCodesService.ts';
import {
  fetchUserThemePreference,
  saveUserThemePreference,
} from '../src/services/themeService.ts';
import type { SupabaseClientLike } from '../src/lib/supabaseRegistry.ts';

function mockRpcClient(
  handler: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>,
): SupabaseClientLike {
  return {
    from: () => {
      throw new Error('Unexpected table call');
    },
    rpc: handler,
  } as unknown as SupabaseClientLike;
}

test('createTripInviteCode validates limits, formats code, and handles missing migration 004', async () => {
  const client = mockRpcClient(async (fn, args) => {
    if (fn === 'create_trip_invite_code' && args?.p_trip_id === 'missing-004') {
      return { data: null, error: { code: 'PGRST202', message: 'Could not find function create_trip_invite_code' } };
    }
    if (fn === 'create_trip_invite_code' && args?.p_trip_id === 'unauth') {
      return { data: null, error: { code: '42501', message: 'Only owner or admin can create invite codes' } };
    }
    return {
      data: {
        id: 'ic-1',
        code: 'K7M9P4X2QR',
        code_prefix: 'K7M9',
        label: 'College friends',
        expires_at: '2026-12-20T00:00:00Z',
        max_uses: 10,
        use_count: 0,
        created_at: '2026-12-08T00:00:00Z',
      },
      error: null,
    };
  });

  await assert.rejects(
    () => createTripInviteCode('t1', { expiresInHours: 0, maxUses: 5 }, client),
    /between 1 hour and 1 year/i,
  );
  await assert.rejects(
    () => createTripInviteCode('t1', { expiresInHours: 24, maxUses: 1001 }, client),
    /between 1 and 1,000/i,
  );
  await assert.rejects(
    () => createTripInviteCode('missing-004', { expiresInHours: 24, maxUses: 5 }, client),
    new RegExp(INVITE_CODES_MIGRATION_MISSING_MESSAGE.slice(0, 30)),
  );
  await assert.rejects(
    () => createTripInviteCode('unauth', { expiresInHours: 24, maxUses: 5 }, client),
    /only owner or admin/i,
  );

  const created = await createTripInviteCode('t1', { expiresInHours: 24, maxUses: 10, label: '  College friends  ' }, client);
  assert.equal(created.code, 'K7M9P-4X2QR');
  assert.equal(created.maxUses, 10);
});

test('previewTripInviteCode sanitizes unsafe cover URLs and handles empty/expired/revoked codes', async () => {
  const client = mockRpcClient(async (_fn, args) => {
    if (args?.p_code === 'EXPIRED123') {
      return { data: { status: 'expired', message: 'Code expired', trip: null }, error: null };
    }
    return {
      data: {
        status: 'valid',
        message: 'Ready to join',
        remaining_uses: 3,
        trip: {
          title: 'Rajasthan Trail',
          destination: 'Jaipur',
          emoji: '🏰',
          cover_image_url: 'javascript:evil()',
          start_date: '2026-12-10',
          end_date: '2026-12-16',
          active_member_count: 4,
        },
      },
      error: null,
    };
  });

  const emptyPreview = await previewTripInviteCode('   ', client);
  assert.equal(emptyPreview.status, 'invalid');

  const expired = await previewTripInviteCode('EXPIRED-123', client);
  assert.equal(expired.status, 'expired');

  const valid = await previewTripInviteCode('K7M9P-4X2QR', client);
  assert.equal(valid.status, 'valid');
  assert.equal(valid.trip?.coverImageUrl, null);
  assert.equal(valid.trip?.activeMemberCount, 4);
  assert.equal(valid.remainingUses, 3);
});

test('redeemTripInviteCode validates dates, handles duplicate join 23505, and returns membership', async () => {
  const client = mockRpcClient(async (_fn, args) => {
    if (args?.p_code === 'DUPECODE99') {
      return { data: null, error: { code: '23505', message: 'Already a member of this trip' } };
    }
    return { data: { trip_id: 't1', member_id: 'm9' }, error: null };
  });

  await assert.rejects(() => redeemTripInviteCode('123', undefined, client), /valid trip invite code/i);
  await assert.rejects(
    () => redeemTripInviteCode('K7M9P-4X2QR', { joinDate: '2026-12-15', leaveDate: '2026-12-10' }, client),
    /cannot be earlier/i,
  );
  await assert.rejects(() => redeemTripInviteCode('DUPECODE99', undefined, client), /already a member/i);

  const joined = await redeemTripInviteCode(
    'K7M9P-4X2QR',
    { joinDate: '2026-12-12', leaveDate: '2026-12-15' },
    client,
  );
  assert.deepEqual(joined, { tripId: 't1', memberId: 'm9', role: 'member' });

  const listed = await listTripInviteCodes(
    't1',
    mockRpcClient(async () => ({
      data: [{ id: 'ic-1', code_prefix: 'K7M9', label: 'VIP', use_count: 2, status: 'active' }],
      error: null,
    })),
  );
  assert.equal(listed.length, 1);
  assert.equal(listed[0].status, 'active');

  await revokeTripInviteCode('ic-1', mockRpcClient(async () => ({ data: null, error: null })));
});

test('themeService degrades gracefully when migration 004 is absent and persists valid themes', async () => {
  assert.equal(await fetchUserThemePreference(null), null);
  assert.equal(await saveUserThemePreference({ mode: 'dark', palette: 'ocean' }, null), false);

  const missingRpcClient = mockRpcClient(async (fn) => ({
    data: null,
    error: { code: 'PGRST202', message: `Could not find function ${fn}` },
  }));
  assert.equal(await fetchUserThemePreference(missingRpcClient), null);
  assert.equal(await saveUserThemePreference({ mode: 'dark', palette: 'ocean' }, missingRpcClient), false);

  const okClient = mockRpcClient(async (fn) =>
    fn === 'get_my_theme_preference'
      ? { data: { mode: 'dark', palette: 'sunset' }, error: null }
      : { data: null, error: null },
  );
  assert.deepEqual(await fetchUserThemePreference(okClient), { mode: 'dark', palette: 'sunset' });
  assert.equal(await saveUserThemePreference({ mode: 'dark', palette: 'sunset' }, okClient), true);
});
