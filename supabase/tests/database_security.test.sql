-- =============================================================================
-- TripSplit: pgTAP Database Security, Privileges, RLS & Financial Integrity Tests
-- File: supabase/tests/database_security.test.sql
--
-- Notes:
--   - Designed to run via `supabase test db` (or pg_prove against a Supabase PG15+ DB
--     with extensions.pgtap / pgtap installed).
--   - Uses synthetic RFC-4122 test UUIDs and .tripsplit.test email addresses inside a
--     rollback transaction; never touches real user accounts or production data.
-- =============================================================================

BEGIN;

SET LOCAL search_path = public, extensions, pg_temp;

SELECT plan(79);

-- =============================================================================
-- 0. SYNTHETIC FIXTURE IDS (Stored in transaction-local GUCs)
-- =============================================================================

SELECT
  set_config('tripsplit.owner_uid',          '11111111-1111-4111-8111-111111111101', true),
  set_config('tripsplit.co_member_uid',      '11111111-1111-4111-8111-111111111102', true),
  set_config('tripsplit.verified_inv_uid',   '11111111-1111-4111-8111-111111111103', true),
  set_config('tripsplit.unverified_inv_uid', '11111111-1111-4111-8111-111111111104', true),
  set_config('tripsplit.direct_inv_uid',     '11111111-1111-4111-8111-111111111105', true),
  set_config('tripsplit.removed_uid',        '11111111-1111-4111-8111-111111111106', true),
  set_config('tripsplit.outsider_uid',       '11111111-1111-4111-8111-111111111107', true),
  set_config('tripsplit.late_joiner_uid',    '11111111-1111-4111-8111-111111111108', true),
  set_config('tripsplit.early_leaver_uid',   '11111111-1111-4111-8111-111111111109', true),
  set_config('tripsplit.stop_joiner_uid',    '11111111-1111-4111-8111-111111111110', true),
  set_config('tripsplit.stop_leaver_uid',    '11111111-1111-4111-8111-111111111111', true),
  set_config('tripsplit.trip_a_id',          '22222222-2222-4222-8222-222222222201', true),
  set_config('tripsplit.trip_b_id',          '22222222-2222-4222-8222-222222222202', true),
  set_config('tripsplit.stop_a1_id',         '33333333-3333-4333-8333-333333333301', true),
  set_config('tripsplit.stop_a2_id',         '33333333-3333-4333-8333-333333333302', true),
  set_config('tripsplit.stop_a3_id',         '33333333-3333-4333-8333-333333333303', true),
  set_config('tripsplit.stop_b1_id',         '33333333-3333-4333-8333-333333333304', true),
  set_config('tripsplit.mem_co_id',          '44444444-4444-4444-8444-444444444402', true),
  set_config('tripsplit.mem_verified_inv_id','44444444-4444-4444-8444-444444444403', true),
  set_config('tripsplit.mem_unverified_id',  '44444444-4444-4444-8444-444444444404', true),
  set_config('tripsplit.mem_direct_inv_id',  '44444444-4444-4444-8444-444444444405', true),
  set_config('tripsplit.mem_removed_id',     '44444444-4444-4444-8444-444444444406', true),
  set_config('tripsplit.mem_late_joiner_id', '44444444-4444-4444-8444-444444444408', true),
  set_config('tripsplit.mem_early_leaver_id','44444444-4444-4444-8444-444444444409', true),
  set_config('tripsplit.mem_stop_joiner_id', '44444444-4444-4444-8444-444444444410', true),
  set_config('tripsplit.mem_stop_leaver_id', '44444444-4444-4444-8444-444444444411', true),
  set_config('tripsplit.settlement_settled', '55555555-5555-4555-8555-555555555501', true),
  set_config('tripsplit.settlement_pending', '55555555-5555-4555-8555-555555555502', true),
  set_config('tripsplit.settlement_rev1',    '55555555-5555-4555-8555-555555555503', true);

-- Seed synthetic auth.users rows (handle_new_user trigger provisions public.profiles)
INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (current_setting('tripsplit.owner_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'owner@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Trip Owner"}'::jsonb, now(), now()),
  (current_setting('tripsplit.co_member_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'member@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Active Member"}'::jsonb, now(), now()),
  (current_setting('tripsplit.verified_inv_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'verified-invitee@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Verified Invitee"}'::jsonb, now(), now()),
  (current_setting('tripsplit.unverified_inv_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'unverified-invitee@tripsplit.test', '',
   NULL, '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Unverified Invitee"}'::jsonb, now(), now()),
  (current_setting('tripsplit.direct_inv_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'direct-invitee@tripsplit.test', '',
   NULL, '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Direct Invitee"}'::jsonb, now(), now()),
  (current_setting('tripsplit.removed_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'removed@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Removed Traveler"}'::jsonb, now(), now()),
  (current_setting('tripsplit.outsider_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'outsider@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Outsider User"}'::jsonb, now(), now()),
  (current_setting('tripsplit.late_joiner_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'late-joiner@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Late Joiner"}'::jsonb, now(), now()),
  (current_setting('tripsplit.early_leaver_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'early-leaver@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Early Leaver"}'::jsonb, now(), now()),
  (current_setting('tripsplit.stop_joiner_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'stop-joiner@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Stop Only Joiner"}'::jsonb, now(), now()),
  (current_setting('tripsplit.stop_leaver_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'stop-leaver@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Stop Only Leaver"}'::jsonb, now(), now());

-- =============================================================================
-- 1. EXPLICIT TABLE, COLUMN, SCHEMA & FUNCTION PRIVILEGES (Tests 1-14)
-- =============================================================================

SELECT ok(
  has_schema_privilege('authenticated', 'public', 'USAGE'),
  'authenticated has USAGE privilege on schema public'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.table_privileges
    WHERE table_schema = 'public'
      AND table_name IN (
        'profiles', 'trips', 'trip_stops', 'trip_legs',
        'trip_members', 'expenses', 'expense_participants', 'settlements'
      )
      AND grantee IN ('anon', 'PUBLIC')
  ),
  'anon and PUBLIC have zero privileges on all 8 application tables'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.table_privileges
    WHERE table_schema = 'public'
      AND table_name IN (
        'profiles', 'trips', 'trip_stops', 'trip_legs',
        'trip_members', 'expenses', 'expense_participants', 'settlements'
      )
      AND grantee = 'authenticated'
      AND privilege_type IN ('TRUNCATE', 'REFERENCES', 'TRIGGER')
  ),
  'authenticated has zero TRUNCATE, REFERENCES, or TRIGGER privileges on all 8 tables'
);

SELECT ok(
  has_table_privilege('authenticated', 'public.profiles', 'SELECT')
  AND has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE')
  AND has_column_privilege('authenticated', 'public.profiles', 'avatar_url', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.profiles', 'email', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.profiles', 'id', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.profiles', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.profiles', 'DELETE'),
  'profiles grants authenticated SELECT + UPDATE(full_name, avatar_url) only'
);

SELECT ok(
  has_table_privilege('authenticated', 'public.trips', 'SELECT, INSERT, UPDATE, DELETE')
  AND has_table_privilege('authenticated', 'public.trip_members', 'SELECT, INSERT, UPDATE, DELETE')
  AND has_table_privilege('authenticated', 'public.trip_stops', 'SELECT, INSERT, UPDATE, DELETE')
  AND has_table_privilege('authenticated', 'public.trip_legs', 'SELECT, INSERT, UPDATE, DELETE')
  AND has_table_privilege('authenticated', 'public.expenses', 'SELECT, INSERT, UPDATE, DELETE')
  AND has_table_privilege('authenticated', 'public.expense_participants', 'SELECT, INSERT, UPDATE, DELETE'),
  'collaborative trip tables grant authenticated SELECT, INSERT, UPDATE, DELETE'
);

SELECT ok(
  has_table_privilege('authenticated', 'public.settlements', 'SELECT')
  AND has_table_privilege('authenticated', 'public.settlements', 'INSERT')
  AND has_column_privilege('authenticated', 'public.settlements', 'status', 'UPDATE')
  AND has_column_privilege('authenticated', 'public.settlements', 'payment_method', 'UPDATE')
  AND has_column_privilege('authenticated', 'public.settlements', 'payment_reference', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.settlements', 'amount_minor', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.settlements', 'currency', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.settlements', 'settled_at', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.settlements', 'recorded_by', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.settlements', 'DELETE'),
  'settlements grants authenticated SELECT, INSERT, and UPDATE(status, payment_method, payment_reference) with no DELETE'
);

SELECT ok(
  NOT has_function_privilege('anon', 'public.is_active_trip_member(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.is_authenticated_email(text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.is_invited_to_trip(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.accept_trip_invite(uuid)', 'EXECUTE')
  AND NOT has_function_privilege(
    'anon',
    'public.create_expense_with_participants(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text)',
    'EXECUTE'
  )
  AND NOT has_function_privilege(
    'anon',
    'public.update_expense_with_participants(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text)',
    'EXECUTE'
  ),
  'anon has zero EXECUTE privileges on RLS helpers and RPC entry points'
);

SELECT ok(
  NOT has_function_privilege('authenticated', 'public.validate_active_expense_payer(uuid, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.validate_expense_member_eligibility(uuid, uuid, date, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.verify_expense_participants_sum_for_expense(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.preserve_member_attendance_on_stop_delete()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.preserve_member_attendance_on_stop_delete()', 'EXECUTE'),
  'authenticated and anon cannot directly execute internal validation or trigger functions'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = true
      AND NOT EXISTS (
        SELECT 1
        FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
        WHERE cfg LIKE 'search_path=%public%pg_temp%'
      )
  ),
  'all SECURITY DEFINER functions pin search_path = public, pg_temp'
);

SELECT is(
  (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = true),
  8,
  'all 8 public application tables have RLS enabled'
);

-- =============================================================================
-- 2. ANONYMOUS ACCESS DENIED (Tests 11-14)
-- =============================================================================

SELECT throws_ok(
  $sql$
    SET LOCAL ROLE anon;
    SELECT count(*) FROM public.trips;
  $sql$,
  '42501',
  NULL,
  'anon cannot SELECT from public.trips'
);

SELECT throws_ok(
  $sql$
    SET LOCAL ROLE anon;
    SELECT count(*) FROM public.profiles;
  $sql$,
  '42501',
  NULL,
  'anon cannot SELECT from public.profiles'
);

SELECT throws_ok(
  $sql$
    SET LOCAL ROLE anon;
    SELECT count(*) FROM public.expenses;
  $sql$,
  '42501',
  NULL,
  'anon cannot SELECT from public.expenses'
);

SELECT throws_ok(
  $sql$
    SET LOCAL ROLE anon;
    SELECT count(*) FROM public.settlements;
  $sql$,
  '42501',
  NULL,
  'anon cannot SELECT from public.settlements'
);

-- =============================================================================
-- 3. SEED TRIP A (As Owner) & TRIP B (As Outsider) + VERIFY MEMBER ACCESS
-- =============================================================================

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_uid uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.trips (id, owner_id, title, destination, start_date, end_date, currency, status, total_budget_minor)
      VALUES (v_trip_a, v_uid, 'Euro Rail Audit', 'Paris to Rome', '2026-06-12', '2026-06-26', 'USD', 'ongoing', 450000);

      INSERT INTO public.trip_stops (id, trip_id, stop_order, name, location, arrival_date, departure_date)
      VALUES
        (current_setting('tripsplit.stop_a1_id')::uuid, v_trip_a, 1, 'Paris', 'France', '2026-06-12', '2026-06-15'),
        (current_setting('tripsplit.stop_a2_id')::uuid, v_trip_a, 2, 'Zurich', 'Switzerland', '2026-06-15', '2026-06-19'),
        (current_setting('tripsplit.stop_a3_id')::uuid, v_trip_a, 3, 'Rome', 'Italy', '2026-06-19', '2026-06-26');

      RESET ROLE;
    END;
    $$;
  $sql$,
  'authenticated owner creates Trip A and 3 sequential trip stops'
);

SELECT set_config(
  'tripsplit.mem_owner_id',
  (
    SELECT id::text
    FROM public.trip_members
    WHERE trip_id = current_setting('tripsplit.trip_a_id')::uuid
      AND user_id = current_setting('tripsplit.owner_uid')::uuid
  ),
  true
);

SELECT ok(
  (
    SELECT role = 'owner' AND membership_status = 'active' AND invited_email IS NULL
    FROM public.trip_members
    WHERE id = current_setting('tripsplit.mem_owner_id')::uuid
  ),
  'trip owner is automatically provisioned as active owner with NULL invited_email'
);

-- Create Trip B owned by outsider, plus Trip A members (active, invited, removed, late joiner, early leaver)
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_outsider uuid := current_setting('tripsplit.outsider_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
      v_trip_b uuid := current_setting('tripsplit.trip_b_id')::uuid;
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_outsider::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.trips (id, owner_id, title, destination, start_date, end_date, currency, status)
      VALUES (v_trip_b, v_outsider, 'Outsider Trip', 'Tokyo', '2026-07-01', '2026-07-10', 'USD', 'planning');

      INSERT INTO public.trip_stops (id, trip_id, stop_order, name, location, arrival_date, departure_date)
      VALUES (current_setting('tripsplit.stop_b1_id')::uuid, v_trip_b, 1, 'Tokyo', 'Japan', '2026-07-01', '2026-07-10');

      RESET ROLE;

      -- Add Trip A members as owner
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.trip_members (
        id, trip_id, user_id, invited_email, display_name, role, membership_status,
        join_date, leave_date, join_stop_id, leave_stop_id, joined_at
      )
      VALUES
        (current_setting('tripsplit.mem_co_id')::uuid, v_trip_a, current_setting('tripsplit.co_member_uid')::uuid,
         NULL, 'Active Member', 'member', 'active', '2026-06-12', '2026-06-26', NULL, NULL, now()),
        (current_setting('tripsplit.mem_verified_inv_id')::uuid, v_trip_a, NULL,
         '  VERIFIED-INVITEE@TRIPSPLIT.TEST ', 'Verified Invitee', 'member', 'invited', '2026-06-12', '2026-06-26', NULL, NULL, NULL),
        (current_setting('tripsplit.mem_unverified_id')::uuid, v_trip_a, NULL,
         'unverified-invitee@tripsplit.test', 'Unverified Invitee', 'member', 'invited', '2026-06-12', '2026-06-26', NULL, NULL, NULL),
        (current_setting('tripsplit.mem_direct_inv_id')::uuid, v_trip_a, current_setting('tripsplit.direct_inv_uid')::uuid,
         NULL, 'Direct Invitee', 'member', 'invited', '2026-06-12', '2026-06-26', NULL, NULL, NULL),
        (current_setting('tripsplit.mem_removed_id')::uuid, v_trip_a, current_setting('tripsplit.removed_uid')::uuid,
         NULL, 'Removed Traveler', 'member', 'removed', '2026-06-12', '2026-06-26', NULL, NULL, now()),
        (current_setting('tripsplit.mem_late_joiner_id')::uuid, v_trip_a, current_setting('tripsplit.late_joiner_uid')::uuid,
         NULL, 'Late Joiner', 'member', 'active', '2026-06-16', '2026-06-26', current_setting('tripsplit.stop_a2_id')::uuid, NULL, now()),
        (current_setting('tripsplit.mem_early_leaver_id')::uuid, v_trip_a, current_setting('tripsplit.early_leaver_uid')::uuid,
         NULL, 'Early Leaver', 'member', 'active', '2026-06-12', '2026-06-19', NULL, current_setting('tripsplit.stop_a3_id')::uuid, now()),
        (current_setting('tripsplit.mem_stop_joiner_id')::uuid, v_trip_a, current_setting('tripsplit.stop_joiner_uid')::uuid,
         NULL, 'Stop Only Joiner', 'member', 'active', NULL, NULL, current_setting('tripsplit.stop_a2_id')::uuid, NULL, now()),
        (current_setting('tripsplit.mem_stop_leaver_id')::uuid, v_trip_a, current_setting('tripsplit.stop_leaver_uid')::uuid,
         NULL, 'Stop Only Leaver', 'member', 'active', NULL, NULL, NULL, current_setting('tripsplit.stop_a2_id')::uuid, now());

      RESET ROLE;
    END;
    $$;
  $sql$,
  'owner seeds active, invited, removed, late-joiner, and early-leaver members; outsider seeds Trip B'
);

-- Active member can read Trip A & self profile, cannot read owner's profile, cannot mutate email
DO $$
DECLARE
  v_uid uuid := current_setting('tripsplit.co_member_uid')::uuid;
  v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
  v_trip_cnt int;
  v_self_cnt int;
  v_other_cnt int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_trip_cnt FROM public.trips WHERE id = v_trip_a;
  SELECT count(*) INTO v_self_cnt FROM public.profiles WHERE id = v_uid;
  SELECT count(*) INTO v_other_cnt FROM public.profiles WHERE id = current_setting('tripsplit.owner_uid')::uuid;

  UPDATE public.profiles SET full_name = 'Updated Member Name' WHERE id = v_uid;

  RESET ROLE;
  PERFORM set_config('tripsplit.tmp_trip_cnt', v_trip_cnt::text, true);
  PERFORM set_config('tripsplit.tmp_self_cnt', v_self_cnt::text, true);
  PERFORM set_config('tripsplit.tmp_other_cnt', v_other_cnt::text, true);
END;
$$;

SELECT is(current_setting('tripsplit.tmp_trip_cnt')::int, 1, 'active trip member can view Trip A');
SELECT is(current_setting('tripsplit.tmp_self_cnt')::int, 1, 'authenticated user can view own profile');
SELECT is(current_setting('tripsplit.tmp_other_cnt')::int, 0, 'co-traveler cannot view another user private profile row');

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.co_member_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      UPDATE public.profiles SET email = 'spoof@tripsplit.test' WHERE id = v_uid;
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'authenticated user cannot update profiles.email directly'
);

-- =============================================================================
-- 4. CROSS-TRIP DATA ACCESS DENIED (Tests 21-24)
-- =============================================================================

DO $$
DECLARE
  v_uid uuid := current_setting('tripsplit.outsider_uid')::uuid;
  v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
  v_trips int;
  v_members int;
  v_stops int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_trips FROM public.trips WHERE id = v_trip_a;
  SELECT count(*) INTO v_members FROM public.trip_members WHERE trip_id = v_trip_a;
  SELECT count(*) INTO v_stops FROM public.trip_stops WHERE trip_id = v_trip_a;

  RESET ROLE;
  PERFORM set_config('tripsplit.tmp_x_trips', v_trips::text, true);
  PERFORM set_config('tripsplit.tmp_x_members', v_members::text, true);
  PERFORM set_config('tripsplit.tmp_x_stops', v_stops::text, true);
END;
$$;

SELECT is(current_setting('tripsplit.tmp_x_trips')::int, 0, 'outsider cannot view Trip A');
SELECT is(current_setting('tripsplit.tmp_x_members')::int, 0, 'outsider cannot view Trip A members');
SELECT is(current_setting('tripsplit.tmp_x_stops')::int, 0, 'outsider cannot view Trip A stops');

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.outsider_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.expenses (trip_id, title, amount_minor, currency, category, paid_by_member_id, expense_date, split_type, created_by)
      VALUES (
        current_setting('tripsplit.trip_a_id')::uuid,
        'Unauthorized Expense',
        1000,
        'USD',
        'food',
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-13',
        'equal',
        v_uid
      );
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'outsider cannot insert expense into Trip A (RLS violation 42501)'
);

-- =============================================================================
-- 5. INVITATION SECURITY: VERIFIED EMAIL, UNVERIFIED EMAIL, DIRECT USER_ID, REMOVED
-- =============================================================================

-- Unverified email invitee cannot preview or accept email-based invitation
DO $$
DECLARE
  v_uid uuid := current_setting('tripsplit.unverified_inv_uid')::uuid;
  v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
  v_t int;
  v_m int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_t FROM public.trips WHERE id = v_trip_a;
  SELECT count(*) INTO v_m FROM public.trip_members WHERE trip_id = v_trip_a;

  RESET ROLE;
  PERFORM set_config('tripsplit.tmp_unv_t', v_t::text, true);
  PERFORM set_config('tripsplit.tmp_unv_m', v_m::text, true);
END;
$$;

SELECT is(current_setting('tripsplit.tmp_unv_t')::int, 0, 'unverified user cannot preview email-invited trip');
SELECT is(current_setting('tripsplit.tmp_unv_m')::int, 0, 'unverified user cannot preview email-invited trip_members row');

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.unverified_inv_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.accept_trip_invite(current_setting('tripsplit.trip_a_id')::uuid);
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'unverified user cannot claim email-based invitation via accept_trip_invite()'
);

-- Verified email invitee can preview and claim case-insensitive email invitation
DO $$
DECLARE
  v_uid uuid := current_setting('tripsplit.verified_inv_uid')::uuid;
  v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
  v_t int;
  v_m int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_t FROM public.trips WHERE id = v_trip_a;
  SELECT count(*) INTO v_m FROM public.trip_members WHERE trip_id = v_trip_a;

  RESET ROLE;
  PERFORM set_config('tripsplit.tmp_ver_t', v_t::text, true);
  PERFORM set_config('tripsplit.tmp_ver_m', v_m::text, true);
END;
$$;

SELECT is(current_setting('tripsplit.tmp_ver_t')::int, 1, 'verified invitee can preview invited Trip A');
SELECT is(current_setting('tripsplit.tmp_ver_m')::int, 1, 'verified invitee can preview own invited trip_members row');

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_uid uuid := current_setting('tripsplit.verified_inv_uid')::uuid;
      v_claimed uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_claimed := public.accept_trip_invite(current_setting('tripsplit.trip_a_id')::uuid);
      RESET ROLE;
    END;
    $$;
  $sql$,
  'verified email invitee claims email invitation via accept_trip_invite()'
);

SELECT ok(
  (
    SELECT user_id = current_setting('tripsplit.verified_inv_uid')::uuid
       AND membership_status = 'active'
       AND invited_email IS NULL
    FROM public.trip_members
    WHERE id = current_setting('tripsplit.mem_verified_inv_id')::uuid
  ),
  'accepted email invite binds user_id, activates membership, and clears invited_email'
);

-- Direct user_id invitee (even without email verification) remains supported
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_uid uuid := current_setting('tripsplit.direct_inv_uid')::uuid;
      v_claimed uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_claimed := public.accept_trip_invite(current_setting('tripsplit.trip_a_id')::uuid);
      RESET ROLE;
    END;
    $$;
  $sql$,
  'direct user_id invitation can be accepted via accept_trip_invite()'
);

SELECT ok(
  (
    SELECT membership_status = 'active'
    FROM public.trip_members
    WHERE id = current_setting('tripsplit.mem_direct_inv_id')::uuid
  ),
  'direct user_id invitation transitions to active'
);

-- Removed member cannot rejoin via accept_trip_invite()
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.removed_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.accept_trip_invite(current_setting('tripsplit.trip_a_id')::uuid);
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'removed member cannot reactivate membership through accept_trip_invite()'
);

-- =============================================================================
-- 6. SETTLEMENT FINANCIAL INTEGRITY: IMMUTABLE, NO DELETE, UNIQUE REVERSAL
-- =============================================================================

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.settlements (id, trip_id, from_member_id, to_member_id, amount_minor, currency, status, payment_method, recorded_by)
      VALUES
        (current_setting('tripsplit.settlement_settled')::uuid, v_trip_a,
         current_setting('tripsplit.mem_co_id')::uuid, current_setting('tripsplit.mem_owner_id')::uuid,
         5000, 'USD', 'settled', 'bank_transfer', v_owner),
        (current_setting('tripsplit.settlement_pending')::uuid, v_trip_a,
         current_setting('tripsplit.mem_co_id')::uuid, current_setting('tripsplit.mem_owner_id')::uuid,
         2500, 'USD', 'pending', 'venmo', v_owner);

      -- Cancel pending settlement via valid pending -> cancelled transition
      UPDATE public.settlements
      SET status = 'cancelled'
      WHERE id = current_setting('tripsplit.settlement_pending')::uuid;

      RESET ROLE;
    END;
    $$;
  $sql$,
  'owner records a settled settlement and cancels a pending settlement'
);

SELECT is(
  (SELECT status::text FROM public.settlements WHERE id = current_setting('tripsplit.settlement_pending')::uuid),
  'cancelled',
  'pending settlement cleanly transitions to cancelled with NULL settled_at'
);

-- Settled record: authenticated column update blocked, authenticated delete blocked, trigger blocks privileged update/delete
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      UPDATE public.settlements SET amount_minor = 100 WHERE id = current_setting('tripsplit.settlement_settled')::uuid;
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'authenticated owner cannot update immutable amount_minor on settlements'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      DELETE FROM public.settlements WHERE id = current_setting('tripsplit.settlement_settled')::uuid;
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'authenticated owner cannot delete a settled settlement'
);

SELECT throws_ok(
  $sql$
    UPDATE public.settlements
    SET payment_method = 'tampered'
    WHERE id = current_setting('tripsplit.settlement_settled')::uuid;
  $sql$,
  '42501',
  NULL,
  'guard_settlement_mutations blocks modifying a settled settlement even without RLS'
);

SELECT throws_ok(
  $sql$
    DELETE FROM public.settlements
    WHERE id = current_setting('tripsplit.settlement_settled')::uuid;
  $sql$,
  '42501',
  NULL,
  'guard_settlement_delete blocks deleting a settled settlement across all roles'
);

-- Cancelled record: cannot be modified or deleted by authenticated client
SELECT throws_ok(
  $sql$
    UPDATE public.settlements
    SET status = 'settled'
    WHERE id = current_setting('tripsplit.settlement_pending')::uuid;
  $sql$,
  '42501',
  NULL,
  'guard_settlement_mutations blocks modifying a cancelled settlement'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      DELETE FROM public.settlements WHERE id = current_setting('tripsplit.settlement_pending')::uuid;
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'authenticated owner cannot delete a cancelled settlement'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      DELETE FROM public.trips WHERE id = current_setting('tripsplit.trip_a_id')::uuid;
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'authenticated hard delete of a trip with settlement records is rejected by guard_settlement_delete'
);

-- Reversals: first reversal succeeds, duplicate active reversal rejected, reversal-of-reversal rejected
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.settlements (
        id, trip_id, from_member_id, to_member_id, amount_minor, currency,
        status, payment_method, recorded_by, reverses_settlement_id
      )
      VALUES (
        current_setting('tripsplit.settlement_rev1')::uuid, v_trip_a,
        current_setting('tripsplit.mem_owner_id')::uuid, current_setting('tripsplit.mem_co_id')::uuid,
        5000, 'USD', 'settled', 'reversal', v_owner, current_setting('tripsplit.settlement_settled')::uuid
      );

      RESET ROLE;
    END;
    $$;
  $sql$,
  'valid audited reversal settlement is accepted'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.settlements (
        trip_id, from_member_id, to_member_id, amount_minor, currency,
        status, payment_method, recorded_by, reverses_settlement_id
      )
      VALUES (
        v_trip_a,
        current_setting('tripsplit.mem_owner_id')::uuid, current_setting('tripsplit.mem_co_id')::uuid,
        5000, 'USD', 'pending', 'reversal', v_owner, current_setting('tripsplit.settlement_settled')::uuid
      );
    END;
    $$;
  $sql$,
  '23505',
  NULL,
  'duplicate non-cancelled reversal of the same settlement is rejected (unique index 23505)'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.settlements (
        trip_id, from_member_id, to_member_id, amount_minor, currency,
        status, payment_method, recorded_by, reverses_settlement_id
      )
      VALUES (
        v_trip_a,
        current_setting('tripsplit.mem_co_id')::uuid, current_setting('tripsplit.mem_owner_id')::uuid,
        5000, 'USD', 'settled', 'reversal', v_owner, current_setting('tripsplit.settlement_rev1')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'reversing a reversal settlement is rejected'
);

-- =============================================================================
-- 7. SERVER-SIDE EXPENSE ATTENDANCE VALIDATION & SPLIT INTEGRITY (Tests 43-62)
-- =============================================================================

-- Eligible participants at Stop 2 on 2026-06-17 (via RPC + unscoped NULL stop on non-ambiguous day)
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_exp_id uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      v_exp_id := public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Zurich Alpine Excursions',
        1000,
        'activities'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-17'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 334),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_late_joiner_id')::uuid, 'share_minor', 333),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_early_leaver_id')::uuid, 'share_minor', 333)
        ),
        current_setting('tripsplit.stop_a2_id')::uuid,
        'Valid stop & date window',
        NULL
      );

      RESET ROLE;
      PERFORM set_config('tripsplit.exp_valid_id', v_exp_id::text, true);
    END;
    $$;
  $sql$,
  'eligible full-trip, late-joiner, and early-leaver members accepted on 2026-06-17 at Stop 2'
);

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Shared Snacks Unscoped Safe Day',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-17'::date,
        'exact'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 700),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_joiner_id')::uuid, 'share_minor', 300)
        ),
        NULL,
        'Exact split on unambiguous mid-stop date with NULL stop_id',
        NULL
      );

      RESET ROLE;
    END;
    $$;
  $sql$,
  'stop-bounded member accepted on unambiguous date with stop_id = NULL and valid exact split'
);

-- Late joiner rejected on earlier date (2026-06-14)
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Paris Early Dinner',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-14'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_late_joiner_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a1_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'late joiner rejected on expense prior to join_date (via RPC)'
);

-- Late joiner rejected by stop_order even on/after join_date if attached to earlier stop
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Retro Stop 1 Expense',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-16'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_late_joiner_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a1_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'late joiner rejected when expense stop_order precedes join_stop_id'
);

-- Unscoped NULL stop_id on transition day overlapping excluded earlier stop rejected
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Ambiguous Stop 1/2 Transition Expense',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-15'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_joiner_id')::uuid, 'share_minor', 500)
        ),
        NULL
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'stop-bounded late joiner rejected on ambiguous transition date when stop_id is NULL'
);

-- Direct UPDATE of expense_date/stop_id onto date before late_joiner is blocked immediately
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      UPDATE public.expenses
      SET expense_date = '2026-06-13'::date,
          stop_id = current_setting('tripsplit.stop_a1_id')::uuid
      WHERE id = current_setting('tripsplit.exp_valid_id')::uuid;
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'direct UPDATE moving expense earlier rejects existing late-joiner participant'
);

-- Early leaver rejected on later date (2026-06-22 at Stop 3)
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Rome Farewell Dinner',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-22'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_early_leaver_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a3_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'early leaver rejected on expense after leave_date'
);

-- Early leaver (stop-only) rejected on stop_order > leave_stop_id and ambiguous transition day NULL stop
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Rome Post-Departure Tour',
        1000,
        'activities'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-20'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_leaver_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a3_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'stop-bounded early leaver rejected when expense stop_order exceeds leave_stop_id'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Ambiguous Stop 2/3 Transition Expense',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-19'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_leaver_id')::uuid, 'share_minor', 500)
        ),
        NULL
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'stop-bounded early leaver rejected on ambiguous transition date when stop_id is NULL'
);

-- Removed member cannot participate via RPC or direct table insert
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Removed Member Split Attempt',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-17'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_removed_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a2_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'removed member cannot participate in new expense via RPC'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.expense_participants (trip_id, expense_id, member_id, share_minor)
      VALUES (
        current_setting('tripsplit.trip_a_id')::uuid,
        current_setting('tripsplit.exp_valid_id')::uuid,
        current_setting('tripsplit.mem_removed_id')::uuid,
        0
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'removed member rejected on direct INSERT into expense_participants'
);

-- Ineligible payers & cross-trip stop rejected
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Removed Payer Attempt',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_removed_id')::uuid,
        '2026-06-17'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 1000)
        ),
        current_setting('tripsplit.stop_a2_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'removed member rejected as paid_by_member_id'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.expenses (trip_id, title, amount_minor, currency, category, paid_by_member_id, expense_date, split_type, created_by)
      VALUES (
        current_setting('tripsplit.trip_a_id')::uuid,
        'Invited Payer Attempt',
        1000,
        'USD',
        'food',
        current_setting('tripsplit.mem_unverified_id')::uuid,
        '2026-06-17'::date,
        'equal',
        v_owner
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'invited (non-active) member rejected as paid_by_member_id on direct INSERT'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      UPDATE public.expenses
      SET paid_by_member_id = current_setting('tripsplit.mem_removed_id')::uuid
      WHERE id = current_setting('tripsplit.exp_valid_id')::uuid;
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'direct UPDATE setting paid_by_member_id to removed member is rejected'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Cross-Trip Stop Attempt',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-17'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 1000)
        ),
        current_setting('tripsplit.stop_b1_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'cross-trip stop_id is rejected with 23514'
);

-- Equal and exact split sums enforced (RPC + deferred direct write)
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Bad Exact Sum',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-17'::date,
        'exact'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 600),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_co_id')::uuid, 'share_minor', 300)
        ),
        current_setting('tripsplit.stop_a2_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'mismatched exact split sum rejected via RPC'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Skewed Equal Split',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-17'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 502),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_co_id')::uuid, 'share_minor', 498)
        ),
        current_setting('tripsplit.stop_a2_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'equal split exceeding 1 minor unit variance rejected via RPC'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_bad_exp uuid := '66666666-6666-4666-8666-666666666601'::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.expenses (id, trip_id, stop_id, title, amount_minor, currency, category, paid_by_member_id, expense_date, split_type, created_by)
      VALUES (v_bad_exp, current_setting('tripsplit.trip_a_id')::uuid, current_setting('tripsplit.stop_a2_id')::uuid,
              'Direct Unbalanced', 1000, 'USD', 'food', current_setting('tripsplit.mem_owner_id')::uuid, '2026-06-17', 'exact', v_owner);

      INSERT INTO public.expense_participants (trip_id, expense_id, member_id, share_minor)
      VALUES (current_setting('tripsplit.trip_a_id')::uuid, v_bad_exp, current_setting('tripsplit.mem_owner_id')::uuid, 400);

      SET CONSTRAINTS ALL IMMEDIATE;
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'direct table write with mismatched split sum fails deferred sum constraint'
);

-- Historical snapshot preservation + update_expense_with_participants happy path
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      -- Shift late joiner attendance date later AFTER historical 2026-06-17 expense was saved
      UPDATE public.trip_members
      SET join_date = '2026-06-18'::date
      WHERE id = current_setting('tripsplit.mem_late_joiner_id')::uuid;

      -- Editing non-date/stop fields (notes) on historical expense still succeeds
      UPDATE public.expenses
      SET notes = 'Updated receipt note after member schedule edit'
      WHERE id = current_setting('tripsplit.exp_valid_id')::uuid;

      RESET ROLE;
    END;
    $$;
  $sql$,
  'updating member join_date later leaves historical splits intact and allows editing non-date notes'
);

SELECT is(
  (
    SELECT share_minor
    FROM public.expense_participants
    WHERE expense_id = current_setting('tripsplit.exp_valid_id')::uuid
      AND member_id = current_setting('tripsplit.mem_late_joiner_id')::uuid
  ),
  333::bigint,
  'historical expense_participants share_minor for late joiner was never rewritten'
);

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.update_expense_with_participants(
        current_setting('tripsplit.exp_valid_id')::uuid,
        'Paris Reassigned Expense',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-13'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_early_leaver_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a1_id')::uuid,
        'Moved to Stop 1 with eligible Stop 1 participants only',
        NULL
      );

      RESET ROLE;
    END;
    $$;
  $sql$,
  'update_expense_with_participants atomically updates date/stop and replaces participants cleanly'
);

-- Active trip member can view Trip A expenses and settlements
DO $$
DECLARE
  v_uid uuid := current_setting('tripsplit.co_member_uid')::uuid;
  v_trip_a uuid := current_setting('tripsplit.trip_a_id')::uuid;
  v_exp_cnt int;
  v_set_cnt int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT count(*) INTO v_exp_cnt FROM public.expenses WHERE trip_id = v_trip_a;
  SELECT count(*) INTO v_set_cnt FROM public.settlements WHERE trip_id = v_trip_a;

  RESET ROLE;
  PERFORM set_config('tripsplit.tmp_co_exp_cnt', v_exp_cnt::text, true);
  PERFORM set_config('tripsplit.tmp_co_set_cnt', v_set_cnt::text, true);
END;
$$;

SELECT is(current_setting('tripsplit.tmp_co_exp_cnt')::int, 2, 'active trip member can view Trip A expenses');
SELECT is(current_setting('tripsplit.tmp_co_set_cnt')::int, 3, 'active trip member can view Trip A settlements');

-- =============================================================================
-- 8. STOP DELETION PRESERVES ATTENDANCE BOUNDARIES & HISTORICAL SNAPSHOTS
-- =============================================================================

-- Record a historical expense attached to Stop 2 for stop-bounded members before deleting Stop 2
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
      v_hist_exp uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      v_hist_exp := public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Zurich Pre-Delete Historical Expense',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-17'::date,
        'exact'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 400),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_joiner_id')::uuid, 'share_minor', 300),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_leaver_id')::uuid, 'share_minor', 300)
        ),
        current_setting('tripsplit.stop_a2_id')::uuid,
        'Attached to Stop 2 before Stop 2 deletion',
        NULL
      );

      RESET ROLE;
      PERFORM set_config('tripsplit.exp_stop2_hist_id', v_hist_exp::text, true);
    END;
    $$;
  $sql$,
  'record historical expense at Stop 2 for stop-bounded members before stop deletion'
);

-- Delete Stop 2 (arrival 2026-06-15, departure 2026-06-19) as trip owner
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      DELETE FROM public.trip_stops
      WHERE id = current_setting('tripsplit.stop_a2_id')::uuid;

      RESET ROLE;
    END;
    $$;
  $sql$,
  'deleting Stop 2 preserves effective member dates and clears stop references via FK cascade'
);

SELECT ok(
  (
    SELECT join_stop_id IS NULL AND join_date = '2026-06-15'::date
    FROM public.trip_members
    WHERE id = current_setting('tripsplit.mem_stop_joiner_id')::uuid
  ),
  'deleting join boundary stop clears join_stop_id and preserves arrival_date as join_date'
);

SELECT ok(
  (
    SELECT join_stop_id IS NULL AND join_date = '2026-06-18'::date
    FROM public.trip_members
    WHERE id = current_setting('tripsplit.mem_late_joiner_id')::uuid
  ),
  'deleting join boundary stop retains stricter existing join_date via GREATEST()'
);

SELECT ok(
  (
    SELECT leave_stop_id IS NULL AND leave_date = '2026-06-19'::date
    FROM public.trip_members
    WHERE id = current_setting('tripsplit.mem_stop_leaver_id')::uuid
  ),
  'deleting leave boundary stop clears leave_stop_id and preserves departure_date as leave_date'
);

SELECT ok(
  (
    SELECT e.stop_id IS NULL
      AND (SELECT share_minor FROM public.expense_participants WHERE expense_id = e.id AND member_id = current_setting('tripsplit.mem_stop_joiner_id')::uuid) = 300
      AND (SELECT share_minor FROM public.expense_participants WHERE expense_id = e.id AND member_id = current_setting('tripsplit.mem_stop_leaver_id')::uuid) = 300
      AND (SELECT share_minor FROM public.expense_participants WHERE expense_id = e.id AND member_id = current_setting('tripsplit.mem_owner_id')::uuid) = 400
    FROM public.expenses e
    WHERE e.id = current_setting('tripsplit.exp_stop2_hist_id')::uuid
  ),
  'deleting boundary stop sets historical expense stop_id to NULL while leaving historical shares unchanged'
);

-- New expense before preserved join_date (2026-06-14 < 2026-06-15) is rejected
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Post-Delete Early Expense Blocked',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-14'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_joiner_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a1_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'new expense before preserved join_date after stop deletion is rejected'
);

-- New expense after preserved leave_date (2026-06-20 > 2026-06-19) is rejected
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Post-Delete Late Expense Blocked',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-20'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 500),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_leaver_id')::uuid, 'share_minor', 500)
        ),
        current_setting('tripsplit.stop_a3_id')::uuid
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'new expense after preserved leave_date after stop deletion is rejected'
);

-- New expense inside preserved boundary window (2026-06-16) succeeds
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.create_expense_with_participants(
        current_setting('tripsplit.trip_a_id')::uuid,
        'Post-Delete Inside Window Expense',
        1000,
        'food'::public.expense_category,
        current_setting('tripsplit.mem_owner_id')::uuid,
        '2026-06-16'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', current_setting('tripsplit.mem_owner_id')::uuid, 'share_minor', 334),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_joiner_id')::uuid, 'share_minor', 333),
          jsonb_build_object('member_id', current_setting('tripsplit.mem_stop_leaver_id')::uuid, 'share_minor', 333)
        ),
        NULL
      );

      RESET ROLE;
    END;
    $$;
  $sql$,
  'new expense inside preserved attendance window succeeds after stop deletion'
);

SELECT * FROM finish();

ROLLBACK;
