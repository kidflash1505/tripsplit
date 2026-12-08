-- =============================================================================
-- TripSplit: pgTAP Tests for Atomic Route RPCs, Deferred Constraints & Guards
-- File: supabase/tests/route_atomic_rpcs.test.sql
--
-- Scope & Limitations:
--   - Tests migrations 20261207000001_initial_tripsplit_schema.sql and
--     20261207000002_route_atomic_rpcs.sql inside a rollback pgTAP transaction.
--   - Validates privilege boundaries, RLS enforcement, single-transaction
--     multi-step constraint deferral (C1), removed-member handling &
--     reinstatement validation (C3), consecutive-leg upserts & middle-stop
--     cleanup (H1), and stop-date / attendance-window guards (H2).
--   - Note: Single-transaction pgTAP cannot simulate true multi-session row
--     lock contention across two concurrent DB connections; row-locking order
--     (trips -> trip_stops ORDER BY id) is verified structurally and within one
--     transaction here.
-- =============================================================================

BEGIN;

SET LOCAL search_path = public, extensions, pg_temp;

SELECT plan(25);

-- =============================================================================
-- 0. SYNTHETIC FIXTURE IDS
-- =============================================================================

SELECT
  set_config('tripsplit.r_owner_uid',    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', true),
  set_config('tripsplit.r_admin_uid',    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', true),
  set_config('tripsplit.r_member_uid',   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03', true),
  set_config('tripsplit.r_invited_uid',  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04', true),
  set_config('tripsplit.r_removed_uid',  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05', true),
  set_config('tripsplit.r_outsider_uid', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa06', true),
  set_config('tripsplit.r_trip_a_id',    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', true),
  set_config('tripsplit.r_trip_b_id',    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', true),
  set_config('tripsplit.r_stop_1_id',    'cccccccc-cccc-4ccc-8ccc-cccccccccc01', true),
  set_config('tripsplit.r_stop_2_id',    'cccccccc-cccc-4ccc-8ccc-cccccccccc02', true),
  set_config('tripsplit.r_stop_3_id',    'cccccccc-cccc-4ccc-8ccc-cccccccccc03', true),
  set_config('tripsplit.r_stop_b1_id',   'cccccccc-cccc-4ccc-8ccc-cccccccccc04', true),
  set_config('tripsplit.r_mem_removed',  'dddddddd-dddd-4ddd-8ddd-dddddddddd05', true);

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (current_setting('tripsplit.r_owner_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'route-owner@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Route Owner"}'::jsonb, now(), now()),
  (current_setting('tripsplit.r_admin_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'route-admin@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Route Admin"}'::jsonb, now(), now()),
  (current_setting('tripsplit.r_member_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'route-member@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Route Member"}'::jsonb, now(), now()),
  (current_setting('tripsplit.r_invited_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'route-invited@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Route Invited"}'::jsonb, now(), now()),
  (current_setting('tripsplit.r_removed_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'route-removed@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Route Removed"}'::jsonb, now(), now()),
  (current_setting('tripsplit.r_outsider_uid')::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'route-outsider@tripsplit.test', '',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Route Outsider"}'::jsonb, now(), now());

-- =============================================================================
-- 1. RPC PRIVILEGE & SECURITY METADATA CHECKS (Tests 1-4)
-- =============================================================================

SELECT ok(
  NOT has_function_privilege('anon', 'public.reorder_trip_stops(uuid, uuid[])', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.delete_trip_stop_and_reindex(uuid, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.insert_trip_stop_at_position(uuid, text, text, date, date, text, integer)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.update_trip_stop_with_order(uuid, uuid, text, text, date, date, text, integer)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.upsert_trip_leg(uuid, uuid, uuid, public.transport_mode, integer, numeric, bigint, text, text, text, uuid)', 'EXECUTE'),
  'anon has zero EXECUTE privileges on all 5 route RPCs'
);

SELECT ok(
  has_function_privilege('authenticated', 'public.reorder_trip_stops(uuid, uuid[])', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.delete_trip_stop_and_reindex(uuid, uuid)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.insert_trip_stop_at_position(uuid, text, text, date, date, text, integer)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.update_trip_stop_with_order(uuid, uuid, text, text, date, date, text, integer)', 'EXECUTE')
  AND has_function_privilege('authenticated', 'public.upsert_trip_leg(uuid, uuid, uuid, public.transport_mode, integer, numeric, bigint, text, text, text, uuid)', 'EXECUTE'),
  'authenticated can EXECUTE all 5 route RPCs'
);

SELECT ok(
  NOT has_function_privilege('authenticated', 'public.guard_trip_stop_dates_against_member_attendance()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.guard_trip_stop_dates_against_member_attendance()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.guard_trip_member_attendance_window()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.guard_trip_member_attendance_window()', 'EXECUTE'),
  'trigger functions revoke EXECUTE from PUBLIC, anon, and authenticated'
);

SELECT ok(
  (
    SELECT count(*) = 5
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'reorder_trip_stops',
        'delete_trip_stop_and_reindex',
        'insert_trip_stop_at_position',
        'update_trip_stop_with_order',
        'upsert_trip_leg'
      )
      AND p.prosecdef = false
      AND EXISTS (
        SELECT 1
        FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
        WHERE cfg LIKE 'search_path=%public%pg_temp%'
      )
  ),
  'all 5 route RPCs are SECURITY INVOKER with search_path = public, pg_temp'
);

-- =============================================================================
-- 2. SEED TRIPS, STOPS, LEGS & MEMBERSHIPS (Tests 5-6)
-- =============================================================================

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
      v_outsider uuid := current_setting('tripsplit.r_outsider_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.r_trip_a_id')::uuid;
      v_trip_b uuid := current_setting('tripsplit.r_trip_b_id')::uuid;
      v_s1 uuid := current_setting('tripsplit.r_stop_1_id')::uuid;
      v_s2 uuid := current_setting('tripsplit.r_stop_2_id')::uuid;
      v_s3 uuid := current_setting('tripsplit.r_stop_3_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.trips (id, owner_id, title, destination, start_date, end_date, currency, status)
      VALUES (v_trip_a, v_owner, 'Alpine Route', 'Paris to Rome', '2026-06-12', '2026-06-26', 'EUR', 'planning');

      INSERT INTO public.trip_stops (id, trip_id, stop_order, name, location, arrival_date, departure_date)
      VALUES
        (v_s1, v_trip_a, 1, 'Paris', 'France', '2026-06-12', '2026-06-15'),
        (v_s2, v_trip_a, 2, 'Zurich', 'Switzerland', '2026-06-15', '2026-06-19'),
        (v_s3, v_trip_a, 3, 'Rome', 'Italy', '2026-06-19', '2026-06-26');

      INSERT INTO public.trip_members (
        id, trip_id, user_id, invited_email, display_name, role, membership_status,
        join_date, leave_date, join_stop_id, leave_stop_id, joined_at
      )
      VALUES
        ('dddddddd-dddd-4ddd-8ddd-dddddddddd02'::uuid, v_trip_a, current_setting('tripsplit.r_admin_uid')::uuid,
         NULL, 'Route Admin', 'admin', 'active', '2026-06-12', '2026-06-26', NULL, NULL, now()),
        ('dddddddd-dddd-4ddd-8ddd-dddddddddd03'::uuid, v_trip_a, current_setting('tripsplit.r_member_uid')::uuid,
         NULL, 'Route Member', 'member', 'active', '2026-06-12', '2026-06-26', NULL, NULL, now()),
        ('dddddddd-dddd-4ddd-8ddd-dddddddddd04'::uuid, v_trip_a, current_setting('tripsplit.r_invited_uid')::uuid,
         NULL, 'Route Invited', 'member', 'invited', '2026-06-12', '2026-06-26', NULL, NULL, NULL),
        (current_setting('tripsplit.r_mem_removed')::uuid, v_trip_a, current_setting('tripsplit.r_removed_uid')::uuid,
         NULL, 'Route Removed', 'member', 'active', '2026-06-16', '2026-06-25', v_s2, v_s3, now());

      RESET ROLE;

      PERFORM set_config('request.jwt.claim.sub', v_outsider::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      INSERT INTO public.trips (id, owner_id, title, destination, start_date, end_date, currency, status)
      VALUES (v_trip_b, v_outsider, 'Other Trip', 'Tokyo', '2026-07-01', '2026-07-05', 'USD', 'planning');

      INSERT INTO public.trip_stops (id, trip_id, stop_order, name, location, arrival_date, departure_date)
      VALUES (current_setting('tripsplit.r_stop_b1_id')::uuid, v_trip_b, 1, 'Tokyo', 'Japan', '2026-07-01', '2026-07-05');

      RESET ROLE;
    END;
    $$;
  $sql$,
  'seed Trip A (3 stops + owner/admin/member/invited/removed) and Outsider Trip B'
);

-- Test C3 active-member inversion block BEFORE removing member, plus role denials
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.reorder_trip_stops(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        ARRAY[
          current_setting('tripsplit.r_stop_1_id')::uuid,
          current_setting('tripsplit.r_stop_3_id')::uuid,
          current_setting('tripsplit.r_stop_2_id')::uuid
        ]
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'C3: active member with join_stop=S2 and leave_stop=S3 blocks inverted stop reorder'
);

-- =============================================================================
-- 3. RLS AUTHORIZATION ENFORCEMENT ACROSS ROLES (Tests 7-9)
-- =============================================================================

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_member uuid := current_setting('tripsplit.r_member_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_member::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_member, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.upsert_trip_leg(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_1_id')::uuid,
        current_setting('tripsplit.r_stop_2_id')::uuid,
        'train'::public.transport_mode
      );
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'regular active member cannot call upsert_trip_leg'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_invited uuid := current_setting('tripsplit.r_invited_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_invited::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_invited, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.insert_trip_stop_at_position(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        'Invited Inject', 'Nowhere', '2026-06-14', '2026-06-15'
      );
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'invited member cannot insert trip stops'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_outsider uuid := current_setting('tripsplit.r_outsider_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_outsider::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_outsider, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.reorder_trip_stops(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        ARRAY[
          current_setting('tripsplit.r_stop_3_id')::uuid,
          current_setting('tripsplit.r_stop_2_id')::uuid,
          current_setting('tripsplit.r_stop_1_id')::uuid
        ]
      );
    END;
    $$;
  $sql$,
  '42501',
  NULL,
  'outsider cannot reorder another trip stops'
);

-- =============================================================================
-- 4. C3 REMOVED MEMBER & C1 MULTI-STEP SAME-TX DEFERRED CONSTRAINTS (Tests 10-13)
-- =============================================================================

-- Soft-remove member, then run multiple back-to-back RPC calls in the SAME transaction!
-- Before C1 fix, call #1 set trip_stops_trip_order_uq IMMEDIATE so call #2 failed with 23505.
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
      v_admin uuid := current_setting('tripsplit.r_admin_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.r_trip_a_id')::uuid;
      v_s1 uuid := current_setting('tripsplit.r_stop_1_id')::uuid;
      v_s2 uuid := current_setting('tripsplit.r_stop_2_id')::uuid;
      v_s3 uuid := current_setting('tripsplit.r_stop_3_id')::uuid;
      v_tmp_stop uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      -- Soft-remove member with join_stop=S2, leave_stop=S3
      UPDATE public.trip_members
      SET membership_status = 'removed'
      WHERE id = current_setting('tripsplit.r_mem_removed')::uuid;

      -- 1) Reorder inverting S2 and S3 now succeeds because removed members are excluded (C3)
      PERFORM public.reorder_trip_stops(v_trip_a, ARRAY[v_s1, v_s3, v_s2]);

      -- 2) Second multi-row reorder back to [S1, S2, S3] in SAME transaction succeeds (C1)
      PERFORM public.reorder_trip_stops(v_trip_a, ARRAY[v_s1, v_s2, v_s3]);

      RESET ROLE;

      -- 3) Active admin runs insert -> move -> delete in the SAME transaction (C1 + admin RLS)
      PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      v_tmp_stop := public.insert_trip_stop_at_position(
        v_trip_a, 'Lyon', 'France', '2026-06-14', '2026-06-15', 'Mid insert', 2
      );
      PERFORM public.update_trip_stop_with_order(
        v_trip_a, v_tmp_stop, 'Lyon Moved', 'France', '2026-06-14', '2026-06-15', 'Move to 1', 1
      );
      PERFORM public.delete_trip_stop_and_reindex(v_trip_a, v_tmp_stop);

      RESET ROLE;
    END;
    $$;
  $sql$,
  'C1 & C3: multi-step reorder -> insert -> update-with-order -> delete in one transaction succeed cleanly with removed member'
);

SELECT is(
  (
    SELECT string_agg(s.id::text || ':' || s.stop_order::text, ',' ORDER BY s.stop_order)
    FROM public.trip_stops s
    WHERE s.trip_id = current_setting('tripsplit.r_trip_a_id')::uuid
  ),
  current_setting('tripsplit.r_stop_1_id') || ':1,' ||
  current_setting('tripsplit.r_stop_2_id') || ':2,' ||
  current_setting('tripsplit.r_stop_3_id') || ':3',
  'stops remain contiguously indexed 1, 2, 3 after multi-step route edits'
);

-- C3: Reinstating removed member while S2/S3 inverted must fail (23514), and succeed when repaired
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.r_trip_a_id')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      -- Invert [S1, S3, S2] while member is removed
      PERFORM public.reorder_trip_stops(
        v_trip_a,
        ARRAY[
          current_setting('tripsplit.r_stop_1_id')::uuid,
          current_setting('tripsplit.r_stop_3_id')::uuid,
          current_setting('tripsplit.r_stop_2_id')::uuid
        ]
      );
      RESET ROLE;
    END;
    $$;
  $sql$,
  'C3 setup: invert [S1, S3, S2] while member is removed'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      UPDATE public.trip_members
      SET membership_status = 'active'
      WHERE id = current_setting('tripsplit.r_mem_removed')::uuid;
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'C3: reinstating removed member with still-inverted join/leave stops raises 23514'
);

-- Restore [S1, S2, S3] and reinstate with repaired stop links cleanly -> note we test repairing stop links WHILE [S1, S3, S2] is inverted!
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      -- Atomic reinstatement + clearing stop links while keeping valid dates
      UPDATE public.trip_members
      SET
        membership_status = 'active',
        join_stop_id = NULL,
        leave_stop_id = NULL
      WHERE id = current_setting('tripsplit.r_mem_removed')::uuid;

      -- Restore [S1, S2, S3] and re-attach valid S2 / S3 stops on reinstated member
      PERFORM public.reorder_trip_stops(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        ARRAY[
          current_setting('tripsplit.r_stop_1_id')::uuid,
          current_setting('tripsplit.r_stop_2_id')::uuid,
          current_setting('tripsplit.r_stop_3_id')::uuid
        ]
      );

      UPDATE public.trip_members
      SET
        join_stop_id = current_setting('tripsplit.r_stop_2_id')::uuid,
        leave_stop_id = current_setting('tripsplit.r_stop_3_id')::uuid
      WHERE id = current_setting('tripsplit.r_mem_removed')::uuid;

      RESET ROLE;
    END;
    $$;
  $sql$,
  'C3: atomic reinstatement clearing inverted stops succeeds and member can later re-link stops'
);

-- =============================================================================
-- 5. H1 UPSERT_TRIP_LEG & MIDDLE-STOP LEG RECONCILIATION (Tests 14-20)
-- =============================================================================

SELECT lives_ok(
  $sql$
    DO $$
    DECLARE
      v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
      v_trip_a uuid := current_setting('tripsplit.r_trip_a_id')::uuid;
      v_s1 uuid := current_setting('tripsplit.r_stop_1_id')::uuid;
      v_s2 uuid := current_setting('tripsplit.r_stop_2_id')::uuid;
      v_s3 uuid := current_setting('tripsplit.r_stop_3_id')::uuid;
      v_leg1 uuid;
      v_leg2 uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      v_leg1 := public.upsert_trip_leg(
        v_trip_a, v_s1, v_s2, 'train'::public.transport_mode, 240, 480.50, 8900, 'TGV', 'PNR1', 'Initial'
      );
      -- Update existing leg via p_leg_id
      PERFORM public.upsert_trip_leg(
        v_trip_a, v_s1, v_s2, 'flight'::public.transport_mode, 75, 490.00, 12500, 'AirFrance', 'AF12', 'Updated', v_leg1
      );
      v_leg2 := public.upsert_trip_leg(
        v_trip_a, v_s2, v_s3, 'train'::public.transport_mode, 195, 390.00, 6400, 'Trenitalia', 'IT99', 'Leg 2'
      );

      RESET ROLE;
      PERFORM set_config('tripsplit.r_leg1_id', v_leg1::text, true);
      PERFORM set_config('tripsplit.r_leg2_id', v_leg2::text, true);
    END;
    $$;
  $sql$,
  'H1: upsert_trip_leg creates and updates consecutive transport legs'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.upsert_trip_leg(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_1_id')::uuid,
        current_setting('tripsplit.r_stop_1_id')::uuid,
        'train'::public.transport_mode
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'H1: upsert_trip_leg rejects self-loop leg'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.upsert_trip_leg(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_2_id')::uuid,
        current_setting('tripsplit.r_stop_1_id')::uuid,
        'train'::public.transport_mode
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'H1: upsert_trip_leg rejects backwards leg (stop 2 -> stop 1)'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.upsert_trip_leg(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_1_id')::uuid,
        current_setting('tripsplit.r_stop_3_id')::uuid,
        'flight'::public.transport_mode
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'H1: upsert_trip_leg rejects non-consecutive leg (stop 1 -> stop 3)'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.upsert_trip_leg(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_1_id')::uuid,
        current_setting('tripsplit.r_stop_b1_id')::uuid,
        'flight'::public.transport_mode
      );
    END;
    $$;
  $sql$,
  '22023',
  NULL,
  'H1: upsert_trip_leg rejects cross-trip stop references'
);

SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      -- Duplicate insert without p_leg_id hits unique pair constraint
      PERFORM public.upsert_trip_leg(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_1_id')::uuid,
        current_setting('tripsplit.r_stop_2_id')::uuid,
        'bus'::public.transport_mode
      );
    END;
    $$;
  $sql$,
  '23505',
  NULL,
  'H1: upsert_trip_leg without p_leg_id rejects duplicate leg for same consecutive pair'
);

-- Middle-stop insertion deletes split S1->S2 leg while keeping unaffected S2->S3 leg
DO $$
DECLARE
  v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
  v_trip_a uuid := current_setting('tripsplit.r_trip_a_id')::uuid;
  v_mid_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  v_mid_id := public.insert_trip_stop_at_position(
    v_trip_a, 'Geneva', 'Switzerland', '2026-06-14', '2026-06-15', 'Between Paris and Zurich', 2
  );
  RESET ROLE;
  PERFORM set_config('tripsplit.r_mid_stop_id', v_mid_id::text, true);
END;
$$;

SELECT is(
  (
    SELECT count(*)::int || ':' || COALESCE(bool_or(id = current_setting('tripsplit.r_leg2_id')::uuid)::text, 'false')
    FROM public.trip_legs
    WHERE trip_id = current_setting('tripsplit.r_trip_a_id')::uuid
  ),
  '1:true',
  'H1: middle-stop insert deletes split leg S1->S2 while preserving consecutive S2->S3 leg'
);

-- =============================================================================
-- 6. H2 STOP-DATE EDITS & MEMBER ATTENDANCE INVARIANTS (Tests 21-24)
-- =============================================================================

-- Currently r_mem_removed (now active) has join_stop=S2 (Jun 15-19), join_date='2026-06-16',
-- leave_stop=S3 (Jun 19-26), leave_date='2026-06-25'.
-- Shrinking S2 departure_date before '2026-06-16' must fail (23514).
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.update_trip_stop_with_order(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_2_id')::uuid,
        'Zurich', 'Switzerland', '2026-06-12', '2026-06-15', '', NULL
      );
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'H2: editing stop dates past a linked member join_date fails atomically with 23514'
);

-- Direct trip_members update setting join_date > join_stop.departure_date must fail (23514)
SELECT throws_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      UPDATE public.trip_members
      SET join_date = '2026-06-21'::date
      WHERE id = current_setting('tripsplit.r_mem_removed')::uuid;
    END;
    $$;
  $sql$,
  '23514',
  NULL,
  'H2: setting member join_date past join_stop departure_date fails with 23514'
);

-- Compatible stop date update followed by stop delete preserves attendance dates cleanly
SELECT lives_ok(
  $sql$
    DO $$
    DECLARE v_owner uuid := current_setting('tripsplit.r_owner_uid')::uuid;
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
      SET LOCAL ROLE authenticated;

      PERFORM public.update_trip_stop_with_order(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_2_id')::uuid,
        'Zurich Extended', 'Switzerland', '2026-06-16', '2026-06-20', 'Compatible dates', NULL
      );

      PERFORM public.delete_trip_stop_and_reindex(
        current_setting('tripsplit.r_trip_a_id')::uuid,
        current_setting('tripsplit.r_stop_2_id')::uuid
      );

      RESET ROLE;
    END;
    $$;
  $sql$,
  'H2: compatible stop date edit succeeds and subsequent stop deletion preserves attendance'
);

SELECT ok(
  (
    SELECT join_stop_id IS NULL
      AND join_date = '2026-06-16'::date
      AND leave_stop_id = current_setting('tripsplit.r_stop_3_id')::uuid
    FROM public.trip_members
    WHERE id = current_setting('tripsplit.r_mem_removed')::uuid
  ),
  'deleting stop preserves effective join_date cleanly alongside remaining leave_stop_id'
);

SELECT * FROM finish();

ROLLBACK;
