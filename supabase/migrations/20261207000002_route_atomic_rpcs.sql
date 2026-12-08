-- =============================================================================
-- TripSplit: Additive Atomic Route Management RPCs & Integrity Guards
-- Migration: 20261207000002_route_atomic_rpcs.sql
--
-- Rationale:
--   PostgREST table requests execute in separate transactions. Coordinated
--   multi-row stop reordering, middle-stop insertion with leg reconciliation,
--   stop deletion + order compaction, and consecutive-stop leg upserts require
--   single-transaction RPCs so concurrent clients or mid-sequence failures
--   never leave partial state, sequence collisions, or non-consecutive legs.
--
-- Security:
--   - All RPCs are SECURITY INVOKER with pinned search_path = public, pg_temp.
--   - Existing RLS policies on trips, trip_stops, trip_legs, and trip_members
--     remain authoritative and unmodified.
--   - Explicit EXECUTE grants on RPCs are restricted strictly to authenticated.
--   - Trigger helper functions revoke EXECUTE from PUBLIC, anon, authenticated.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Reorder all stops of a trip atomically and reconcile affected trip_legs.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reorder_trip_stops(
  p_trip_id uuid,
  p_ordered_stop_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing_count integer;
  v_input_count integer;
  v_distinct_count integer;
  v_matched_count integer;
  v_invalid_member_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners or admins can reorder route stops'
      USING ERRCODE = '42501';
  END IF;

  IF p_ordered_stop_ids IS NULL
     OR array_ndims(p_ordered_stop_ids) <> 1
     OR COALESCE(array_length(p_ordered_stop_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'p_ordered_stop_ids must be a non-empty 1D UUID array'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(p_ordered_stop_ids) AS x(id)
    WHERE x.id IS NULL
  ) THEN
    RAISE EXCEPTION 'p_ordered_stop_ids must not contain NULL values'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize concurrent route edits per trip in consistent lock order
  PERFORM 1
  FROM public.trips t
  WHERE t.id = p_trip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found or not accessible', p_trip_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id
  ORDER BY s.id
  FOR UPDATE;

  SELECT COUNT(*)::integer
    INTO v_existing_count
  FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id;

  v_input_count := array_length(p_ordered_stop_ids, 1);

  SELECT COUNT(DISTINCT x.id)::integer
    INTO v_distinct_count
  FROM unnest(p_ordered_stop_ids) AS x(id);

  IF v_distinct_count <> v_input_count THEN
    RAISE EXCEPTION 'p_ordered_stop_ids must not contain duplicate stop IDs'
      USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*)::integer
    INTO v_matched_count
  FROM public.trip_stops s
  JOIN unnest(p_ordered_stop_ids) AS x(id) ON x.id = s.id
  WHERE s.trip_id = p_trip_id;

  IF v_existing_count <> v_input_count OR v_matched_count <> v_existing_count THEN
    RAISE EXCEPTION 'p_ordered_stop_ids must contain the exact set of stops belonging to trip %', p_trip_id
      USING ERRCODE = '22023';
  END IF;

  -- Prevent inverting any active or invited member stop attendance window
  -- (removed members are ignored so historical rows never deadlock reordering).
  WITH new_positions AS (
    SELECT ord.stop_id, ord.new_order::integer AS stop_order
    FROM unnest(p_ordered_stop_ids) WITH ORDINALITY AS ord(stop_id, new_order)
  )
  SELECT COUNT(*)::integer
    INTO v_invalid_member_count
  FROM public.trip_members tm
  JOIN new_positions jp ON jp.stop_id = tm.join_stop_id
  JOIN new_positions lp ON lp.stop_id = tm.leave_stop_id
  WHERE tm.trip_id = p_trip_id
    AND tm.membership_status <> 'removed'
    AND lp.stop_order < jp.stop_order;

  IF v_invalid_member_count > 0 THEN
    RAISE EXCEPTION 'Cannot reorder stops because a member leave stop would precede their join stop'
      USING ERRCODE = '23514';
  END IF;

  -- Remove any transport legs whose from/to stops are no longer consecutive
  WITH new_positions AS (
    SELECT ord.stop_id, ord.new_order::integer AS stop_order
    FROM unnest(p_ordered_stop_ids) WITH ORDINALITY AS ord(stop_id, new_order)
  )
  DELETE FROM public.trip_legs l
  WHERE l.trip_id = p_trip_id
    AND NOT EXISTS (
      SELECT 1
      FROM new_positions p_from
      JOIN new_positions p_to
        ON p_to.stop_order = p_from.stop_order + 1
      WHERE p_from.stop_id = l.from_stop_id
        AND p_to.stop_id = l.to_stop_id
    );

  -- Explicitly defer uniqueness before multi-row stop_order assignment so
  -- prior IMMEDIATE checks in the same transaction never cause transient 23505s.
  SET CONSTRAINTS trip_stops_trip_order_uq DEFERRED;

  -- Apply 1..N contiguous stop_order values safely inside transaction
  UPDATE public.trip_stops s
  SET stop_order = ord.new_order::integer
  FROM unnest(p_ordered_stop_ids) WITH ORDINALITY AS ord(stop_id, new_order)
  WHERE s.trip_id = p_trip_id
    AND s.id = ord.stop_id;

  SET CONSTRAINTS trip_stops_trip_order_uq IMMEDIATE;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Delete a stop and compact remaining stop_order values to 1..N atomically.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_trip_stop_and_reindex(
  p_trip_id uuid,
  p_stop_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners or admins can delete route stops'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.trips t
  WHERE t.id = p_trip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found or not accessible', p_trip_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id
  ORDER BY s.id
  FOR UPDATE;

  -- Trigger preserves member attendance dates; FK cascades trip_legs and nullifies stop refs
  DELETE FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id
    AND s.id = p_stop_id
  RETURNING s.id INTO v_deleted_id;

  IF v_deleted_id IS NULL THEN
    RAISE EXCEPTION 'Stop % not found in trip %', p_stop_id, p_trip_id
      USING ERRCODE = 'P0002';
  END IF;

  -- Explicitly defer uniqueness before multi-row compaction so prior IMMEDIATE
  -- checks in the same transaction never fail on transient shifts.
  SET CONSTRAINTS trip_stops_trip_order_uq DEFERRED;

  WITH ranked AS (
    SELECT
      s.id,
      ROW_NUMBER() OVER (ORDER BY s.stop_order ASC, s.created_at ASC, s.id ASC)::integer AS next_order
    FROM public.trip_stops s
    WHERE s.trip_id = p_trip_id
  )
  UPDATE public.trip_stops s
  SET stop_order = ranked.next_order
  FROM ranked
  WHERE s.trip_id = p_trip_id
    AND s.id = ranked.id
    AND s.stop_order IS DISTINCT FROM ranked.next_order;

  SET CONSTRAINTS trip_stops_trip_order_uq IMMEDIATE;

  -- Prune any non-consecutive legs that may remain after stop removal/compaction
  DELETE FROM public.trip_legs l
  WHERE l.trip_id = p_trip_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.trip_stops s_from
      JOIN public.trip_stops s_to
        ON s_to.trip_id = s_from.trip_id
       AND s_to.stop_order = s_from.stop_order + 1
      WHERE s_from.trip_id = p_trip_id
        AND s_from.id = l.from_stop_id
        AND s_to.id = l.to_stop_id
    );
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Insert a new stop at a chosen 1..N+1 sequence position cleanly.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.insert_trip_stop_at_position(
  p_trip_id uuid,
  p_name text,
  p_location text,
  p_arrival_date date,
  p_departure_date date,
  p_notes text DEFAULT '',
  p_position integer DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count integer;
  v_target_pos integer;
  v_new_stop_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners or admins can add route stops'
      USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR char_length(btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Stop name is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_arrival_date IS NULL OR p_departure_date IS NULL THEN
    RAISE EXCEPTION 'Arrival and departure dates are required'
      USING ERRCODE = '22023';
  END IF;

  IF p_departure_date < p_arrival_date THEN
    RAISE EXCEPTION 'Departure date must be on or after arrival date'
      USING ERRCODE = '23514';
  END IF;

  PERFORM 1
  FROM public.trips t
  WHERE t.id = p_trip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found or not accessible', p_trip_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id
  ORDER BY s.id
  FOR UPDATE;

  -- Explicitly defer uniqueness before normalizing and shifting stop_order values
  SET CONSTRAINTS trip_stops_trip_order_uq DEFERRED;

  -- Normalize existing stops to contiguous 1..v_count first
  WITH ranked AS (
    SELECT
      s.id,
      ROW_NUMBER() OVER (ORDER BY s.stop_order ASC, s.created_at ASC, s.id ASC)::integer AS next_order
    FROM public.trip_stops s
    WHERE s.trip_id = p_trip_id
  )
  UPDATE public.trip_stops s
  SET stop_order = ranked.next_order
  FROM ranked
  WHERE s.trip_id = p_trip_id
    AND s.id = ranked.id
    AND s.stop_order IS DISTINCT FROM ranked.next_order;

  SELECT COUNT(*)::integer
    INTO v_count
  FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id;

  v_target_pos := COALESCE(p_position, v_count + 1);

  IF v_target_pos < 1 OR v_target_pos > v_count + 1 THEN
    RAISE EXCEPTION 'Insert position % is out of bounds (1..%)', v_target_pos, v_count + 1
      USING ERRCODE = '22023';
  END IF;

  IF v_target_pos <= v_count THEN
    UPDATE public.trip_stops s
    SET stop_order = s.stop_order + 1
    WHERE s.trip_id = p_trip_id
      AND s.stop_order >= v_target_pos;
  END IF;

  INSERT INTO public.trip_stops (
    trip_id,
    stop_order,
    name,
    location,
    arrival_date,
    departure_date,
    notes,
    created_by
  )
  VALUES (
    p_trip_id,
    v_target_pos,
    btrim(p_name),
    COALESCE(btrim(p_location), ''),
    p_arrival_date,
    p_departure_date,
    COALESCE(p_notes, ''),
    auth.uid()
  )
  RETURNING id INTO v_new_stop_id;

  SET CONSTRAINTS trip_stops_trip_order_uq IMMEDIATE;

  -- Reconcile all legs after shifting/inserting so split pairs and any legacy
  -- non-consecutive legs are cleanly removed while valid consecutive legs remain.
  DELETE FROM public.trip_legs l
  WHERE l.trip_id = p_trip_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.trip_stops s_from
      JOIN public.trip_stops s_to
        ON s_to.trip_id = s_from.trip_id
       AND s_to.stop_order = s_from.stop_order + 1
      WHERE s_from.trip_id = p_trip_id
        AND s_from.id = l.from_stop_id
        AND s_to.id = l.to_stop_id
    );

  RETURN v_new_stop_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Update a stop's fields and optionally move it to a target 1..N position.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_trip_stop_with_order(
  p_trip_id uuid,
  p_stop_id uuid,
  p_name text,
  p_location text,
  p_arrival_date date,
  p_departure_date date,
  p_notes text DEFAULT '',
  p_target_order integer DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_updated_id uuid;
  v_existing_ids uuid[];
  v_other_ids uuid[];
  v_reordered_ids uuid[];
  v_total_count integer;
  v_other_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners or admins can update route stops'
      USING ERRCODE = '42501';
  END IF;

  IF p_name IS NULL OR char_length(btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Stop name is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_arrival_date IS NULL OR p_departure_date IS NULL THEN
    RAISE EXCEPTION 'Arrival and departure dates are required'
      USING ERRCODE = '22023';
  END IF;

  IF p_departure_date < p_arrival_date THEN
    RAISE EXCEPTION 'Departure date must be on or after arrival date'
      USING ERRCODE = '23514';
  END IF;

  PERFORM 1
  FROM public.trips t
  WHERE t.id = p_trip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found or not accessible', p_trip_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id
  ORDER BY s.id
  FOR UPDATE;

  UPDATE public.trip_stops s
  SET
    name = btrim(p_name),
    location = COALESCE(btrim(p_location), ''),
    arrival_date = p_arrival_date,
    departure_date = p_departure_date,
    notes = COALESCE(p_notes, '')
  WHERE s.trip_id = p_trip_id
    AND s.id = p_stop_id
  RETURNING s.id INTO v_updated_id;

  IF v_updated_id IS NULL THEN
    RAISE EXCEPTION 'Stop % not found in trip %', p_stop_id, p_trip_id
      USING ERRCODE = 'P0002';
  END IF;

  IF p_target_order IS NOT NULL THEN
    SELECT array_agg(s.id ORDER BY s.stop_order ASC, s.created_at ASC, s.id ASC)
      INTO v_existing_ids
    FROM public.trip_stops s
    WHERE s.trip_id = p_trip_id;

    v_total_count := COALESCE(array_length(v_existing_ids, 1), 0);
    IF p_target_order < 1 OR p_target_order > v_total_count THEN
      RAISE EXCEPTION 'Target stop order % is out of bounds (1..%)', p_target_order, v_total_count
        USING ERRCODE = '22023';
    END IF;

    v_other_ids := array_remove(v_existing_ids, p_stop_id);
    v_other_count := COALESCE(array_length(v_other_ids, 1), 0);

    IF v_other_count = 0 OR p_target_order = 1 THEN
      v_reordered_ids := ARRAY[p_stop_id] || COALESCE(v_other_ids, ARRAY[]::uuid[]);
    ELSIF p_target_order > v_other_count THEN
      v_reordered_ids := v_other_ids || ARRAY[p_stop_id];
    ELSE
      v_reordered_ids :=
        v_other_ids[1:(p_target_order - 1)]
        || ARRAY[p_stop_id]
        || v_other_ids[p_target_order:v_other_count];
    END IF;

    PERFORM public.reorder_trip_stops(p_trip_id, v_reordered_ids);
  END IF;

  RETURN v_updated_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Atomically create or update a consecutive transport leg under trip lock.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_trip_leg(
  p_trip_id uuid,
  p_from_stop_id uuid,
  p_to_stop_id uuid,
  p_transport_mode public.transport_mode,
  p_duration_minutes integer DEFAULT NULL,
  p_distance_km numeric DEFAULT NULL,
  p_estimated_cost_minor bigint DEFAULT 0,
  p_carrier text DEFAULT NULL,
  p_booking_ref text DEFAULT NULL,
  p_notes text DEFAULT '',
  p_leg_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_from_pos integer;
  v_to_pos integer;
  v_carrier text;
  v_booking_ref text;
  v_notes text;
  v_result_leg_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners or admins can modify transport legs'
      USING ERRCODE = '42501';
  END IF;

  IF p_from_stop_id IS NULL OR p_to_stop_id IS NULL OR p_transport_mode IS NULL THEN
    RAISE EXCEPTION 'Origin stop, destination stop, and transport mode are required'
      USING ERRCODE = '22023';
  END IF;

  IF p_from_stop_id = p_to_stop_id THEN
    RAISE EXCEPTION 'Transport leg origin and destination stops must differ'
      USING ERRCODE = '23514';
  END IF;

  IF p_duration_minutes IS NOT NULL AND p_duration_minutes < 0 THEN
    RAISE EXCEPTION 'Duration must be a non-negative number of minutes'
      USING ERRCODE = '23514';
  END IF;

  IF p_distance_km IS NOT NULL AND (p_distance_km < 0 OR p_distance_km > 999999.99) THEN
    RAISE EXCEPTION 'Distance must be between 0 and 999,999.99 km'
      USING ERRCODE = '23514';
  END IF;

  IF p_estimated_cost_minor IS NULL OR p_estimated_cost_minor < 0 THEN
    RAISE EXCEPTION 'Estimated cost must be zero or positive minor currency units'
      USING ERRCODE = '23514';
  END IF;

  -- Lock trip and stops in the same order as stop mutation RPCs so concurrent
  -- stop reorders or deletions cannot race against consecutive-stop validation.
  PERFORM 1
  FROM public.trips t
  WHERE t.id = p_trip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found or not accessible', p_trip_id
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.trip_stops s
  WHERE s.trip_id = p_trip_id
  ORDER BY s.id
  FOR UPDATE;

  WITH ordered_stops AS (
    SELECT
      s.id,
      ROW_NUMBER() OVER (ORDER BY s.stop_order ASC, s.created_at ASC, s.id ASC)::integer AS pos
    FROM public.trip_stops s
    WHERE s.trip_id = p_trip_id
  )
  SELECT
    MAX(CASE WHEN os.id = p_from_stop_id THEN os.pos END),
    MAX(CASE WHEN os.id = p_to_stop_id THEN os.pos END)
    INTO v_from_pos, v_to_pos
  FROM ordered_stops os;

  IF v_from_pos IS NULL OR v_to_pos IS NULL THEN
    RAISE EXCEPTION 'Origin and destination stops must belong to trip %', p_trip_id
      USING ERRCODE = '22023';
  END IF;

  IF v_to_pos <> v_from_pos + 1 THEN
    RAISE EXCEPTION 'Transport legs must connect two consecutive stops in the current itinerary'
      USING ERRCODE = '23514';
  END IF;

  v_carrier := NULLIF(btrim(COALESCE(p_carrier, '')), '');
  v_booking_ref := NULLIF(btrim(COALESCE(p_booking_ref, '')), '');
  v_notes := btrim(COALESCE(p_notes, ''));

  IF p_leg_id IS NOT NULL THEN
    UPDATE public.trip_legs l
    SET
      from_stop_id = p_from_stop_id,
      to_stop_id = p_to_stop_id,
      transport_mode = p_transport_mode,
      duration_minutes = p_duration_minutes,
      distance_km = p_distance_km,
      estimated_cost_minor = p_estimated_cost_minor,
      carrier = v_carrier,
      booking_ref = v_booking_ref,
      notes = v_notes
    WHERE l.trip_id = p_trip_id
      AND l.id = p_leg_id
    RETURNING l.id INTO v_result_leg_id;

    IF v_result_leg_id IS NULL THEN
      RAISE EXCEPTION 'Transport leg % not found in trip %', p_leg_id, p_trip_id
        USING ERRCODE = 'P0002';
    END IF;

    RETURN v_result_leg_id;
  END IF;

  INSERT INTO public.trip_legs (
    trip_id,
    from_stop_id,
    to_stop_id,
    transport_mode,
    duration_minutes,
    distance_km,
    estimated_cost_minor,
    carrier,
    booking_ref,
    notes,
    created_by
  )
  VALUES (
    p_trip_id,
    p_from_stop_id,
    p_to_stop_id,
    p_transport_mode,
    p_duration_minutes,
    p_distance_km,
    p_estimated_cost_minor,
    v_carrier,
    v_booking_ref,
    v_notes,
    auth.uid()
  )
  RETURNING id INTO v_result_leg_id;

  RETURN v_result_leg_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Guard triggers for stop date edits and member stop-attendance invariants.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_trip_stop_dates_against_member_attendance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_conflict_member text;
BEGIN
  IF NEW.arrival_date IS NOT DISTINCT FROM OLD.arrival_date
     AND NEW.departure_date IS NOT DISTINCT FROM OLD.departure_date THEN
    RETURN NEW;
  END IF;

  SELECT tm.display_name
    INTO v_conflict_member
  FROM public.trip_members tm
  WHERE tm.trip_id = NEW.trip_id
    AND tm.membership_status <> 'removed'
    AND (
      (
        tm.join_stop_id = NEW.id
        AND (
          (tm.leave_date IS NOT NULL AND tm.leave_date < NEW.arrival_date)
          OR (tm.join_date IS NOT NULL AND tm.join_date > NEW.departure_date)
        )
      )
      OR (
        tm.leave_stop_id = NEW.id
        AND (
          (tm.join_date IS NOT NULL AND tm.join_date > NEW.departure_date)
          OR (tm.leave_date IS NOT NULL AND tm.leave_date < NEW.arrival_date)
        )
      )
    )
  ORDER BY tm.created_at ASC, tm.id ASC
  LIMIT 1;

  IF v_conflict_member IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot update stop dates because they conflict with attendance dates for member "%"', v_conflict_member
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trip_stops_guard_member_attendance_dates
  BEFORE UPDATE OF arrival_date, departure_date ON public.trip_stops
  FOR EACH ROW EXECUTE FUNCTION public.guard_trip_stop_dates_against_member_attendance();

CREATE OR REPLACE FUNCTION public.guard_trip_member_attendance_window()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_join_stop_order integer;
  v_join_arrival date;
  v_join_departure date;
  v_join_name text;
  v_leave_stop_order integer;
  v_leave_arrival date;
  v_leave_departure date;
  v_leave_name text;
BEGIN
  -- Skip nested trigger cleanup (e.g., BEFORE DELETE ON trip_stops preserving dates)
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;

  -- Removed memberships do not participate in expenses or route ordering
  IF NEW.membership_status = 'removed' THEN
    RETURN NEW;
  END IF;

  IF NEW.join_stop_id IS NOT NULL THEN
    SELECT s.stop_order, s.arrival_date, s.departure_date, s.name
      INTO v_join_stop_order, v_join_arrival, v_join_departure, v_join_name
    FROM public.trip_stops s
    WHERE s.trip_id = NEW.trip_id
      AND s.id = NEW.join_stop_id;

    IF FOUND THEN
      IF NEW.leave_date IS NOT NULL AND NEW.leave_date < v_join_arrival THEN
        RAISE EXCEPTION 'Leave date (%) cannot precede arrival date of join stop "%" (%)',
          NEW.leave_date, v_join_name, v_join_arrival
          USING ERRCODE = '23514';
      END IF;

      IF NEW.join_date IS NOT NULL AND NEW.join_date > v_join_departure THEN
        RAISE EXCEPTION 'Join date (%) cannot be after departure date of join stop "%" (%)',
          NEW.join_date, v_join_name, v_join_departure
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF NEW.leave_stop_id IS NOT NULL THEN
    SELECT s.stop_order, s.arrival_date, s.departure_date, s.name
      INTO v_leave_stop_order, v_leave_arrival, v_leave_departure, v_leave_name
    FROM public.trip_stops s
    WHERE s.trip_id = NEW.trip_id
      AND s.id = NEW.leave_stop_id;

    IF FOUND THEN
      IF NEW.join_date IS NOT NULL AND NEW.join_date > v_leave_departure THEN
        RAISE EXCEPTION 'Join date (%) cannot be after departure date of leave stop "%" (%)',
          NEW.join_date, v_leave_name, v_leave_departure
          USING ERRCODE = '23514';
      END IF;

      IF NEW.leave_date IS NOT NULL AND NEW.leave_date < v_leave_arrival THEN
        RAISE EXCEPTION 'Leave date (%) cannot precede arrival date of leave stop "%" (%)',
          NEW.leave_date, v_leave_name, v_leave_arrival
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF v_join_stop_order IS NOT NULL
     AND v_leave_stop_order IS NOT NULL
     AND v_leave_stop_order < v_join_stop_order THEN
    RAISE EXCEPTION 'Leave stop "%" cannot precede join stop "%" in the itinerary',
      v_leave_name, v_join_name
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trip_members_guard_attendance_window
  BEFORE INSERT OR UPDATE OF membership_status, join_date, leave_date, join_stop_id, leave_stop_id ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_trip_member_attendance_window();

REVOKE ALL ON FUNCTION public.guard_trip_stop_dates_against_member_attendance() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_trip_member_attendance_window() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.reorder_trip_stops(uuid, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_trip_stop_and_reindex(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.insert_trip_stop_at_position(uuid, text, text, date, date, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_trip_stop_with_order(uuid, uuid, text, text, date, date, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.upsert_trip_leg(uuid, uuid, uuid, public.transport_mode, integer, numeric, bigint, text, text, text, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.reorder_trip_stops(uuid, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_trip_stop_and_reindex(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.insert_trip_stop_at_position(uuid, text, text, date, date, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_trip_stop_with_order(uuid, uuid, text, text, date, date, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_trip_leg(uuid, uuid, uuid, public.transport_mode, integer, numeric, bigint, text, text, text, uuid) TO authenticated;
