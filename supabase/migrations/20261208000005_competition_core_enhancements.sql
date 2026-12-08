-- =============================================================================
-- TripSplit: Forward-Only Competition Core Enhancements
-- Migration: 20261208000005_competition_core_enhancements.sql
--
-- Scope (purely additive / forward-only; preserves all existing tables, users,
-- trips, memberships, routes, expenses, settlements, and security guarantees):
--   1. Add 'bike' (Bike / Two-Wheeler) to public.transport_mode.
--   2. Add trips.origin text NOT NULL DEFAULT '' for explicit Origin + Destination.
--   3. Add expenses.is_advance and expenses.admin_attendance_override columns:
--      - Server-enforced trigger ensures ONLY trip owners/admins may set
--        admin_attendance_override = true.
--      - Attendance validation preserves strict late-joiner & early-leaver
--        exclusion by default (admin_attendance_override = false) while
--        allowing an admin/owner to explicitly include an active member when
--        admin_attendance_override = true (still blocking removed/invited rows).
--   4. Update get_trip_expenses_with_participants to emit is_advance &
--      admin_attendance_override, and add create_expense_with_participants_v2 /
--      update_expense_with_participants_v2 RPCs.
--   5. Add leave_trip(p_trip_id, p_leave_date) RPC so active non-owner
--      members can self-leave with a recorded end date while preserving all
--      historical financial records.
-- =============================================================================

-- =============================================================================
-- 1. ADD 'bike' TO public.transport_mode ENUM
-- =============================================================================

ALTER TYPE public.transport_mode ADD VALUE IF NOT EXISTS 'bike';

-- =============================================================================
-- 2. ADD origin COLUMN TO public.trips
-- =============================================================================

ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT '';

COMMENT ON COLUMN public.trips.origin IS
  'Starting city or region for the trip itinerary (optional for legacy rows).';

-- =============================================================================
-- 3. FIXED / ADVANCE EXPENSES & ADMIN ATTENDANCE OVERRIDE ON public.expenses
-- =============================================================================

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS is_advance boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_attendance_override boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.expenses.is_advance IS
  'Marks pre-paid bookings, deposits, or fixed advance expenses.';
COMMENT ON COLUMN public.expenses.admin_attendance_override IS
  'When true (permitted strictly for trip owners/admins), allows including active trip members outside their attendance date/stop window while still blocking removed or invited accounts.';

-- Guard admin_attendance_override so regular members cannot bypass attendance windows.
CREATE OR REPLACE FUNCTION public.guard_expense_admin_override()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.admin_attendance_override = TRUE
     AND current_user IN ('authenticated', 'anon')
     AND NOT public.is_trip_admin_or_owner(NEW.trip_id) THEN
    RAISE EXCEPTION 'Only trip owners and admins may override attendance eligibility for an expense'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS expenses_guard_admin_override ON public.expenses;
CREATE TRIGGER expenses_guard_admin_override
  BEFORE INSERT OR UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.guard_expense_admin_override();

-- Update expense_participants trigger to honor expenses.admin_attendance_override
-- while continuing to verify active membership inside the same trip.
CREATE OR REPLACE FUNCTION public.guard_expense_participant_attendance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_expense record;
  v_member_status public.membership_status;
BEGIN
  SELECT e.expense_date, e.stop_id, e.admin_attendance_override
    INTO v_expense
  FROM public.expenses e
  WHERE e.id = NEW.expense_id
    AND e.trip_id = NEW.trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense % not found in trip %', NEW.expense_id, NEW.trip_id
      USING ERRCODE = '23514';
  END IF;

  IF v_expense.admin_attendance_override = TRUE THEN
    SELECT tm.membership_status
      INTO v_member_status
    FROM public.trip_members tm
    WHERE tm.id = NEW.member_id
      AND tm.trip_id = NEW.trip_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Expense participant % does not belong to trip %', NEW.member_id, NEW.trip_id
        USING ERRCODE = '23514';
    END IF;

    IF v_member_status <> 'active' THEN
      RAISE EXCEPTION 'Expense participant % must be an active trip member (current status: %)', NEW.member_id, v_member_status
        USING ERRCODE = '23514';
    END IF;
  ELSE
    PERFORM public.validate_expense_member_eligibility(
      NEW.trip_id,
      NEW.member_id,
      v_expense.expense_date,
      v_expense.stop_id
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_expense_participants_on_expense_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_expense record;
  v_participant record;
  v_member_status public.membership_status;
BEGIN
  -- Allow FK ON DELETE SET NULL (stop_id) cascade when deleting a stop without
  -- rewriting or breaking historical expense snapshots; direct/RPC updates run at depth 1.
  IF NEW.stop_id IS NULL AND OLD.stop_id IS NOT NULL AND pg_trigger_depth() > 1 THEN
    RETURN NULL;
  END IF;

  SELECT e.trip_id, e.expense_date, e.stop_id, e.admin_attendance_override
    INTO v_expense
  FROM public.expenses e
  WHERE e.id = NEW.id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  FOR v_participant IN
    SELECT ep.member_id
    FROM public.expense_participants ep
    WHERE ep.expense_id = NEW.id
  LOOP
    IF v_expense.admin_attendance_override = TRUE THEN
      SELECT tm.membership_status
        INTO v_member_status
      FROM public.trip_members tm
      WHERE tm.id = v_participant.member_id
        AND tm.trip_id = v_expense.trip_id;

      IF NOT FOUND OR v_member_status <> 'active' THEN
        RAISE EXCEPTION 'Expense participant % must be an active member of trip %', v_participant.member_id, v_expense.trip_id
          USING ERRCODE = '23514';
      END IF;
    ELSE
      PERFORM public.validate_expense_member_eligibility(
        v_expense.trip_id,
        v_participant.member_id,
        v_expense.expense_date,
        v_expense.stop_id
      );
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

-- Re-create deferred constraint trigger so toggling admin_attendance_override
-- off re-validates all existing participant attendance windows cleanly.
DROP TRIGGER IF EXISTS expenses_validate_participants_attendance ON public.expenses;
CREATE CONSTRAINT TRIGGER expenses_validate_participants_attendance
  AFTER UPDATE OF expense_date, stop_id, admin_attendance_override ON public.expenses
  DEFERRABLE INITIALLY IMMEDIATE
  FOR EACH ROW
  WHEN (
    OLD.expense_date IS DISTINCT FROM NEW.expense_date
    OR OLD.stop_id IS DISTINCT FROM NEW.stop_id
    OR OLD.admin_attendance_override IS DISTINCT FROM NEW.admin_attendance_override
  )
  EXECUTE FUNCTION public.validate_expense_participants_on_expense_change();

-- =============================================================================
-- 4. SNAPSHOT & V2 EXPENSE RPCs (WITH is_advance & admin_attendance_override)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_trip_expenses_with_participants(
  p_trip_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF p_trip_id IS NULL THEN
    RAISE EXCEPTION 'p_trip_id is required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT public.is_active_trip_member(p_trip_id) THEN
    RAISE EXCEPTION 'Trip % not found or not accessible', p_trip_id
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'trip_id', e.trip_id,
        'stop_id', e.stop_id,
        'title', e.title,
        'amount_minor', e.amount_minor::text,
        'currency', e.currency,
        'category', e.category,
        'paid_by_member_id', e.paid_by_member_id,
        'expense_date', e.expense_date,
        'split_type', e.split_type,
        'is_advance', e.is_advance,
        'admin_attendance_override', e.admin_attendance_override,
        'notes', e.notes,
        'receipt_url', e.receipt_url,
        'created_by', e.created_by,
        'created_at', e.created_at,
        'updated_at', e.updated_at,
        'participants', COALESCE(p.participants, '[]'::jsonb)
      )
      ORDER BY e.expense_date DESC, e.created_at DESC, e.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.expenses e
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', ep.id,
        'trip_id', ep.trip_id,
        'expense_id', ep.expense_id,
        'member_id', ep.member_id,
        'share_minor', ep.share_minor::text,
        'created_at', ep.created_at,
        'updated_at', ep.updated_at
      )
      ORDER BY ep.member_id ASC, ep.id ASC
    ) AS participants
    FROM public.expense_participants ep
    WHERE ep.trip_id = e.trip_id
      AND ep.expense_id = e.id
  ) p ON true
  WHERE e.trip_id = p_trip_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_expense_with_participants_v2(
  p_trip_id uuid,
  p_title text,
  p_amount_minor bigint,
  p_category public.expense_category,
  p_paid_by_member_id uuid,
  p_expense_date date,
  p_split_type public.split_type,
  p_participants jsonb,
  p_stop_id uuid DEFAULT NULL,
  p_notes text DEFAULT '',
  p_receipt_url text DEFAULT NULL,
  p_is_advance boolean DEFAULT false,
  p_allow_admin_override boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_currency char(3);
  v_expense_id uuid;
  v_participant_count bigint;
  v_share_sum bigint;
  v_min_share bigint;
  v_max_share bigint;
  v_override boolean := COALESCE(p_allow_admin_override, false);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_participants IS NULL
     OR jsonb_typeof(p_participants) <> 'array'
     OR jsonb_array_length(p_participants) = 0 THEN
    RAISE EXCEPTION 'p_participants must be a non-empty JSON array'
      USING ERRCODE = '22023';
  END IF;

  IF v_override AND NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners and admins may override attendance eligibility for an expense'
      USING ERRCODE = '42501';
  END IF;

  SELECT t.currency INTO v_currency
  FROM public.trips t
  WHERE t.id = p_trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found or not accessible', p_trip_id
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.expenses (
    trip_id,
    stop_id,
    title,
    amount_minor,
    currency,
    category,
    paid_by_member_id,
    expense_date,
    split_type,
    is_advance,
    admin_attendance_override,
    notes,
    receipt_url,
    created_by
  )
  VALUES (
    p_trip_id,
    p_stop_id,
    p_title,
    p_amount_minor,
    v_currency,
    p_category,
    p_paid_by_member_id,
    p_expense_date,
    p_split_type,
    COALESCE(p_is_advance, false),
    v_override,
    COALESCE(p_notes, ''),
    p_receipt_url,
    auth.uid()
  )
  RETURNING id INTO v_expense_id;

  INSERT INTO public.expense_participants (
    trip_id,
    expense_id,
    member_id,
    share_minor
  )
  SELECT
    p_trip_id,
    v_expense_id,
    (elem ->> 'member_id')::uuid,
    (elem ->> 'share_minor')::bigint
  FROM jsonb_array_elements(p_participants) AS elem;

  SELECT
    COUNT(*),
    COALESCE(SUM(ep.share_minor), 0),
    MIN(ep.share_minor),
    MAX(ep.share_minor)
    INTO v_participant_count, v_share_sum, v_min_share, v_max_share
  FROM public.expense_participants ep
  WHERE ep.trip_id = p_trip_id
    AND ep.expense_id = v_expense_id;

  IF v_participant_count = 0 THEN
    RAISE EXCEPTION 'Expense % must have at least one participant split', v_expense_id
      USING ERRCODE = '23514';
  END IF;

  IF v_share_sum <> p_amount_minor THEN
    RAISE EXCEPTION 'Expense % participant shares sum to % minor units, expected %',
      v_expense_id, v_share_sum, p_amount_minor
      USING ERRCODE = '23514';
  END IF;

  IF p_split_type = 'equal' AND (v_max_share - v_min_share) > 1 THEN
    RAISE EXCEPTION 'Equal-split expense % shares differ by more than 1 minor unit (min %, max %)',
      v_expense_id, v_min_share, v_max_share
      USING ERRCODE = '23514';
  END IF;

  RETURN v_expense_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_expense_with_participants_v2(
  p_expense_id uuid,
  p_title text,
  p_amount_minor bigint,
  p_category public.expense_category,
  p_paid_by_member_id uuid,
  p_expense_date date,
  p_split_type public.split_type,
  p_participants jsonb,
  p_stop_id uuid DEFAULT NULL,
  p_notes text DEFAULT '',
  p_receipt_url text DEFAULT NULL,
  p_expected_updated_at timestamptz DEFAULT NULL,
  p_is_advance boolean DEFAULT false,
  p_allow_admin_override boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_trip_id uuid;
  v_current_updated_at timestamptz;
  v_participant_count bigint;
  v_share_sum bigint;
  v_min_share bigint;
  v_max_share bigint;
  v_override boolean := COALESCE(p_allow_admin_override, false);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_expense_id IS NULL THEN
    RAISE EXCEPTION 'p_expense_id is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_participants IS NULL
     OR jsonb_typeof(p_participants) <> 'array'
     OR jsonb_array_length(p_participants) = 0 THEN
    RAISE EXCEPTION 'p_participants must be a non-empty JSON array'
      USING ERRCODE = '22023';
  END IF;

  SELECT e.trip_id, e.updated_at
    INTO v_trip_id, v_current_updated_at
  FROM public.expenses e
  WHERE e.id = p_expense_id
    AND public.can_manage_expense(e.trip_id, e.id)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense % not found or not permitted to update', p_expense_id
      USING ERRCODE = '42501';
  END IF;

  IF p_expected_updated_at IS NOT NULL
     AND v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'Expense % was modified by another trip member. Refresh and retry.', p_expense_id
      USING ERRCODE = '40001';
  END IF;

  IF v_override AND NOT public.is_trip_admin_or_owner(v_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners and admins may override attendance eligibility for an expense'
      USING ERRCODE = '42501';
  END IF;

  SET CONSTRAINTS expenses_validate_participants_attendance DEFERRED;

  UPDATE public.expenses
  SET
    stop_id = p_stop_id,
    title = p_title,
    amount_minor = p_amount_minor,
    category = p_category,
    paid_by_member_id = p_paid_by_member_id,
    expense_date = p_expense_date,
    split_type = p_split_type,
    is_advance = COALESCE(p_is_advance, false),
    admin_attendance_override = v_override,
    notes = COALESCE(p_notes, ''),
    receipt_url = p_receipt_url
  WHERE id = p_expense_id;

  DELETE FROM public.expense_participants
  WHERE trip_id = v_trip_id
    AND expense_id = p_expense_id;

  INSERT INTO public.expense_participants (
    trip_id,
    expense_id,
    member_id,
    share_minor
  )
  SELECT
    v_trip_id,
    p_expense_id,
    (elem ->> 'member_id')::uuid,
    (elem ->> 'share_minor')::bigint
  FROM jsonb_array_elements(p_participants) AS elem;

  SET CONSTRAINTS expenses_validate_participants_attendance IMMEDIATE;

  SELECT
    COUNT(*),
    COALESCE(SUM(ep.share_minor), 0),
    MIN(ep.share_minor),
    MAX(ep.share_minor)
    INTO v_participant_count, v_share_sum, v_min_share, v_max_share
  FROM public.expense_participants ep
  WHERE ep.trip_id = v_trip_id
    AND ep.expense_id = p_expense_id;

  IF v_participant_count = 0 THEN
    RAISE EXCEPTION 'Expense % must have at least one participant split', p_expense_id
      USING ERRCODE = '23514';
  END IF;

  IF v_share_sum <> p_amount_minor THEN
    RAISE EXCEPTION 'Expense % participant shares sum to % minor units, expected %',
      p_expense_id, v_share_sum, p_amount_minor
      USING ERRCODE = '23514';
  END IF;

  IF p_split_type = 'equal' AND (v_max_share - v_min_share) > 1 THEN
    RAISE EXCEPTION 'Equal-split expense % shares differ by more than 1 minor unit (min %, max %)',
      p_expense_id, v_min_share, v_max_share
      USING ERRCODE = '23514';
  END IF;

  RETURN p_expense_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_expense_with_participants_v2(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, boolean, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_expense_with_participants_v2(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, timestamptz, boolean, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_expense_with_participants_v2(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, boolean, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_expense_with_participants_v2(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, timestamptz, boolean, boolean) TO authenticated;

-- =============================================================================
-- 5. MEMBER SELF-LEAVE RPC (RECORDS leave_date & MARKS INACTIVE CLEANLY)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.leave_trip(
  p_trip_id uuid,
  p_leave_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_trip public.trips%ROWTYPE;
  v_member public.trip_members%ROWTYPE;
  v_min_date date;
  v_leave_date date;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF p_trip_id IS NULL THEN
    RAISE EXCEPTION 'p_trip_id is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_trip
  FROM public.trips t
  WHERE t.id = p_trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found', p_trip_id
      USING ERRCODE = 'P0002';
  END IF;

  SELECT *
    INTO v_member
  FROM public.trip_members tm
  WHERE tm.trip_id = p_trip_id
    AND tm.user_id = v_user_id
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of trip %', p_trip_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_member.role = 'owner' THEN
    RAISE EXCEPTION 'Trip owners cannot leave their own trip'
      USING ERRCODE = '42501';
  END IF;

  IF v_member.membership_status <> 'active' THEN
    RAISE EXCEPTION 'Only active trip members can leave a trip (current status: %)', v_member.membership_status
      USING ERRCODE = '42501';
  END IF;

  v_min_date := GREATEST(v_trip.start_date, COALESCE(v_member.join_date, v_trip.start_date));
  v_leave_date := COALESCE(
    p_leave_date,
    LEAST(GREATEST(CURRENT_DATE, v_min_date), v_trip.end_date)
  );

  IF v_leave_date < v_min_date OR v_leave_date > v_trip.end_date THEN
    RAISE EXCEPTION 'Leave date must fall between % and %', v_min_date, v_trip.end_date
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.trip_members
  SET
    membership_status = 'removed',
    leave_date = v_leave_date
  WHERE id = v_member.id;

  RETURN v_member.id;
END;
$$;

REVOKE ALL ON FUNCTION public.leave_trip(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_trip(uuid, date) TO authenticated;
