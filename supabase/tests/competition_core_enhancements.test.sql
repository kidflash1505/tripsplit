-- =============================================================================
-- TripSplit: pgTAP Tests for Competition Core Enhancements (Migration 005)
-- File: supabase/tests/competition_core_enhancements.test.sql
--
-- Scope:
--   - Executes positive & negative checks inside a rolled-back transaction
--     using SET LOCAL ROLE authenticated to validate real RLS & trigger paths.
-- =============================================================================

BEGIN;

SET LOCAL search_path = public, extensions, pg_temp;

SELECT plan(9);

-- 0. FIXTURES
SELECT
  set_config('tripsplit.c_owner_uid',  '66666666-6666-4666-8666-666666666601', true),
  set_config('tripsplit.c_admin_uid',  '66666666-6666-4666-8666-666666666602', true),
  set_config('tripsplit.c_early_uid',  '66666666-6666-4666-8666-666666666603', true),
  set_config('tripsplit.c_late_uid',   '66666666-6666-4666-8666-666666666604', true),
  set_config('tripsplit.c_trip_id',    '77777777-7777-4777-8777-777777777701', true);

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (current_setting('tripsplit.c_owner_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'comp-owner@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Aarav Host"}'::jsonb, now(), now()),
  (current_setting('tripsplit.c_admin_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'comp-admin@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Meera Admin"}'::jsonb, now(), now()),
  (current_setting('tripsplit.c_early_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'comp-early@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Kabir Member"}'::jsonb, now(), now()),
  (current_setting('tripsplit.c_late_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'comp-late@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Diya Late"}'::jsonb, now(), now());

-- Test 1: Schema objects and enum value 'bike' exist, and RPC grants exclude anon
SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'transport_mode'
      AND e.enumlabel = 'bike'
  )
  AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'trips' AND column_name = 'origin'
  )
  AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'expenses' AND column_name IN ('is_advance', 'admin_attendance_override')
    GROUP BY table_name
    HAVING count(*) = 2
  )
  AND NOT has_function_privilege('anon', 'public.leave_trip(uuid, date)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.leave_trip(uuid, date)', 'EXECUTE'),
  'migration 005 enum, columns, and strict RPC grants are present'
);

-- Create trip via owner under authenticated RLS
DO $$
DECLARE
  v_owner uuid := current_setting('tripsplit.c_owner_uid')::uuid;
  v_admin uuid := current_setting('tripsplit.c_admin_uid')::uuid;
  v_early uuid := current_setting('tripsplit.c_early_uid')::uuid;
  v_late uuid := current_setting('tripsplit.c_late_uid')::uuid;
  v_trip uuid := current_setting('tripsplit.c_trip_id')::uuid;
  v_m_owner uuid;
  v_m_late uuid;
  v_s1 uuid;
  v_s2 uuid;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.trips (id, owner_id, title, origin, destination, start_date, end_date, currency, status)
  VALUES (v_trip, v_owner, 'Rajasthan Circuit', 'New Delhi', 'Udaipur', '2026-12-10', '2026-12-16', 'INR', 'ongoing');

  SELECT id INTO v_m_owner FROM public.trip_members WHERE trip_id = v_trip AND user_id = v_owner;

  INSERT INTO public.trip_members (trip_id, user_id, display_name, role, membership_status, joined_at)
  VALUES
    (v_trip, v_admin, 'Meera Admin', 'admin', 'active', now()),
    (v_trip, v_early, 'Kabir Member', 'member', 'active', now());

  INSERT INTO public.trip_members (trip_id, user_id, display_name, role, membership_status, join_date, joined_at)
  VALUES
    (v_trip, v_late, 'Diya Late', 'member', 'active', '2026-12-12', now())
  RETURNING id INTO v_m_late;

  v_s1 := public.create_trip_stop_atomic(v_trip, 'Jaipur', 'Jaipur, RJ', '2026-12-10', '2026-12-12', '', NULL);
  v_s2 := public.create_trip_stop_atomic(v_trip, 'Pushkar', 'Pushkar, RJ', '2026-12-12', '2026-12-14', '', NULL);
  PERFORM public.upsert_trip_leg_atomic(v_trip, v_s1, v_s2, 'bike', 180, 145.5, 25000, 'Royal Enfield', NULL, '');

  RESET ROLE;

  PERFORM set_config('tripsplit.c_m_owner', v_m_owner::text, true);
  PERFORM set_config('tripsplit.c_m_late', v_m_late::text, true);
END;
$$;

-- Test 2: Trip origin & bike leg saved cleanly under RLS
SELECT is(
  (SELECT l.transport_mode::text || '|' || t.origin
   FROM public.trip_legs l
   JOIN public.trips t ON t.id = l.trip_id
   WHERE t.id = current_setting('tripsplit.c_trip_id')::uuid),
  'bike|New Delhi',
  'trips.origin and bike transport_mode persist cleanly'
);

-- Test 3: By default (override=false), late joiner is blocked on Day 1 expense
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.c_owner_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.c_trip_id')::uuid;
      v_m_owner uuid := current_setting('tripsplit.c_m_owner')::uuid;
      v_m_late uuid := current_setting('tripsplit.c_m_late')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.create_expense_with_participants_v2(
        v_trip,
        'Jaipur Dinner',
        20000,
        'food',
        v_m_owner,
        '2026-12-10',
        'equal',
        jsonb_build_array(
          jsonb_build_object('member_id', v_m_owner, 'share_minor', 10000),
          jsonb_build_object('member_id', v_m_late, 'share_minor', 10000)
        ),
        NULL,
        '',
        NULL,
        false,
        false
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'late joiner excluded by default before join_date'
);

-- Test 4: Regular member cannot use admin_attendance_override
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_early uuid := current_setting('tripsplit.c_early_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.c_trip_id')::uuid;
      v_m_owner uuid := current_setting('tripsplit.c_m_owner')::uuid;
      v_m_late uuid := current_setting('tripsplit.c_m_late')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_early, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.create_expense_with_participants_v2(
        v_trip,
        'Unauthorized Override',
        20000,
        'food',
        v_m_owner,
        '2026-12-10',
        'equal',
        jsonb_build_array(
          jsonb_build_object('member_id', v_m_owner, 'share_minor', 10000),
          jsonb_build_object('member_id', v_m_late, 'share_minor', 10000)
        ),
        NULL,
        '',
        NULL,
        true,
        true
      );
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'regular member cannot set admin_attendance_override'
);

-- Test 5: Admin CAN create an advance expense with explicit attendance override for active late joiner
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_admin uuid := current_setting('tripsplit.c_admin_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.c_trip_id')::uuid;
      v_m_owner uuid := current_setting('tripsplit.c_m_owner')::uuid;
      v_m_late uuid := current_setting('tripsplit.c_m_late')::uuid;
      v_exp_id uuid;
      v_snap jsonb;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_exp_id := public.create_expense_with_participants_v2(
        v_trip,
        'Group Hotel Advance Deposit',
        40000,
        'lodging',
        v_m_owner,
        '2026-12-10',
        'equal',
        jsonb_build_array(
          jsonb_build_object('member_id', v_m_owner, 'share_minor', 20000),
          jsonb_build_object('member_id', v_m_late, 'share_minor', 20000)
        ),
        NULL,
        'Shared haveli advance',
        NULL,
        true,
        true
      );
      v_snap := public.get_trip_expenses_with_participants(v_trip);
      IF (v_snap -> 0 ->> 'is_advance')::boolean <> true
         OR (v_snap -> 0 ->> 'admin_attendance_override')::boolean <> true THEN
        RAISE EXCEPTION 'Snapshot RPC did not expose advance/override flags';
      END IF;
      PERFORM set_config('tripsplit.c_exp_id', v_exp_id::text, true);
    END;
    $$;
  $sql$,
  'admin can include active late joiner in advance expense with override'
);

-- Test 6: Owner cannot leave own trip via leave_trip
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.c_owner_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.c_trip_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.leave_trip(v_trip, '2026-12-13');
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'owner cannot leave own trip'
);

-- Test 7: Regular member CAN leave trip early with leave_trip and leave_date is recorded
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_early uuid := current_setting('tripsplit.c_early_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.c_trip_id')::uuid;
      v_m_id uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_early, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      v_m_id := public.leave_trip(v_trip, '2026-12-12');
      RESET ROLE;
      PERFORM set_config('tripsplit.c_m_early', v_m_id::text, true);
    END;
    $$;
  $sql$,
  'active member can leave trip cleanly with recorded leave_date'
);

-- Test 8: Verify departed member has status='removed' and leave_date='2026-12-12'
SELECT is(
  (SELECT membership_status::text || '|' || leave_date::text
   FROM public.trip_members
   WHERE id = current_setting('tripsplit.c_m_early')::uuid),
  'removed|2026-12-12',
  'leave_trip records exact leave_date and marks membership inactive'
);

-- Test 9: Even with admin_attendance_override=true, a removed member CANNOT be added to an expense
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.c_owner_uid')::uuid;
      v_trip uuid := current_setting('tripsplit.c_trip_id')::uuid;
      v_m_owner uuid := current_setting('tripsplit.c_m_owner')::uuid;
      v_m_early uuid := current_setting('tripsplit.c_m_early')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;
      PERFORM public.create_expense_with_participants_v2(
        v_trip,
        'Should Fail Removed Member',
        20000,
        'other',
        v_m_owner,
        '2026-12-14',
        'equal',
        jsonb_build_array(
          jsonb_build_object('member_id', v_m_owner, 'share_minor', 10000),
          jsonb_build_object('member_id', v_m_early, 'share_minor', 10000)
        ),
        NULL,
        '',
        NULL,
        false,
        true
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'admin override still blocks removed members from new expenses'
);

SELECT * FROM finish();

ROLLBACK;
