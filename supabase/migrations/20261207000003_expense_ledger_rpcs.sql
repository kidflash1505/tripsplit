-- =============================================================================
-- TripSplit: Additive Atomic Expense Ledger Read & Checked Update RPCs
-- Migration: 20261207000003_expense_ledger_rpcs.sql
--
-- Rationale:
--   1. Reading `expenses` and `expense_participants` in separate PostgREST calls
--      can return torn snapshots across concurrent writes and is subject to
--      PostgREST's 1,000-row response cap (`db-max-rows`). A single-statement
--      SECURITY INVOKER RPC returning one scalar JSONB array reads everything
--      in a single MVCC transaction snapshot without row truncation.
--   2. Multi-account concurrent expense edits need optimistic concurrency
--      protection via `p_expected_updated_at` so two users editing the same
--      expense do not silently overwrite one another.
--
-- Security:
--   - All RPCs are SECURITY INVOKER with pinned `search_path = public, pg_temp`.
--   - Existing RLS policies on `trips`, `trip_members`, `expenses`, and
--     `expense_participants` remain authoritative and unmodified.
--   - Explicit EXECUTE grants are restricted strictly to `authenticated`.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Fetch all trip expenses and embedded participant allocations atomically.
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 2. Optimistically checked expense + participant replacement RPC.
--    Delegates to `public.update_expense_with_participants` inside the same
--    transaction after locking the expense row and verifying `updated_at`.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_expense_with_participants_checked(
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
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_current_updated_at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF p_expense_id IS NULL THEN
    RAISE EXCEPTION 'p_expense_id is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT e.updated_at
    INTO v_current_updated_at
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

  RETURN public.update_expense_with_participants(
    p_expense_id,
    p_title,
    p_amount_minor,
    p_category,
    p_paid_by_member_id,
    p_expense_date,
    p_split_type,
    p_participants,
    p_stop_id,
    p_notes,
    p_receipt_url
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_trip_expenses_with_participants(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_expense_with_participants_checked(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, timestamptz) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_trip_expenses_with_participants(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_expense_with_participants_checked(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text, timestamptz) TO authenticated;
