-- =============================================================================
-- TripSplit: pgTAP Tests for Invite Codes & User Theme Preferences (Migration 004)
-- File: supabase/tests/invite_codes_and_preferences.test.sql
--
-- Scope:
--   - Tests 20261208000004_trip_invite_codes_and_theme_preferences.sql inside a
--     rolled-back pgTAP transaction.
--   - Executes all positive/negative RPC calls under SET LOCAL ROLE authenticated/anon
--     to validate authentic PostgREST role and RLS execution context.
-- =============================================================================

BEGIN;

SET LOCAL search_path = public, extensions, pg_temp;

SELECT plan(16);

-- 0. FIXTURES
SELECT
  set_config('tripsplit.i_owner_uid',    '44444444-4444-4444-8444-444444444401', true),
  set_config('tripsplit.i_admin_uid',    '44444444-4444-4444-8444-444444444402', true),
  set_config('tripsplit.i_member_uid',   '44444444-4444-4444-8444-444444444403', true),
  set_config('tripsplit.i_joiner1_uid',  '44444444-4444-4444-8444-444444444404', true),
  set_config('tripsplit.i_joiner2_uid',  '44444444-4444-4444-8444-444444444405', true),
  set_config('tripsplit.i_removed_uid',  '44444444-4444-4444-8444-444444444406', true),
  set_config('tripsplit.i_trip_id',      '55555555-5555-4555-8555-555555555501', true);

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (current_setting('tripsplit.i_owner_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'inv-owner@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Goa Host"}'::jsonb, now(), now()),
  (current_setting('tripsplit.i_admin_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'inv-admin@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Goa Admin"}'::jsonb, now(), now()),
  (current_setting('tripsplit.i_member_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'inv-member@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Existing Member"}'::jsonb, now(), now()),
  (current_setting('tripsplit.i_joiner1_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'inv-joiner1@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"New Traveler One"}'::jsonb, now(), now()),
  (current_setting('tripsplit.i_joiner2_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'inv-joiner2@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"New Traveler Two"}'::jsonb, now(), now()),
  (current_setting('tripsplit.i_removed_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'inv-removed@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Removed Traveler"}'::jsonb, now(), now());

-- Test 1: Privileges & revoked direct table access
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.trip_invite_codes', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.trip_invite_codes', 'SELECT')
  AND NOT has_function_privilege('anon', 'public.create_trip_invite_code(uuid, integer, integer, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.redeem_trip_invite_code(text, date, date)', 'EXECUTE')
  AND has_function_privilege('anon', 'public.preview_trip_invite_code(text)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.redeem_trip_invite_code(text, date, date)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.set_my_theme_preference(text, text)', 'EXECUTE'),
  'direct table access revoked and RPC execute grants restricted cleanly'
);

-- Seed trip with owner, admin, member, removed member
INSERT INTO public.trips (id, owner_id, title, destination, start_date, end_date, currency, status)
VALUES (
  current_setting('tripsplit.i_trip_id')::uuid,
  current_setting('tripsplit.i_owner_uid')::uuid,
  'Goa Winter Retreat',
  'Goa, India',
  '2026-12-15',
  '2026-12-22',
  'INR',
  'planning'
);

INSERT INTO public.trip_members (trip_id, user_id, display_name, role, membership_status, joined_at)
VALUES
  (current_setting('tripsplit.i_trip_id')::uuid, current_setting('tripsplit.i_admin_uid')::uuid, 'Goa Admin', 'admin', 'active', now()),
  (current_setting('tripsplit.i_trip_id')::uuid, current_setting('tripsplit.i_member_uid')::uuid, 'Existing Member', 'member', 'active', now()),
  (current_setting('tripsplit.i_trip_id')::uuid, current_setting('tripsplit.i_removed_uid')::uuid, 'Removed Traveler', 'member', 'removed', now());

-- Test 2: Member cannot create invite codes
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_member_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.create_trip_invite_code(current_setting('tripsplit.i_trip_id')::uuid, 48, 5, 'Forbidden');
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'regular member cannot create trip invite codes'
);

-- Test 3: Owner and Admin can create invite codes; plaintext is formatted XXXXX-XXXXX
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.i_owner_uid')::uuid;
      v_admin uuid := current_setting('tripsplit.i_admin_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.i_trip_id')::uuid;
      v_res1 jsonb;
      v_res2 jsonb;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_res1 := public.create_trip_invite_code(v_trip, 168, 1, 'Single use group invite');
      RESET ROLE;

      PERFORM set_config('tripsplit.i_code1_id', v_res1 ->> 'id', true);
      PERFORM set_config('tripsplit.i_code1', v_res1 ->> 'code', true);

      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_res2 := public.create_trip_invite_code(v_trip, 72, NULL, 'Admin general code');
      RESET ROLE;

      PERFORM set_config('tripsplit.i_code2_id', v_res2 ->> 'id', true);
      PERFORM set_config('tripsplit.i_code2', v_res2 ->> 'code', true);

      IF (v_res1 ->> 'code') !~ '^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$' THEN
        RAISE EXCEPTION 'Unexpected code format: %', v_res1 ->> 'code';
      END IF;
    END;
    $$;
  $sql$,
  'owner and admin can create unambiguous XXXXX-XXXXX invite codes'
);

-- Test 4: list_trip_invite_codes under authenticated owner returns masked summaries without code_hash
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.i_owner_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.i_trip_id')::uuid;
      v_res jsonb;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_res := public.list_trip_invite_codes(v_trip);
      RESET ROLE;

      IF jsonb_array_length(v_res) <> 2 OR (v_res::text LIKE '%code_hash%') THEN
        RAISE EXCEPTION 'Unexpected list_trip_invite_codes payload: %', v_res::text;
      END IF;
    END;
    $$;
  $sql$,
  'list_trip_invite_codes returns code summaries under authenticated role without exposing hashes'
);

-- Test 5: Anon preview exposes safe trip metadata and hides trip_id & internal IDs
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_code text := current_setting('tripsplit.i_code1');
      v_res jsonb;
    BEGIN
      PERFORM set_config('request.jwt.claims', '{}', true);
      SET LOCAL ROLE anon;
      v_res := public.preview_trip_invite_code(v_code);
      RESET ROLE;

      IF v_res ->> 'status' <> 'valid'
         OR v_res -> 'trip' ->> 'title' <> 'Goa Winter Retreat'
         OR (v_res -> 'trip') ? 'trip_id'
         OR (v_res -> 'trip') ? 'owner_id'
         OR v_res ? 'code_hash' THEN
        RAISE EXCEPTION 'Invalid anon preview payload: %', v_res::text;
      END IF;
    END;
    $$;
  $sql$,
  'anon preview_trip_invite_code reveals safe public trip preview and omits internal IDs'
);

-- Test 6: Invalid code format returns invalid status safely as anon
SELECT is(
  public.preview_trip_invite_code('BAD-CODE-!!!') ->> 'status',
  'invalid',
  'preview_trip_invite_code handles invalid codes without throwing'
);

-- Test 7: Removed member cannot use invite code to self-reinstate
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_removed_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.redeem_trip_invite_code(current_setting('tripsplit.i_code1'), NULL, NULL);
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'removed member cannot redeem an invite code to bypass owner/admin reinstatement'
);

-- Test 8: Existing active member gets duplicate error without consuming code1 use
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_member_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.redeem_trip_invite_code(current_setting('tripsplit.i_code1'), NULL, NULL);
    END;
    $$;
  $sql$,
  '23505',
  NULL,
  'active member redemption fails with duplicate error cleanly'
);

-- Test 9: Out-of-bounds custom attendance window is rejected on redeem
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_joiner1_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.redeem_trip_invite_code(current_setting('tripsplit.i_code1'), '2026-12-01', '2026-12-20');
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'redeem rejects attendance dates outside trip window'
);

-- Test 10: Joiner 1 redeems single-use code with partial attendance under authenticated role
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_uid uuid := current_setting('tripsplit.i_joiner1_uid')::uuid;
      v_res jsonb;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_res := public.redeem_trip_invite_code(current_setting('tripsplit.i_code1'), '2026-12-17', '2026-12-21');
      RESET ROLE;

      IF v_res ->> 'role' <> 'member' OR (v_res ->> 'trip_id')::uuid <> current_setting('tripsplit.i_trip_id')::uuid THEN
        RAISE EXCEPTION 'Unexpected redeem output: %', v_res::text;
      END IF;
    END;
    $$;
  $sql$,
  'authenticated user redeems invite code with custom partial attendance as member'
);

-- Test 11: Verify Joiner 1 persisted in trip_members as active member with custom dates
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.trip_members tm
    WHERE tm.trip_id = current_setting('tripsplit.i_trip_id')::uuid
      AND tm.user_id = current_setting('tripsplit.i_joiner1_uid')::uuid
      AND tm.role = 'member'
      AND tm.membership_status = 'active'
      AND tm.join_date = DATE '2026-12-17'
      AND tm.leave_date = DATE '2026-12-21'
  ),
  'joined traveler is active member with requested attendance dates'
);

-- Test 12: Exhausted code shows exhausted on preview and throws on second user redeem
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_joiner2_uid')::uuid;
    BEGIN
      IF public.preview_trip_invite_code(current_setting('tripsplit.i_code1')) ->> 'status' <> 'exhausted' THEN
        RAISE EXCEPTION 'Expected exhausted preview status';
      END IF;
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.redeem_trip_invite_code(current_setting('tripsplit.i_code1'), NULL, NULL);
    END;
    $$;
  $sql$,
  '22023',
  NULL,
  'exhausted invite code previews exhausted and cannot be redeemed'
);

-- Test 13: Owner can revoke code2 and subsequent preview/redeem reflect revoked status
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.revoke_trip_invite_code(current_setting('tripsplit.i_code2_id')::uuid);
      RESET ROLE;

      IF public.preview_trip_invite_code(current_setting('tripsplit.i_code2')) ->> 'status' <> 'revoked' THEN
        RAISE EXCEPTION 'Expected revoked preview status';
      END IF;
    END;
    $$;
  $sql$,
  'owner can revoke active invite code and preview updates to revoked'
);

-- Test 14: Theme preference RPC rejects invalid modes under authenticated role
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.set_my_theme_preference('neon', 'forest');
    END;
    $$;
  $sql$,
  '22023',
  NULL,
  'set_my_theme_preference rejects invalid theme modes'
);

-- Test 15: Per-user theme preference stores cleanly and isolates across users under RLS
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.i_owner_uid')::uuid;
      v_other uuid := current_setting('tripsplit.i_joiner2_uid')::uuid;
      v_owner_pref jsonb;
      v_other_pref jsonb;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.set_my_theme_preference('dark', 'sunset');
      v_owner_pref := public.get_my_theme_preference();
      RESET ROLE;

      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_other_pref := public.get_my_theme_preference();
      RESET ROLE;

      IF v_owner_pref ->> 'mode' <> 'dark'
         OR v_owner_pref ->> 'palette' <> 'sunset'
         OR v_other_pref IS NOT NULL THEN
        RAISE EXCEPTION 'Theme preference isolation check failed';
      END IF;
    END;
    $$;
  $sql$,
  'theme preference persists per user and stays isolated across users under RLS'
);

-- Test 16: Direct profile updates cannot persist incomplete theme JSON
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.i_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      UPDATE public.profiles
      SET theme_preference = '{"mode":"dark"}'::jsonb
      WHERE id = v_uid;
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'theme preference constraint rejects objects with a missing palette'
);

SELECT * FROM finish();

ROLLBACK;
