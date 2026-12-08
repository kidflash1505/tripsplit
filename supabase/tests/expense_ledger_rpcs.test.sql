-- =============================================================================
-- TripSplit: pgTAP Tests for Expense Ledger Read & Optimistic-Update RPCs
-- File: supabase/tests/expense_ledger_rpcs.test.sql
--
-- Scope:
--   - Tests migrations 20261207000001_initial_tripsplit_schema.sql and
--     20261207000003_expense_ledger_rpcs.sql inside a rolled-back pgTAP tx.
--   - Verifies EXECUTE privileges & SECURITY INVOKER metadata.
--   - Verifies RLS membership boundaries (unauthenticated, invited, removed,
--     outsider) on get_trip_expenses_with_participants.
--   - Verifies empty-trip response, multi-participant equal/exact snapshots
--     (including 0 minor-unit share), and >1,000 participant rows retrieval
--     without truncation (260 expenses x 4 participants = 1,040 rows).
--   - Verifies update_expense_with_participants_checked optimistic lock
--     (matching updated_at succeeds, stale timestamp fails with 40001,
--     unauthorized member/payer reassignment fails with 42501).
-- =============================================================================

BEGIN;

SET LOCAL search_path = public, extensions, pg_temp;

SELECT plan(18);

-- =============================================================================
-- 0. SYNTHETIC FIXTURE IDS
-- =============================================================================

SELECT
  set_config('tripsplit.e_owner_uid',    '11111111-1111-4111-8111-111111111101', true),
  set_config('tripsplit.e_member_uid',   '11111111-1111-4111-8111-111111111102', true),
  set_config('tripsplit.e_member2_uid',  '11111111-1111-4111-8111-111111111103', true),
  set_config('tripsplit.e_member3_uid',  '11111111-1111-4111-8111-111111111104', true),
  set_config('tripsplit.e_invited_uid',  '11111111-1111-4111-8111-111111111105', true),
  set_config('tripsplit.e_removed_uid',  '11111111-1111-4111-8111-111111111106', true),
  set_config('tripsplit.e_outsider_uid', '11111111-1111-4111-8111-111111111107', true),
  set_config('tripsplit.e_trip_a_id',    '22222222-2222-4222-8222-222222222201', true),
  set_config('tripsplit.e_trip_empty',   '22222222-2222-4222-8222-222222222202', true),
  set_config('tripsplit.e_mem_owner',    '33333333-3333-4333-8333-333333333301', true),
  set_config('tripsplit.e_mem_1',        '33333333-3333-4333-8333-333333333302', true),
  set_config('tripsplit.e_mem_2',        '33333333-3333-4333-8333-333333333303', true),
  set_config('tripsplit.e_mem_3',        '33333333-3333-4333-8333-333333333304', true);

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (current_setting('tripsplit.e_owner_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'exp-owner@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Exp Owner"}'::jsonb, now(), now()),
  (current_setting('tripsplit.e_member_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'exp-member1@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Exp Member One"}'::jsonb, now(), now()),
  (current_setting('tripsplit.e_member2_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'exp-member2@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Exp Member Two"}'::jsonb, now(), now()),
  (current_setting('tripsplit.e_member3_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'exp-member3@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Exp Member Three"}'::jsonb, now(), now()),
  (current_setting('tripsplit.e_invited_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'exp-invited@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Exp Invited"}'::jsonb, now(), now()),
  (current_setting('tripsplit.e_removed_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'exp-removed@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Exp Removed"}'::jsonb, now(), now()),
  (current_setting('tripsplit.e_outsider_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'exp-outsider@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Exp Outsider"}'::jsonb, now(), now());

-- =============================================================================
-- 1. PRIVILEGE & SECURITY METADATA CHECKS (Tests 1-2)
-- =============================================================================

SELECT ok(
  NOT has_function_privilege('anon', 'public.get_trip_expenses_with_participants(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.update_expense_with_participants_checked(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, timestamptz)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.get_trip_expenses_with_participants(uuid)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.update_expense_with_participants_checked(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, timestamptz)', 'EXECUTE'),
  'EXECUTE privileges granted strictly to authenticated and revoked from anon'
);

SELECT ok(
  (
    SELECT count(*) = 2
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('get_trip_expenses_with_participants', 'update_expense_with_participants_checked')
      AND p.prosecdef = false
      AND EXISTS (
        SELECT 1
        FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
        WHERE cfg LIKE 'search_path=%public%pg_temp%'
      )
  ),
  'both additive expense RPCs are SECURITY INVOKER with search_path = public, pg_temp'
);

-- =============================================================================
-- 2. SEED TRIPS & MEMBERSHIPS (Test 3)
-- =============================================================================

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.e_owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.e_trip_a_id')::uuid;
      v_trip_empty uuid := current_setting('tripsplit.e_trip_empty')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.trips (id, owner_id, title, destination, start_date, end_date, currency, status)
      VALUES
        (v_trip_a, v_owner, 'Japan Ledger', 'Tokyo', '2026-08-01', '2026-08-15', 'JPY', 'planning'),
        (v_trip_empty, v_owner, 'Empty Trip', 'Osaka', '2026-09-01', '2026-09-05', 'USD', 'planning');

      -- Capture trigger-created owner membership ID cleanly without altering rows
      RESET ROLE;

      PERFORM set_config(
        'tripsplit.e_mem_owner',
        (
          SELECT tm.id::text
          FROM public.trip_members tm
          WHERE tm.trip_id = v_trip_a
            AND tm.user_id = v_owner
        ),
        true
      );

      INSERT INTO public.trip_members (
        id, trip_id, user_id, invited_email, display_name, role, membership_status, joined_at
      )
      VALUES
        (current_setting('tripsplit.e_mem_1')::uuid, v_trip_a, current_setting('tripsplit.e_member_uid')::uuid,
         NULL, 'Exp Member One', 'member', 'active', now()),
        (current_setting('tripsplit.e_mem_2')::uuid, v_trip_a, current_setting('tripsplit.e_member2_uid')::uuid,
         NULL, 'Exp Member Two', 'member', 'active', now()),
        (current_setting('tripsplit.e_mem_3')::uuid, v_trip_a, current_setting('tripsplit.e_member3_uid')::uuid,
         NULL, 'Exp Member Three', 'member', 'active', now()),
        ('33333333-3333-4333-8333-333333333305'::uuid, v_trip_a, current_setting('tripsplit.e_invited_uid')::uuid,
         NULL, 'Exp Invited', 'member', 'invited', NULL),
        ('33333333-3333-4333-8333-333333333306'::uuid, v_trip_a, current_setting('tripsplit.e_removed_uid')::uuid,
         NULL, 'Exp Removed', 'member', 'removed', now());
    END;
    $$;
  $sql$,
  'seed Trip A (4 active members, 1 invited, 1 removed) and Empty Trip'
);

-- =============================================================================
-- 3. READ AUTHORIZATION & EMPTY TRIP (Tests 4-8)
-- =============================================================================

SELECT throws_ok(
  $sql$
    DO $$
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', '', true);
      PERFORM set_config('request.jwt.claim.role', '', true);
      PERFORM set_config('request.jwt.claims', '{}', true);
      PERFORM public.get_trip_expenses_with_participants(current_setting('tripsplit.e_trip_a_id')::uuid);
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'unauthenticated caller cannot read trip expenses'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.e_invited_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.get_trip_expenses_with_participants(current_setting('tripsplit.e_trip_a_id')::uuid);
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'invited member cannot read trip expenses'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.e_removed_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.get_trip_expenses_with_participants(current_setting('tripsplit.e_trip_a_id')::uuid);
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'removed member cannot read trip expenses'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_uid uuid := current_setting('tripsplit.e_outsider_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.get_trip_expenses_with_participants(current_setting('tripsplit.e_trip_a_id')::uuid);
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'outsider cannot read trip expenses'
);

DO $$
DECLARE
  v_owner_uid uuid := current_setting('tripsplit.e_owner_uid')::uuid;
  v_empty_res jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_owner_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_empty_res := public.get_trip_expenses_with_participants(current_setting('tripsplit.e_trip_empty')::uuid);
  RESET ROLE;

  PERFORM set_config('tripsplit.e_empty_res', v_empty_res::text, true);
END;
$$;

SELECT is(
  current_setting('tripsplit.e_empty_res')::jsonb,
  '[]'::jsonb,
  'empty trip returns empty JSONB array cleanly under authenticated RLS'
);

-- =============================================================================
-- 4. EQUAL & EXACT MULTI-PARTICIPANT SNAPSHOT + OPTIMISTIC UPDATE (Tests 9-14)
-- =============================================================================

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_mem1_uid uuid := current_setting('tripsplit.e_member_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.e_trip_a_id')::uuid;
      v_m0 uuid := current_setting('tripsplit.e_mem_owner')::uuid;
      v_m1 uuid := current_setting('tripsplit.e_mem_1')::uuid;
      v_m2 uuid := current_setting('tripsplit.e_mem_2')::uuid;
      v_exp_id uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_mem1_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_mem1_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      -- Created by member1, paid by member2, exact split including 0-share member0
      v_exp_id := public.create_expense_with_participants(
        v_trip_a,
        'Shinkansen Tickets',
        10000::bigint,
        'transport'::public.expense_category,
        v_m2,
        '2026-08-03'::date,
        'exact'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', v_m0, 'share_minor', 0),
          jsonb_build_object('member_id', v_m1, 'share_minor', 6500),
          jsonb_build_object('member_id', v_m2, 'share_minor', 3500)
        ),
        NULL,
        'Reserved seats',
        NULL
      );

      PERFORM set_config('tripsplit.e_exp_1_id', v_exp_id::text, true);
      RESET ROLE;
    END;
    $$;
  $sql$,
  'member1 creates exact multi-participant expense with zero-share member cleanly'
);

-- Record exact updated_at for optimistic locking tests
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_ts timestamptz;
    BEGIN
      SELECT updated_at INTO v_ts
      FROM public.expenses
      WHERE id = current_setting('tripsplit.e_exp_1_id')::uuid;
      PERFORM set_config('tripsplit.e_exp_1_ts', v_ts::text, true);
    END;
    $$;
  $sql$,
  'capture initial updated_at timestamp'
);

-- Non-creator payer (member2) attempting to reassign paid_by_member_id hits 42501 RLS WITH CHECK
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_mem2_uid uuid := current_setting('tripsplit.e_member2_uid')::uuid;
      v_m0 uuid := current_setting('tripsplit.e_mem_owner')::uuid;
      v_m1 uuid := current_setting('tripsplit.e_mem_1')::uuid;
      v_m2 uuid := current_setting('tripsplit.e_mem_2')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_mem2_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_mem2_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.update_expense_with_participants_checked(
        current_setting('tripsplit.e_exp_1_id')::uuid,
        'Reassign Attempt',
        10000::bigint,
        'transport'::public.expense_category,
        v_m0,
        '2026-08-03'::date,
        'exact'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', v_m0, 'share_minor', 0),
          jsonb_build_object('member_id', v_m1, 'share_minor', 6500),
          jsonb_build_object('member_id', v_m2, 'share_minor', 3500)
        ),
        NULL,
        '',
        NULL,
        current_setting('tripsplit.e_exp_1_ts')::timestamptz
      );
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'non-creator payer cannot reassign paid_by_member_id to another member'
);

-- Unrelated active regular member (member3) cannot update even with stale timestamp (42501 precedes 40001)
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_mem3_uid uuid := current_setting('tripsplit.e_member3_uid')::uuid;
      v_m1 uuid := current_setting('tripsplit.e_mem_1')::uuid;
      v_m2 uuid := current_setting('tripsplit.e_mem_2')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_mem3_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_mem3_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.update_expense_with_participants_checked(
        current_setting('tripsplit.e_exp_1_id')::uuid,
        'Unauthorized Edit',
        10000::bigint,
        'transport'::public.expense_category,
        v_m2,
        '2026-08-03'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', v_m1, 'share_minor', 5000),
          jsonb_build_object('member_id', v_m2, 'share_minor', 5000)
        ),
        NULL,
        '',
        NULL,
        (current_setting('tripsplit.e_exp_1_ts')::timestamptz - interval '5 minutes')
      );
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'unauthorized member fails with 42501 before conflict detection'
);

-- Stale p_expected_updated_at fails with 40001 serialization conflict for owner
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_owner_uid uuid := current_setting('tripsplit.e_owner_uid')::uuid;
      v_m1 uuid := current_setting('tripsplit.e_mem_1')::uuid;
      v_m2 uuid := current_setting('tripsplit.e_mem_2')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.update_expense_with_participants_checked(
        current_setting('tripsplit.e_exp_1_id')::uuid,
        'Stale Timestamp Edit',
        12000::bigint,
        'transport'::public.expense_category,
        v_m2,
        '2026-08-03'::date,
        'equal'::public.split_type,
        jsonb_build_array(
          jsonb_build_object('member_id', v_m1, 'share_minor', 6000),
          jsonb_build_object('member_id', v_m2, 'share_minor', 6000)
        ),
        NULL,
        'Should fail 40001',
        NULL,
        (current_setting('tripsplit.e_exp_1_ts')::timestamptz - interval '1 minute')
      );
    END;
    $$;
  $sql$,
  '40001',
  NULL,
  'stale p_expected_updated_at rejects concurrent overwrite with 40001'
);

-- Matching p_expected_updated_at updates atomically and returns complete snapshot via read RPC
DO $$
DECLARE
  v_owner_uid uuid := current_setting('tripsplit.e_owner_uid')::uuid;
  v_mem_owner uuid := current_setting('tripsplit.e_mem_owner')::uuid;
  v_mem_1 uuid := current_setting('tripsplit.e_mem_1')::uuid;
  v_mem_2 uuid := current_setting('tripsplit.e_mem_2')::uuid;
  v_exp_1_id uuid := current_setting('tripsplit.e_exp_1_id')::uuid;
  v_exp_1_ts timestamptz := current_setting('tripsplit.e_exp_1_ts')::timestamptz;
  v_updated_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_owner_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_updated_id := public.update_expense_with_participants_checked(
    v_exp_1_id,
    'Shinkansen Green Car',
    12000::bigint,
    'transport'::public.expense_category,
    v_mem_owner,
    '2026-08-03'::date,
    'equal'::public.split_type,
    jsonb_build_array(
      jsonb_build_object('member_id', v_mem_owner, 'share_minor', 4000),
      jsonb_build_object('member_id', v_mem_1, 'share_minor', 4000),
      jsonb_build_object('member_id', v_mem_2, 'share_minor', 4000)
    ),
    NULL,
    'Updated atomically',
    NULL,
    v_exp_1_ts
  );
  RESET ROLE;

  PERFORM set_config('tripsplit.e_updated_id', v_updated_id::text, true);
END;
$$;

SELECT is(
  current_setting('tripsplit.e_updated_id')::uuid,
  current_setting('tripsplit.e_exp_1_id')::uuid,
  'matching p_expected_updated_at succeeds cleanly under authenticated RLS'
);

-- =============================================================================
-- 5. > 1,000 PARTICIPANT ROWS RETRIEVAL WITHOUT TRUNCATION (Tests 15-18)
-- =============================================================================

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner_uid uuid := current_setting('tripsplit.e_owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.e_trip_a_id')::uuid;
      v_m0 uuid := current_setting('tripsplit.e_mem_owner')::uuid;
      v_m1 uuid := current_setting('tripsplit.e_mem_1')::uuid;
      v_m2 uuid := current_setting('tripsplit.e_mem_2')::uuid;
      v_m3 uuid := current_setting('tripsplit.e_mem_3')::uuid;
      i integer;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner_uid::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_uid, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      -- Insert 259 additional expenses x 4 participants = 1,036 (+ 3 above = 1,039 total) -> bump to 260 additional = 1,043 participant rows!
      FOR i IN 1..260 LOOP
        PERFORM public.create_expense_with_participants(
          v_trip_a,
          format('Bulk Expense #%s', i),
          1000::bigint,
          'food'::public.expense_category,
          v_m0,
          '2026-08-05'::date,
          'equal'::public.split_type,
          jsonb_build_array(
            jsonb_build_object('member_id', v_m0, 'share_minor', 250),
            jsonb_build_object('member_id', v_m1, 'share_minor', 250),
            jsonb_build_object('member_id', v_m2, 'share_minor', 250),
            jsonb_build_object('member_id', v_m3, 'share_minor', 250)
          ),
          NULL,
          '',
          NULL
        );
      END LOOP;

      RESET ROLE;
    END;
    $$;
  $sql$,
  'create 260 x 4 = 1,040+ expense_participants rows in Trip A'
);

DO $$
DECLARE
  v_mem_uid uuid := current_setting('tripsplit.e_member_uid')::uuid;
  v_trip_a uuid := current_setting('tripsplit.e_trip_a_id')::uuid;
  v_snapshot jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_mem_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_mem_uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_snapshot := public.get_trip_expenses_with_participants(v_trip_a);
  RESET ROLE;

  PERFORM set_config('tripsplit.e_bulk_snapshot', v_snapshot::text, true);
END;
$$;

SELECT ok(
  (
    SELECT jsonb_array_length(current_setting('tripsplit.e_bulk_snapshot')::jsonb) = 261
      AND (
        SELECT SUM(jsonb_array_length(elem -> 'participants'))
        FROM jsonb_array_elements(current_setting('tripsplit.e_bulk_snapshot')::jsonb) AS elem
      ) = 1043
  ),
  'get_trip_expenses_with_participants returns all 261 expenses and 1,043 embedded participants without 1,000-row truncation under authenticated RLS'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(current_setting('tripsplit.e_bulk_snapshot')::jsonb) AS exp
    WHERE jsonb_array_length(exp -> 'participants') = 0
       OR (
         SELECT COALESCE(SUM((part ->> 'share_minor')::bigint), 0)
         FROM jsonb_array_elements(exp -> 'participants') AS part
       ) <> (exp ->> 'amount_minor')::bigint
  ),
  'zero expenses in authenticated RLS snapshot have missing participants or inconsistent split totals'
);

SELECT ok(
  (
    SELECT (exp ->> 'title') = 'Shinkansen Green Car'
      AND (exp ->> 'amount_minor') = '12000'
      AND jsonb_array_length(exp -> 'participants') = 3
    FROM jsonb_array_elements(current_setting('tripsplit.e_bulk_snapshot')::jsonb) AS exp
    WHERE (exp ->> 'id')::uuid = current_setting('tripsplit.e_exp_1_id')::uuid
  ),
  'authenticated RLS snapshot reflects updated expense title, text minor-unit amount, and all 3 participants'
);

SELECT * FROM finish();

ROLLBACK;
