-- =============================================================================
-- TripSplit: Initial Multi-User PostgreSQL / Supabase Database Schema
-- Migration: 20261207000001_initial_tripsplit_schema.sql
--
-- Requirements & Conventions:
--   - PostgreSQL 15+ (uses column-scoped ON DELETE SET NULL (col) syntax)
--   - All monetary amounts stored as integer minor currency units (BIGINT)
--     e.g., USD $12.50 -> 1250, JPY ¥1500 -> 1500. Never floating-point.
--   - Historical expense participation is immutable across mid-trip joins and
--     early departures via explicit expense_participants snapshot rows.
--   - Sum of expense_participants.share_minor is enforced to equal
--     expenses.amount_minor via DEFERRABLE INITIALLY DEFERRED constraint triggers.
--   - Row Level Security (RLS) enforced on all tables for authenticated users.
-- =============================================================================

-- Ensure pgcrypto is available for gen_random_uuid() on older PG setups
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- =============================================================================
-- 1. ENUM TYPES
-- =============================================================================

CREATE TYPE public.trip_status AS ENUM (
  'planning',
  'ongoing',
  'completed'
);

CREATE TYPE public.trip_member_role AS ENUM (
  'owner',
  'admin',
  'member'
);

CREATE TYPE public.membership_status AS ENUM (
  'invited',
  'active',
  'removed'
);

CREATE TYPE public.transport_mode AS ENUM (
  'flight',
  'train',
  'car',
  'bus',
  'ferry',
  'walking'
);

CREATE TYPE public.expense_category AS ENUM (
  'lodging',
  'transport',
  'food',
  'activities',
  'shopping',
  'other'
);

CREATE TYPE public.split_type AS ENUM (
  'equal',
  'exact'
);

CREATE TYPE public.settlement_status AS ENUM (
  'pending',
  'settled',
  'cancelled'
);

-- =============================================================================
-- 2. TABLES (Ordered as a clean DAG with zero circular foreign keys)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 2.1 profiles
-- 1:1 extension of auth.users holding public user profile metadata.
-- -----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) > 0),
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX profiles_email_lower_uidx
  ON public.profiles (lower(email))
  WHERE email IS NOT NULL;

COMMENT ON TABLE public.profiles IS
  'User profiles linked 1:1 with Supabase auth.users.';

-- -----------------------------------------------------------------------------
-- 2.2 trips
-- Core collaborative trip container. Derived total_spent is computed from
-- expenses rather than persisted.
-- -----------------------------------------------------------------------------
CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) > 0),
  destination text NOT NULL CHECK (char_length(btrim(destination)) > 0),
  description text NOT NULL DEFAULT '',
  cover_image_url text,
  emoji text NOT NULL DEFAULT '✈️',
  start_date date NOT NULL,
  end_date date NOT NULL,
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  status public.trip_status NOT NULL DEFAULT 'planning',
  total_budget_minor bigint NOT NULL DEFAULT 0 CHECK (total_budget_minor >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT trips_dates_chk CHECK (end_date >= start_date),
  CONSTRAINT trips_id_currency_uq UNIQUE (id, currency)
);

COMMENT ON TABLE public.trips IS
  'Collaborative trip containers. Composite unique (id, currency) guarantees single-currency consistency across child expenses and settlements.';
COMMENT ON COLUMN public.trips.total_budget_minor IS
  'Planned trip budget in integer minor currency units (e.g., cents).';

-- -----------------------------------------------------------------------------
-- 2.3 trip_stops
-- Ordered multi-stop waypoints along a trip itinerary.
-- -----------------------------------------------------------------------------
CREATE TABLE public.trip_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips (id) ON DELETE CASCADE,
  stop_order integer NOT NULL CHECK (stop_order > 0),
  name text NOT NULL CHECK (char_length(btrim(name)) > 0),
  location text NOT NULL DEFAULT '',
  arrival_date date NOT NULL,
  departure_date date NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT trip_stops_dates_chk CHECK (departure_date >= arrival_date),
  CONSTRAINT trip_stops_trip_id_id_uq UNIQUE (trip_id, id),
  CONSTRAINT trip_stops_trip_order_uq UNIQUE (trip_id, stop_order) DEFERRABLE INITIALLY DEFERRED
);

COMMENT ON TABLE public.trip_stops IS
  'Ordered itinerary waypoints belonging to a trip. stop_order uniqueness is deferrable to permit multi-row reordering within one transaction.';

-- -----------------------------------------------------------------------------
-- 2.4 trip_legs
-- Transport segments connecting consecutive trip_stops within the same trip.
-- -----------------------------------------------------------------------------
CREATE TABLE public.trip_legs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips (id) ON DELETE CASCADE,
  from_stop_id uuid NOT NULL,
  to_stop_id uuid NOT NULL,
  transport_mode public.transport_mode NOT NULL,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  distance_km numeric(8, 2) CHECK (distance_km IS NULL OR distance_km >= 0),
  estimated_cost_minor bigint NOT NULL DEFAULT 0 CHECK (estimated_cost_minor >= 0),
  carrier text,
  booking_ref text,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT trip_legs_from_stop_fk
    FOREIGN KEY (trip_id, from_stop_id)
    REFERENCES public.trip_stops (trip_id, id)
    ON DELETE CASCADE,
  CONSTRAINT trip_legs_to_stop_fk
    FOREIGN KEY (trip_id, to_stop_id)
    REFERENCES public.trip_stops (trip_id, id)
    ON DELETE CASCADE,
  CONSTRAINT trip_legs_distinct_stops_chk CHECK (from_stop_id <> to_stop_id),
  CONSTRAINT trip_legs_unique_from_stop_uq UNIQUE (trip_id, from_stop_id),
  CONSTRAINT trip_legs_unique_to_stop_uq UNIQUE (trip_id, to_stop_id)
);

COMMENT ON TABLE public.trip_legs IS
  'Transport legs connecting two stops inside the same trip. Composite FKs prevent cross-trip stop linking.';

-- -----------------------------------------------------------------------------
-- 2.5 trip_members
-- Membership records bridging trips and profiles, supporting pending email
-- invitations and mid-trip join / early-departure participation windows.
-- Derived balances (paidTotal, shareTotal, netBalance) are NOT stored here.
-- -----------------------------------------------------------------------------
CREATE TABLE public.trip_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips (id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  invited_email text,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) > 0),
  avatar_url text,
  role public.trip_member_role NOT NULL DEFAULT 'member',
  membership_status public.membership_status NOT NULL DEFAULT 'active',
  join_date date,
  leave_date date,
  join_stop_id uuid,
  leave_stop_id uuid,
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT trip_members_trip_id_id_uq UNIQUE (trip_id, id),
  CONSTRAINT trip_members_identity_chk
    CHECK (membership_status <> 'invited' OR user_id IS NOT NULL OR invited_email IS NOT NULL),
  CONSTRAINT trip_members_invited_email_nonblank_chk
    CHECK (invited_email IS NULL OR char_length(btrim(invited_email)) > 0),
  CONSTRAINT trip_members_owner_active_chk
    CHECK (role <> 'owner' OR (user_id IS NOT NULL AND membership_status = 'active')),
  CONSTRAINT trip_members_dates_chk
    CHECK (join_date IS NULL OR leave_date IS NULL OR leave_date >= join_date),
  CONSTRAINT trip_members_join_stop_fk
    FOREIGN KEY (trip_id, join_stop_id)
    REFERENCES public.trip_stops (trip_id, id)
    ON DELETE SET NULL (join_stop_id),
  CONSTRAINT trip_members_leave_stop_fk
    FOREIGN KEY (trip_id, leave_stop_id)
    REFERENCES public.trip_stops (trip_id, id)
    ON DELETE SET NULL (leave_stop_id)
);

CREATE UNIQUE INDEX trip_members_trip_user_uidx
  ON public.trip_members (trip_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX trip_members_trip_email_uidx
  ON public.trip_members (trip_id, lower(btrim(invited_email)))
  WHERE invited_email IS NOT NULL;

CREATE UNIQUE INDEX trip_members_one_owner_per_trip_uidx
  ON public.trip_members (trip_id)
  WHERE role = 'owner';

COMMENT ON TABLE public.trip_members IS
  'Per-trip memberships with attendance windows (join_date/leave_date/join_stop_id/leave_stop_id). Attendance windows inform UI defaults for new expenses without mutating historical splits.';

-- -----------------------------------------------------------------------------
-- 2.6 expenses
-- Shared expenses paid by a trip member. Uses composite FK (trip_id, currency)
-- to enforce currency match with parent trip, and ON DELETE NO ACTION on
-- paid_by_member_id so full-trip deletion cascades cleanly while direct deletion
-- of a member with recorded expenses is blocked.
-- -----------------------------------------------------------------------------
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL,
  stop_id uuid,
  title text NOT NULL CHECK (char_length(btrim(title)) > 0),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  category public.expense_category NOT NULL DEFAULT 'other',
  paid_by_member_id uuid NOT NULL,
  expense_date date NOT NULL,
  split_type public.split_type NOT NULL DEFAULT 'equal',
  notes text NOT NULL DEFAULT '',
  receipt_url text,
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT expenses_trip_id_id_uq UNIQUE (trip_id, id),
  CONSTRAINT expenses_trip_currency_fk
    FOREIGN KEY (trip_id, currency)
    REFERENCES public.trips (id, currency)
    ON DELETE CASCADE,
  CONSTRAINT expenses_stop_fk
    FOREIGN KEY (trip_id, stop_id)
    REFERENCES public.trip_stops (trip_id, id)
    ON DELETE SET NULL (stop_id),
  CONSTRAINT expenses_paid_by_member_fk
    FOREIGN KEY (trip_id, paid_by_member_id)
    REFERENCES public.trip_members (trip_id, id)
    ON DELETE NO ACTION
);

COMMENT ON TABLE public.expenses IS
  'Shared trip expenses stored in integer minor currency units. Participant splits live in expense_participants.';

-- -----------------------------------------------------------------------------
-- 2.7 expense_participants
-- Immutable historical allocation of each expense across participating members.
-- Denormalizes trip_id for composite FK guarantees, RLS simplicity, and
-- single-trip Supabase Realtime channel filtering (trip_id=eq.<uuid>).
-- -----------------------------------------------------------------------------
CREATE TABLE public.expense_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips (id) ON DELETE CASCADE,
  expense_id uuid NOT NULL,
  member_id uuid NOT NULL,
  share_minor bigint NOT NULL CHECK (share_minor >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT expense_participants_expense_fk
    FOREIGN KEY (trip_id, expense_id)
    REFERENCES public.expenses (trip_id, id)
    ON DELETE CASCADE,
  CONSTRAINT expense_participants_member_fk
    FOREIGN KEY (trip_id, member_id)
    REFERENCES public.trip_members (trip_id, id)
    ON DELETE NO ACTION,
  CONSTRAINT expense_participants_expense_member_uq UNIQUE (expense_id, member_id)
);

COMMENT ON TABLE public.expense_participants IS
  'Per-member expense shares in minor currency units. Sum of share_minor per expense must equal expenses.amount_minor.';

-- -----------------------------------------------------------------------------
-- 2.8 settlements
-- Recorded peer-to-peer debt repayments reducing net trip balances.
-- 'settled' records are unconditionally immutable and undeletable across all roles;
-- 'pending' records are retired via cancellation (status = 'cancelled') rather than
-- deletion; 'cancelled' rows are also immutable. Authenticated clients cannot delete
-- any settlement row (directly or via parent trip ON DELETE CASCADE), so trips with
-- any settlement history should be archived (status = 'completed') rather than deleted.
-- Erroneous settled entries are corrected via a reversing entry referencing
-- reverses_settlement_id. Suggested settlement transfers are computed dynamically.
-- -----------------------------------------------------------------------------
CREATE TABLE public.settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL,
  from_member_id uuid NOT NULL,
  to_member_id uuid NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  status public.settlement_status NOT NULL DEFAULT 'settled',
  payment_method text NOT NULL DEFAULT '',
  payment_reference text NOT NULL DEFAULT '',
  settled_at timestamptz,
  recorded_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reverses_settlement_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT settlements_trip_id_id_uq UNIQUE (trip_id, id),
  CONSTRAINT settlements_trip_currency_fk
    FOREIGN KEY (trip_id, currency)
    REFERENCES public.trips (id, currency)
    ON DELETE CASCADE,
  CONSTRAINT settlements_from_member_fk
    FOREIGN KEY (trip_id, from_member_id)
    REFERENCES public.trip_members (trip_id, id)
    ON DELETE NO ACTION,
  CONSTRAINT settlements_to_member_fk
    FOREIGN KEY (trip_id, to_member_id)
    REFERENCES public.trip_members (trip_id, id)
    ON DELETE NO ACTION,
  CONSTRAINT settlements_reverses_fk
    FOREIGN KEY (trip_id, reverses_settlement_id)
    REFERENCES public.settlements (trip_id, id)
    ON DELETE NO ACTION,
  CONSTRAINT settlements_distinct_members_chk CHECK (from_member_id <> to_member_id),
  CONSTRAINT settlements_no_self_reverse_chk
    CHECK (reverses_settlement_id IS NULL OR reverses_settlement_id <> id),
  CONSTRAINT settlements_settled_at_chk
    CHECK (
      (status = 'settled' AND settled_at IS NOT NULL)
      OR (status <> 'settled' AND settled_at IS NULL)
    )
);

COMMENT ON TABLE public.settlements IS
  'Financial ledger of peer-to-peer repayments and audited reversal entries. Settled and cancelled rows are immutable; authenticated deletes (direct or via trip cascade) are blocked so trips with settlements should be archived.';

-- =============================================================================
-- 3. INDEXES
-- =============================================================================

-- trips
CREATE INDEX trips_owner_id_idx ON public.trips (owner_id);
CREATE INDEX trips_status_idx ON public.trips (status);

-- trip_stops
CREATE INDEX trip_stops_trip_order_idx ON public.trip_stops (trip_id, stop_order);

-- trip_legs
CREATE INDEX trip_legs_trip_id_idx ON public.trip_legs (trip_id);

-- trip_members
CREATE INDEX trip_members_user_status_idx
  ON public.trip_members (user_id, membership_status, trip_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX trip_members_trip_user_active_idx
  ON public.trip_members (trip_id, user_id, role)
  WHERE membership_status = 'active' AND user_id IS NOT NULL;

CREATE INDEX trip_members_invited_email_idx
  ON public.trip_members (lower(btrim(invited_email)))
  WHERE membership_status = 'invited' AND invited_email IS NOT NULL;

-- expenses
CREATE INDEX expenses_trip_date_idx
  ON public.expenses (trip_id, expense_date DESC, created_at DESC);

CREATE INDEX expenses_trip_category_idx
  ON public.expenses (trip_id, category);

CREATE INDEX expenses_paid_by_idx
  ON public.expenses (trip_id, paid_by_member_id);

CREATE INDEX expenses_stop_id_idx
  ON public.expenses (trip_id, stop_id)
  WHERE stop_id IS NOT NULL;

-- expense_participants
CREATE INDEX expense_participants_trip_member_idx
  ON public.expense_participants (trip_id, member_id);

CREATE INDEX expense_participants_trip_expense_idx
  ON public.expense_participants (trip_id, expense_id);

-- settlements
CREATE INDEX settlements_trip_status_idx
  ON public.settlements (trip_id, status, settled_at DESC);

CREATE INDEX settlements_from_member_idx
  ON public.settlements (trip_id, from_member_id);

CREATE INDEX settlements_to_member_idx
  ON public.settlements (trip_id, to_member_id);

CREATE UNIQUE INDEX settlements_reverses_settlement_uidx
  ON public.settlements (reverses_settlement_id)
  WHERE reverses_settlement_id IS NOT NULL AND status <> 'cancelled';

-- =============================================================================
-- 4. RLS & MEMBERSHIP HELPER FUNCTIONS
-- =============================================================================
-- SECURITY DEFINER helpers run as the schema owner to bypass RLS on
-- trip_members/auth.users during policy evaluation, avoiding infinite recursion.
-- All helpers pin search_path = public, pg_temp and revoke PUBLIC execute.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_active_trip_member(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trip_members tm
    WHERE tm.trip_id = p_trip_id
      AND tm.user_id = auth.uid()
      AND tm.membership_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_authenticated_email(p_email text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = auth.uid()
      AND u.email_confirmed_at IS NOT NULL
      AND u.email IS NOT NULL
      AND char_length(btrim(u.email)) > 0
      AND p_email IS NOT NULL
      AND char_length(btrim(p_email)) > 0
      AND lower(btrim(u.email)) = lower(btrim(p_email))
  );
$$;

CREATE OR REPLACE FUNCTION public.is_invited_to_trip(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trip_members tm
    LEFT JOIN auth.users u ON u.id = auth.uid()
    WHERE tm.trip_id = p_trip_id
      AND tm.membership_status = 'invited'
      AND (
        tm.user_id = auth.uid()
        OR (
          tm.user_id IS NULL
          AND tm.invited_email IS NOT NULL
          AND char_length(btrim(tm.invited_email)) > 0
          AND u.email_confirmed_at IS NOT NULL
          AND u.email IS NOT NULL
          AND char_length(btrim(u.email)) > 0
          AND lower(btrim(tm.invited_email)) = lower(btrim(u.email))
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_trip_admin_or_owner(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trip_members tm
    WHERE tm.trip_id = p_trip_id
      AND tm.user_id = auth.uid()
      AND tm.membership_status = 'active'
      AND tm.role IN ('owner', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_trip_owner(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trip_members tm
    WHERE tm.trip_id = p_trip_id
      AND tm.user_id = auth.uid()
      AND tm.membership_status = 'active'
      AND tm.role = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_trip_member_id(p_trip_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT tm.id
  FROM public.trip_members tm
  WHERE tm.trip_id = p_trip_id
    AND tm.user_id = auth.uid()
    AND tm.membership_status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_expense(p_trip_id uuid, p_expense_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.expenses e
    JOIN public.trip_members actor
      ON actor.trip_id = e.trip_id
     AND actor.user_id = auth.uid()
     AND actor.membership_status = 'active'
    WHERE e.id = p_expense_id
      AND e.trip_id = p_trip_id
      AND (
        actor.role IN ('owner', 'admin')
        OR e.created_by = auth.uid()
        OR e.paid_by_member_id = actor.id
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_trip_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_authenticated_email(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_invited_to_trip(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_trip_admin_or_owner(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_trip_owner(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_trip_member_id(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_manage_expense(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_active_trip_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_authenticated_email(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_invited_to_trip(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_trip_admin_or_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_trip_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_trip_member_id(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_expense(uuid, uuid) TO authenticated;

-- =============================================================================
-- 5. TRIGGER FUNCTIONS & DATA INTEGRITY GUARDS
-- =============================================================================

-- 5.1 Generic updated_at timestamp trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trips_set_updated_at
  BEFORE UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trip_stops_set_updated_at
  BEFORE UPDATE ON public.trip_stops
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trip_legs_set_updated_at
  BEFORE UPDATE ON public.trip_legs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trip_members_set_updated_at
  BEFORE UPDATE ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER expenses_set_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER expense_participants_set_updated_at
  BEFORE UPDATE ON public.expense_participants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER settlements_set_updated_at
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5.2 Auto-provision public.profiles on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_full_name text;
  v_avatar_url text;
BEGIN
  v_full_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'TripSplit Traveler'
  );
  v_avatar_url := NULLIF(btrim(NEW.raw_user_meta_data ->> 'avatar_url'), '');

  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (NEW.id, NEW.email, v_full_name, v_avatar_url)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
        avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Keep public.profiles.email synced when auth.users.email changes
CREATE OR REPLACE FUNCTION public.handle_auth_user_email_updated()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_email_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.handle_auth_user_email_updated();

-- 5.3 Auto-insert trip owner as active 'owner' in trip_members on trip creation.
-- Leaves invited_email NULL so private profile email is not copied into trip_members.
CREATE OR REPLACE FUNCTION public.handle_new_trip_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = NEW.owner_id;

  INSERT INTO public.trip_members (
    trip_id,
    user_id,
    invited_email,
    display_name,
    avatar_url,
    role,
    membership_status,
    join_date,
    leave_date,
    joined_at
  )
  VALUES (
    NEW.id,
    NEW.owner_id,
    NULL,
    COALESCE(NULLIF(btrim(v_profile.full_name), ''), 'Trip Owner'),
    v_profile.avatar_url,
    'owner',
    'active',
    NEW.start_date,
    NEW.end_date,
    now()
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_trip_created_add_owner
  AFTER INSERT ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_trip_owner();

-- 5.4 Immutability, privilege-escalation, and financial integrity guard triggers
CREATE OR REPLACE FUNCTION public.guard_profile_mutations()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Changing profiles.id is not permitted'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Changing profiles.email directly is not permitted; email is managed by Supabase Auth'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_guard_mutations
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_mutations();

CREATE OR REPLACE FUNCTION public.guard_trip_mutations()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Changing trip owner_id directly is not permitted'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trips_guard_mutations
  BEFORE UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.guard_trip_mutations();

CREATE OR REPLACE FUNCTION public.guard_trip_member_mutations()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.trip_id IS DISTINCT FROM OLD.trip_id THEN
    RAISE EXCEPTION 'Changing trip_members.trip_id is not permitted'
      USING ERRCODE = '42501';
  END IF;

  IF current_user IN ('authenticated', 'anon') THEN
    IF OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Rebinding an already assigned trip_members.user_id is not permitted'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.role = 'owner' AND (NEW.role IS DISTINCT FROM 'owner' OR NEW.membership_status IS DISTINCT FROM 'active') THEN
      RAISE EXCEPTION 'The trip owner role cannot be demoted or deactivated'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.role <> 'owner' AND NEW.role = 'owner' THEN
      RAISE EXCEPTION 'Promoting a member to owner is not permitted'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_trip_owner(OLD.trip_id) THEN
      RAISE EXCEPTION 'Only the trip owner may change member roles'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trip_members_guard_mutations
  BEFORE UPDATE ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_trip_member_mutations();

CREATE OR REPLACE FUNCTION public.guard_expense_mutations()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.trip_id IS DISTINCT FROM OLD.trip_id THEN
    RAISE EXCEPTION 'Changing expenses.trip_id is not permitted'
      USING ERRCODE = '42501';
  END IF;
  IF current_user IN ('authenticated', 'anon') AND NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Changing expenses.created_by is not permitted'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER expenses_guard_mutations
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.guard_expense_mutations();

CREATE OR REPLACE FUNCTION public.guard_settlement_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_orig public.settlements%ROWTYPE;
BEGIN
  IF NEW.status = 'cancelled' THEN
    RAISE EXCEPTION 'Settlements cannot be created in cancelled status'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status = 'pending' THEN
    NEW.settled_at := NULL;
  ELSIF NEW.status = 'settled' THEN
    IF current_user IN ('authenticated', 'anon') THEN
      NEW.settled_at := now();
    ELSE
      NEW.settled_at := COALESCE(NEW.settled_at, now());
    END IF;
  END IF;

  IF NEW.reverses_settlement_id IS NOT NULL THEN
    SELECT * INTO v_orig
    FROM public.settlements s
    WHERE s.id = NEW.reverses_settlement_id
      AND s.trip_id = NEW.trip_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced settlement % not found in trip %', NEW.reverses_settlement_id, NEW.trip_id
        USING ERRCODE = '23514';
    END IF;

    IF v_orig.status <> 'settled' THEN
      RAISE EXCEPTION 'Only settled settlements can be reversed (current status: %)', v_orig.status
        USING ERRCODE = '23514';
    END IF;

    IF v_orig.reverses_settlement_id IS NOT NULL THEN
      RAISE EXCEPTION 'A reversal settlement cannot itself be reversed'
        USING ERRCODE = '23514';
    END IF;

    IF NEW.from_member_id <> v_orig.to_member_id
       OR NEW.to_member_id <> v_orig.from_member_id
       OR NEW.amount_minor <> v_orig.amount_minor
       OR NEW.currency <> v_orig.currency THEN
      RAISE EXCEPTION 'Reversal settlement must swap payer/recipient and match original amount and currency'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER settlements_guard_insert
  BEFORE INSERT ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.guard_settlement_insert();

CREATE OR REPLACE FUNCTION public.guard_settlement_mutations()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status IN ('settled', 'cancelled') THEN
    RAISE EXCEPTION 'Settlements with status % are immutable and cannot be modified', OLD.status
      USING ERRCODE = '42501';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.trip_id IS DISTINCT FROM OLD.trip_id
     OR NEW.from_member_id IS DISTINCT FROM OLD.from_member_id
     OR NEW.to_member_id IS DISTINCT FROM OLD.to_member_id
     OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
     OR NEW.currency IS DISTINCT FROM OLD.currency
     OR NEW.recorded_by IS DISTINCT FROM OLD.recorded_by
     OR NEW.reverses_settlement_id IS DISTINCT FROM OLD.reverses_settlement_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Settlement financial and audit fields are immutable after creation'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.status = 'pending' THEN
    IF NEW.status = 'pending' THEN
      RAISE EXCEPTION 'Pending settlements may only transition to settled or cancelled'
        USING ERRCODE = '23514';
    ELSIF NEW.status = 'settled' THEN
      NEW.settled_at := now();
    ELSIF NEW.status = 'cancelled' THEN
      IF NEW.payment_method IS DISTINCT FROM OLD.payment_method
         OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference THEN
        RAISE EXCEPTION 'Cannot modify payment metadata when cancelling a pending settlement'
          USING ERRCODE = '42501';
      END IF;
      NEW.settled_at := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER settlements_guard_mutations
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.guard_settlement_mutations();

CREATE OR REPLACE FUNCTION public.guard_settlement_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status = 'settled' THEN
    RAISE EXCEPTION 'Settled financial records are immutable and cannot be deleted (directly or via trip cascade deletion); record a reversing settlement to correct errors and archive completed trips instead of deleting them'
      USING ERRCODE = '42501';
  END IF;

  IF current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Authenticated clients cannot delete settlement records with status "%" (directly or via trip cascade deletion); cancel pending settlements by updating status to "cancelled" and archive trips instead of hard-deleting them', OLD.status
      USING ERRCODE = '42501';
  END IF;

  RETURN OLD;
END;
$$;

CREATE TRIGGER settlements_guard_delete
  BEFORE DELETE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.guard_settlement_delete();

-- 5.5 Deferred constraint trigger enforcing exact expense split sums
CREATE OR REPLACE FUNCTION public.verify_expense_participants_sum_for_expense(p_expense_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_expense_amount bigint;
  v_split_type public.split_type;
  v_participant_count bigint;
  v_share_sum bigint;
  v_min_share bigint;
  v_max_share bigint;
BEGIN
  IF p_expense_id IS NULL THEN
    RETURN;
  END IF;

  SELECT e.amount_minor, e.split_type
    INTO v_expense_amount, v_split_type
  FROM public.expenses e
  WHERE e.id = p_expense_id;

  -- Parent expense was deleted (e.g., direct delete or trip cascade); nothing to validate.
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT
    COUNT(*),
    COALESCE(SUM(ep.share_minor), 0),
    MIN(ep.share_minor),
    MAX(ep.share_minor)
    INTO v_participant_count, v_share_sum, v_min_share, v_max_share
  FROM public.expense_participants ep
  WHERE ep.expense_id = p_expense_id;

  IF v_participant_count = 0 THEN
    RAISE EXCEPTION 'Expense % must have at least one participant split', p_expense_id
      USING ERRCODE = '23514';
  END IF;

  IF v_share_sum <> v_expense_amount THEN
    RAISE EXCEPTION 'Expense % participant shares sum to % minor units, expected %',
      p_expense_id, v_share_sum, v_expense_amount
      USING ERRCODE = '23514';
  END IF;

  IF v_split_type = 'equal' AND (v_max_share - v_min_share) > 1 THEN
    RAISE EXCEPTION 'Equal-split expense % shares differ by more than 1 minor unit (min %, max %)',
      p_expense_id, v_min_share, v_max_share
      USING ERRCODE = '23514';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_expense_participants_sum()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_TABLE_NAME = 'expenses' THEN
    PERFORM public.verify_expense_participants_sum_for_expense(NEW.id);
  ELSIF TG_TABLE_NAME = 'expense_participants' THEN
    IF TG_OP = 'DELETE' THEN
      PERFORM public.verify_expense_participants_sum_for_expense(OLD.expense_id);
    ELSIF TG_OP = 'UPDATE' AND OLD.expense_id IS DISTINCT FROM NEW.expense_id THEN
      PERFORM public.verify_expense_participants_sum_for_expense(OLD.expense_id);
      PERFORM public.verify_expense_participants_sum_for_expense(NEW.expense_id);
    ELSE
      PERFORM public.verify_expense_participants_sum_for_expense(NEW.expense_id);
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER expenses_verify_participants_sum
  AFTER INSERT OR UPDATE OF amount_minor, split_type ON public.expenses
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.verify_expense_participants_sum();

CREATE CONSTRAINT TRIGGER expense_participants_verify_sum
  AFTER INSERT OR UPDATE OR DELETE ON public.expense_participants
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.verify_expense_participants_sum();

-- 5.6 Server-side expense payer & attendance eligibility validation
CREATE OR REPLACE FUNCTION public.validate_active_expense_payer(
  p_trip_id uuid,
  p_payer_member_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status public.membership_status;
BEGIN
  SELECT tm.membership_status
    INTO v_status
  FROM public.trip_members tm
  WHERE tm.id = p_payer_member_id
    AND tm.trip_id = p_trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense payer % does not belong to trip %', p_payer_member_id, p_trip_id
      USING ERRCODE = '23514';
  END IF;

  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Expense payer % must be an active trip member (current status: %)', p_payer_member_id, v_status
      USING ERRCODE = '23514';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_expense_member_eligibility(
  p_trip_id uuid,
  p_member_id uuid,
  p_expense_date date,
  p_stop_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_member record;
  v_expense_stop record;
  v_join_stop record;
  v_leave_stop record;
  v_overlaps_earlier boolean;
  v_overlaps_later boolean;
BEGIN
  SELECT
    tm.membership_status,
    tm.join_date,
    tm.leave_date,
    tm.join_stop_id,
    tm.leave_stop_id
    INTO v_member
  FROM public.trip_members tm
  WHERE tm.id = p_member_id
    AND tm.trip_id = p_trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense participant % does not belong to trip %', p_member_id, p_trip_id
      USING ERRCODE = '23514';
  END IF;

  IF v_member.membership_status <> 'active' THEN
    RAISE EXCEPTION 'Expense participant % must be an active trip member (current status: %)', p_member_id, v_member.membership_status
      USING ERRCODE = '23514';
  END IF;

  -- Explicit date attendance boundaries (always enforced when present)
  IF v_member.join_date IS NOT NULL AND p_expense_date < v_member.join_date THEN
    RAISE EXCEPTION 'Member % cannot participate in expense on % before join_date %', p_member_id, p_expense_date, v_member.join_date
      USING ERRCODE = '23514';
  END IF;

  IF v_member.leave_date IS NOT NULL AND p_expense_date > v_member.leave_date THEN
    RAISE EXCEPTION 'Member % cannot participate in expense on % after leave_date %', p_member_id, p_expense_date, v_member.leave_date
      USING ERRCODE = '23514';
  END IF;

  -- Resolve member stop-based attendance boundaries within the same trip
  IF v_member.join_stop_id IS NOT NULL THEN
    SELECT s.stop_order, s.arrival_date, s.departure_date
      INTO v_join_stop
    FROM public.trip_stops s
    WHERE s.id = v_member.join_stop_id
      AND s.trip_id = p_trip_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Member % join_stop_id % does not belong to trip %', p_member_id, v_member.join_stop_id, p_trip_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_member.leave_stop_id IS NOT NULL THEN
    SELECT s.stop_order, s.arrival_date, s.departure_date
      INTO v_leave_stop
    FROM public.trip_stops s
    WHERE s.id = v_member.leave_stop_id
      AND s.trip_id = p_trip_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Member % leave_stop_id % does not belong to trip %', p_member_id, v_member.leave_stop_id, p_trip_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_member.join_stop_id IS NOT NULL
     AND v_member.leave_stop_id IS NOT NULL
     AND v_leave_stop.stop_order < v_join_stop.stop_order THEN
    RAISE EXCEPTION 'Member % has invalid stop attendance window (leave stop order % precedes join stop order %)',
      p_member_id, v_leave_stop.stop_order, v_join_stop.stop_order
      USING ERRCODE = '23514';
  END IF;

  IF p_stop_id IS NOT NULL THEN
    -- Stop-scoped expense: resolve stop within the same trip and check stop order window
    SELECT s.stop_order, s.arrival_date, s.departure_date
      INTO v_expense_stop
    FROM public.trip_stops s
    WHERE s.id = p_stop_id
      AND s.trip_id = p_trip_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Expense stop % does not belong to trip %', p_stop_id, p_trip_id
        USING ERRCODE = '23514';
    END IF;

    IF v_member.join_stop_id IS NOT NULL AND v_expense_stop.stop_order < v_join_stop.stop_order THEN
      RAISE EXCEPTION 'Member % cannot participate in expense at stop order % before join stop order %',
        p_member_id, v_expense_stop.stop_order, v_join_stop.stop_order
        USING ERRCODE = '23514';
    END IF;

    IF v_member.leave_stop_id IS NOT NULL AND v_expense_stop.stop_order > v_leave_stop.stop_order THEN
      RAISE EXCEPTION 'Member % cannot participate in expense at stop order % after leave stop order %',
        p_member_id, v_expense_stop.stop_order, v_leave_stop.stop_order
        USING ERRCODE = '23514';
    END IF;
  ELSIF v_member.join_stop_id IS NOT NULL OR v_member.leave_stop_id IS NOT NULL THEN
    -- Unscoped expense (stop_id IS NULL) while member has stop boundaries:
    -- enforce join/leave stop date bounds and reject ambiguous stop transition dates
    IF v_member.join_stop_id IS NOT NULL THEN
      IF p_expense_date < v_join_stop.arrival_date THEN
        RAISE EXCEPTION 'Member % cannot participate in expense on % before join stop arrival date %',
          p_member_id, p_expense_date, v_join_stop.arrival_date
          USING ERRCODE = '23514';
      END IF;

      SELECT EXISTS (
        SELECT 1
        FROM public.trip_stops s
        WHERE s.trip_id = p_trip_id
          AND s.stop_order < v_join_stop.stop_order
          AND s.departure_date >= p_expense_date
      ) INTO v_overlaps_earlier;

      IF v_overlaps_earlier THEN
        RAISE EXCEPTION 'Expense stop_id is required on % because date overlaps an earlier stop before member % join stop (order %)',
          p_expense_date, p_member_id, v_join_stop.stop_order
          USING ERRCODE = '23514';
      END IF;
    END IF;

    IF v_member.leave_stop_id IS NOT NULL THEN
      IF p_expense_date > v_leave_stop.departure_date THEN
        RAISE EXCEPTION 'Member % cannot participate in expense on % after leave stop departure date %',
          p_member_id, p_expense_date, v_leave_stop.departure_date
          USING ERRCODE = '23514';
      END IF;

      SELECT EXISTS (
        SELECT 1
        FROM public.trip_stops s
        WHERE s.trip_id = p_trip_id
          AND s.stop_order > v_leave_stop.stop_order
          AND s.arrival_date <= p_expense_date
      ) INTO v_overlaps_later;

      IF v_overlaps_later THEN
        RAISE EXCEPTION 'Expense stop_id is required on % because date overlaps a later stop after member % leave stop (order %)',
          p_expense_date, p_member_id, v_leave_stop.stop_order
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_expense_payer_and_stop()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT'
     OR NEW.paid_by_member_id IS DISTINCT FROM OLD.paid_by_member_id
     OR NEW.trip_id IS DISTINCT FROM OLD.trip_id THEN
    PERFORM public.validate_active_expense_payer(NEW.trip_id, NEW.paid_by_member_id);
  END IF;

  IF NEW.stop_id IS NOT NULL
     AND (TG_OP = 'INSERT'
          OR NEW.stop_id IS DISTINCT FROM OLD.stop_id
          OR NEW.trip_id IS DISTINCT FROM OLD.trip_id) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.trip_stops s
      WHERE s.id = NEW.stop_id
        AND s.trip_id = NEW.trip_id
    ) THEN
      RAISE EXCEPTION 'Expense stop % does not belong to trip %', NEW.stop_id, NEW.trip_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER expenses_validate_payer_and_stop
  BEFORE INSERT OR UPDATE OF trip_id, paid_by_member_id, stop_id ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.guard_expense_payer_and_stop();

CREATE OR REPLACE FUNCTION public.validate_expense_participants_on_expense_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_expense record;
  v_participant record;
BEGIN
  -- Allow FK ON DELETE SET NULL (stop_id) cascade when deleting a stop without
  -- rewriting or breaking historical expense snapshots; direct/RPC updates run at depth 1.
  IF NEW.stop_id IS NULL AND OLD.stop_id IS NOT NULL AND pg_trigger_depth() > 1 THEN
    RETURN NULL;
  END IF;

  SELECT e.trip_id, e.expense_date, e.stop_id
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
    PERFORM public.validate_expense_member_eligibility(
      v_expense.trip_id,
      v_participant.member_id,
      v_expense.expense_date,
      v_expense.stop_id
    );
  END LOOP;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER expenses_validate_participants_attendance
  AFTER UPDATE OF expense_date, stop_id ON public.expenses
  DEFERRABLE INITIALLY IMMEDIATE
  FOR EACH ROW
  WHEN (OLD.expense_date IS DISTINCT FROM NEW.expense_date OR OLD.stop_id IS DISTINCT FROM NEW.stop_id)
  EXECUTE FUNCTION public.validate_expense_participants_on_expense_change();

CREATE OR REPLACE FUNCTION public.guard_expense_participant_attendance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_expense record;
BEGIN
  SELECT e.expense_date, e.stop_id
    INTO v_expense
  FROM public.expenses e
  WHERE e.id = NEW.expense_id
    AND e.trip_id = NEW.trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense % not found in trip %', NEW.expense_id, NEW.trip_id
      USING ERRCODE = '23514';
  END IF;

  PERFORM public.validate_expense_member_eligibility(
    NEW.trip_id,
    NEW.member_id,
    v_expense.expense_date,
    v_expense.stop_id
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER expense_participants_validate_attendance
  BEFORE INSERT OR UPDATE ON public.expense_participants
  FOR EACH ROW EXECUTE FUNCTION public.guard_expense_participant_attendance();

-- Preserve effective date attendance boundaries before ON DELETE SET NULL clears
-- join_stop_id / leave_stop_id when a trip_stop is deleted.
CREATE OR REPLACE FUNCTION public.preserve_member_attendance_on_stop_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.trip_members tm
  SET
    join_date = CASE
      WHEN tm.join_stop_id = OLD.id
        THEN GREATEST(COALESCE(tm.join_date, OLD.arrival_date), OLD.arrival_date)
      ELSE tm.join_date
    END,
    leave_date = CASE
      WHEN tm.leave_stop_id = OLD.id
        THEN LEAST(COALESCE(tm.leave_date, OLD.departure_date), OLD.departure_date)
      ELSE tm.leave_date
    END
  WHERE tm.trip_id = OLD.trip_id
    AND (tm.join_stop_id = OLD.id OR tm.leave_stop_id = OLD.id);

  RETURN OLD;
END;
$$;

CREATE TRIGGER trip_stops_preserve_member_attendance_on_delete
  BEFORE DELETE ON public.trip_stops
  FOR EACH ROW EXECUTE FUNCTION public.preserve_member_attendance_on_stop_delete();

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_auth_user_email_updated() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_trip_owner() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_mutations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_trip_mutations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_trip_member_mutations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_expense_mutations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_settlement_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_settlement_mutations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_settlement_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_expense_participants_sum_for_expense(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_expense_participants_sum() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_active_expense_payer(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_expense_member_eligibility(uuid, uuid, date, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_expense_payer_and_stop() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_expense_participants_on_expense_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_expense_participant_attendance() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.preserve_member_attendance_on_stop_delete() FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- 6. TABLE / COLUMN PRIVILEGES & ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;

-- Deterministic schema & table privileges (independent of Supabase default grants).
-- Preserves migration owner and service_role privileges untouched.
GRANT USAGE ON SCHEMA public TO authenticated;

REVOKE ALL ON TABLE
  public.profiles,
  public.trips,
  public.trip_stops,
  public.trip_legs,
  public.trip_members,
  public.expenses,
  public.expense_participants,
  public.settlements
FROM PUBLIC, anon, authenticated;

-- profiles: SELECT own row; column-scoped UPDATE on full_name & avatar_url only.
-- Signup provisioning and email updates are handled exclusively by auth.users triggers.
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (full_name, avatar_url) ON TABLE public.profiles TO authenticated;

-- Collaborative tables whose RLS policies cover SELECT, INSERT, UPDATE, and DELETE.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.trips,
  public.trip_members,
  public.trip_stops,
  public.trip_legs,
  public.expenses,
  public.expense_participants
TO authenticated;

-- settlements: SELECT, INSERT, and column-scoped UPDATE for pending -> settled/cancelled;
-- no DELETE privilege (matches zero DELETE RLS policies and guard_settlement_delete).
GRANT SELECT, INSERT ON TABLE public.settlements TO authenticated;
GRANT UPDATE (status, payment_method, payment_reference) ON TABLE public.settlements TO authenticated;

-- 6.1 profiles
-- Self-only visibility avoids exposing private profile email addresses to co-travelers;
-- shared member displays use trip_members.display_name and trip_members.avatar_url.
CREATE POLICY profiles_select_self
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY profiles_update_self
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 6.2 trips
-- owner_id = auth.uid() allows INSERT ... RETURNING * to succeed in the same
-- statement before AFTER INSERT trigger inserts the owner into trip_members.
CREATE POLICY trips_select_member_or_invited
  ON public.trips
  FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.is_active_trip_member(id)
    OR public.is_invited_to_trip(id)
  );

CREATE POLICY trips_insert_owner
  ON public.trips
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY trips_update_admin_or_owner
  ON public.trips
  FOR UPDATE
  TO authenticated
  USING (public.is_trip_admin_or_owner(id))
  WITH CHECK (public.is_trip_admin_or_owner(id));

-- Note: hard-deleting a trip via authenticated is blocked by guard_settlement_delete()
-- if ANY settlement record ('pending', 'cancelled', or 'settled') exists for that trip.
-- Archive trips with settlement history by setting status = 'completed'.
CREATE POLICY trips_delete_owner_only
  ON public.trips
  FOR DELETE
  TO authenticated
  USING (public.is_trip_owner(id));

-- 6.3 trip_members
CREATE POLICY trip_members_select_authorized
  ON public.trip_members
  FOR SELECT
  TO authenticated
  USING (
    public.is_active_trip_member(trip_id)
    OR user_id = auth.uid()
    OR (
      membership_status = 'invited'
      AND user_id IS NULL
      AND invited_email IS NOT NULL
      AND public.is_authenticated_email(invited_email)
    )
  );

CREATE POLICY trip_members_insert_by_owner
  ON public.trip_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_trip_owner(trip_id)
    AND role IN ('admin', 'member')
  );

CREATE POLICY trip_members_insert_by_admin
  ON public.trip_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_trip_admin_or_owner(trip_id)
    AND NOT public.is_trip_owner(trip_id)
    AND role = 'member'
  );

CREATE POLICY trip_members_update_by_owner
  ON public.trip_members
  FOR UPDATE
  TO authenticated
  USING (public.is_trip_owner(trip_id))
  WITH CHECK (
    public.is_trip_owner(trip_id)
    AND (
      (user_id = auth.uid() AND role = 'owner' AND membership_status = 'active')
      OR role IN ('admin', 'member')
    )
  );

CREATE POLICY trip_members_update_by_admin
  ON public.trip_members
  FOR UPDATE
  TO authenticated
  USING (
    public.is_trip_admin_or_owner(trip_id)
    AND NOT public.is_trip_owner(trip_id)
    AND (role = 'member' OR user_id = auth.uid())
  )
  WITH CHECK (
    public.is_trip_admin_or_owner(trip_id)
    AND (
      role = 'member'
      OR (user_id = auth.uid() AND role = 'admin')
    )
  );

CREATE POLICY trip_members_delete_by_owner
  ON public.trip_members
  FOR DELETE
  TO authenticated
  USING (
    public.is_trip_owner(trip_id)
    AND role <> 'owner'
  );

CREATE POLICY trip_members_delete_by_admin
  ON public.trip_members
  FOR DELETE
  TO authenticated
  USING (
    public.is_trip_admin_or_owner(trip_id)
    AND NOT public.is_trip_owner(trip_id)
    AND role = 'member'
  );

-- 6.4 trip_stops
CREATE POLICY trip_stops_select_active_member
  ON public.trip_stops
  FOR SELECT
  TO authenticated
  USING (public.is_active_trip_member(trip_id));

CREATE POLICY trip_stops_insert_admin_or_owner
  ON public.trip_stops
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_trip_admin_or_owner(trip_id));

CREATE POLICY trip_stops_update_admin_or_owner
  ON public.trip_stops
  FOR UPDATE
  TO authenticated
  USING (public.is_trip_admin_or_owner(trip_id))
  WITH CHECK (public.is_trip_admin_or_owner(trip_id));

CREATE POLICY trip_stops_delete_admin_or_owner
  ON public.trip_stops
  FOR DELETE
  TO authenticated
  USING (public.is_trip_admin_or_owner(trip_id));

-- 6.5 trip_legs
CREATE POLICY trip_legs_select_active_member
  ON public.trip_legs
  FOR SELECT
  TO authenticated
  USING (public.is_active_trip_member(trip_id));

CREATE POLICY trip_legs_insert_admin_or_owner
  ON public.trip_legs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_trip_admin_or_owner(trip_id));

CREATE POLICY trip_legs_update_admin_or_owner
  ON public.trip_legs
  FOR UPDATE
  TO authenticated
  USING (public.is_trip_admin_or_owner(trip_id))
  WITH CHECK (public.is_trip_admin_or_owner(trip_id));

CREATE POLICY trip_legs_delete_admin_or_owner
  ON public.trip_legs
  FOR DELETE
  TO authenticated
  USING (public.is_trip_admin_or_owner(trip_id));

-- 6.6 expenses
CREATE POLICY expenses_select_active_member
  ON public.expenses
  FOR SELECT
  TO authenticated
  USING (public.is_active_trip_member(trip_id));

CREATE POLICY expenses_insert_active_member
  ON public.expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_trip_member(trip_id)
    AND created_by = auth.uid()
  );

CREATE POLICY expenses_update_authorized
  ON public.expenses
  FOR UPDATE
  TO authenticated
  USING (
    public.is_active_trip_member(trip_id)
    AND (
      public.is_trip_admin_or_owner(trip_id)
      OR created_by = auth.uid()
      OR paid_by_member_id = public.current_trip_member_id(trip_id)
    )
  )
  WITH CHECK (
    public.is_active_trip_member(trip_id)
    AND (
      public.is_trip_admin_or_owner(trip_id)
      OR created_by = auth.uid()
      OR paid_by_member_id = public.current_trip_member_id(trip_id)
    )
  );

CREATE POLICY expenses_delete_authorized
  ON public.expenses
  FOR DELETE
  TO authenticated
  USING (
    public.is_active_trip_member(trip_id)
    AND (
      public.is_trip_admin_or_owner(trip_id)
      OR created_by = auth.uid()
      OR paid_by_member_id = public.current_trip_member_id(trip_id)
    )
  );

-- 6.7 expense_participants
CREATE POLICY expense_participants_select_active_member
  ON public.expense_participants
  FOR SELECT
  TO authenticated
  USING (public.is_active_trip_member(trip_id));

CREATE POLICY expense_participants_insert_authorized
  ON public.expense_participants
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_manage_expense(trip_id, expense_id));

CREATE POLICY expense_participants_update_authorized
  ON public.expense_participants
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_expense(trip_id, expense_id))
  WITH CHECK (public.can_manage_expense(trip_id, expense_id));

CREATE POLICY expense_participants_delete_authorized
  ON public.expense_participants
  FOR DELETE
  TO authenticated
  USING (public.can_manage_expense(trip_id, expense_id));

-- 6.8 settlements
CREATE POLICY settlements_select_active_member
  ON public.settlements
  FOR SELECT
  TO authenticated
  USING (public.is_active_trip_member(trip_id));

CREATE POLICY settlements_insert_authorized
  ON public.settlements
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_trip_member(trip_id)
    AND recorded_by = auth.uid()
    AND status IN ('pending', 'settled')
    AND (
      public.is_trip_admin_or_owner(trip_id)
      OR from_member_id = public.current_trip_member_id(trip_id)
      OR to_member_id = public.current_trip_member_id(trip_id)
    )
  );

CREATE POLICY settlements_update_pending_authorized
  ON public.settlements
  FOR UPDATE
  TO authenticated
  USING (
    status = 'pending'
    AND public.is_active_trip_member(trip_id)
    AND (
      public.is_trip_admin_or_owner(trip_id)
      OR recorded_by = auth.uid()
      OR from_member_id = public.current_trip_member_id(trip_id)
      OR to_member_id = public.current_trip_member_id(trip_id)
    )
  )
  WITH CHECK (
    status IN ('settled', 'cancelled')
    AND public.is_active_trip_member(trip_id)
    AND (
      public.is_trip_admin_or_owner(trip_id)
      OR recorded_by = auth.uid()
      OR from_member_id = public.current_trip_member_id(trip_id)
      OR to_member_id = public.current_trip_member_id(trip_id)
    )
  );

-- No DELETE policy on public.settlements and DELETE is revoked from authenticated.
-- In addition, guard_settlement_delete() unconditionally blocks deleting 'settled'
-- records across all roles and blocks authenticated/anon deletion of 'pending' or
-- 'cancelled' records (including via parent trip cascade deletion). Cancel 'pending'
-- settlements via status = 'cancelled' and archive trips with status = 'completed'.

-- =============================================================================
-- 7. ATOMIC RPC FUNCTIONS (PostgREST Single-Transaction Entry Points)
-- =============================================================================

-- 7.1 Create an expense and its exact/equal participants atomically.
-- Required for PostgREST clients so expenses + expense_participants commit
-- together when the DEFERRABLE INITIALLY DEFERRED sum trigger executes.
CREATE OR REPLACE FUNCTION public.create_expense_with_participants(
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
  p_receipt_url text DEFAULT NULL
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

-- 7.2 Update an expense and replace its participant splits atomically.
CREATE OR REPLACE FUNCTION public.update_expense_with_participants(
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
  p_receipt_url text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_trip_id uuid;
  v_participant_count bigint;
  v_share_sum bigint;
  v_min_share bigint;
  v_max_share bigint;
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

  -- Defer attendance re-check while replacing participant rows inside this RPC transaction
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
    notes = COALESCE(p_notes, ''),
    receipt_url = p_receipt_url
  WHERE id = p_expense_id
  RETURNING trip_id INTO v_trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense % not found or not permitted to update', p_expense_id
      USING ERRCODE = '42501';
  END IF;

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

  -- Re-validate immediately before returning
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

-- 7.3 Securely claim a pending trip invitation via direct user_id binding or a
-- verified auth.users.email address (email_confirmed_at IS NOT NULL).
CREATE OR REPLACE FUNCTION public.accept_trip_invite(p_trip_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_user_email text;
  v_email_confirmed_at timestamptz;
  v_member_id uuid;
  v_existing_member_id uuid;
  v_existing_status public.membership_status;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT u.email, u.email_confirmed_at
    INTO v_user_email, v_email_confirmed_at
  FROM auth.users u
  WHERE u.id = v_user_id;

  -- Check if user already has a membership row bound directly to user_id
  SELECT tm.id, tm.membership_status
    INTO v_existing_member_id, v_existing_status
  FROM public.trip_members tm
  WHERE tm.trip_id = p_trip_id
    AND tm.user_id = v_user_id
  LIMIT 1
  FOR UPDATE;

  IF v_existing_member_id IS NOT NULL THEN
    IF v_existing_status = 'active' THEN
      RETURN v_existing_member_id;
    ELSIF v_existing_status = 'removed' THEN
      RAISE EXCEPTION 'Membership for trip % has been removed and cannot be reactivated via invite', p_trip_id
        USING ERRCODE = '42501';
    END IF;

    UPDATE public.trip_members
    SET
      membership_status = 'active',
      joined_at = COALESCE(joined_at, now()),
      invited_email = NULL
    WHERE id = v_existing_member_id
      AND membership_status = 'invited'
    RETURNING id INTO v_member_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Pending direct invitation % could not be activated', v_existing_member_id
        USING ERRCODE = '42501';
    END IF;

    RETURN v_member_id;
  END IF;

  IF v_user_email IS NULL OR char_length(btrim(v_user_email)) = 0 THEN
    RAISE EXCEPTION 'Authenticated user email is not available to match invitation'
      USING ERRCODE = '42501';
  END IF;

  IF v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Verified email address is required to accept an email-based trip invitation'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.trip_members
  SET
    user_id = v_user_id,
    membership_status = 'active',
    joined_at = COALESCE(joined_at, now()),
    invited_email = NULL
  WHERE trip_id = p_trip_id
    AND membership_status = 'invited'
    AND user_id IS NULL
    AND invited_email IS NOT NULL
    AND char_length(btrim(invited_email)) > 0
    AND lower(btrim(invited_email)) = lower(btrim(v_user_email))
  RETURNING id INTO v_member_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No matching pending invitation found for trip %', p_trip_id
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_member_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_expense_with_participants(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_expense_with_participants(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_trip_invite(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_expense_with_participants(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_expense_with_participants(uuid, text, bigint, public.expense_category, uuid, date, public.split_type, jsonb, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_trip_invite(uuid) TO authenticated;

-- =============================================================================
-- 8. SUPABASE REALTIME CONFIGURATION
-- =============================================================================
-- REPLICA IDENTITY FULL ensures DELETE and UPDATE payloads carry trip_id for
-- client channel filters such as `trip_id=eq.<uuid>`.
-- =============================================================================

ALTER TABLE public.trips REPLICA IDENTITY FULL;
ALTER TABLE public.trip_members REPLICA IDENTITY FULL;
ALTER TABLE public.trip_stops REPLICA IDENTITY FULL;
ALTER TABLE public.trip_legs REPLICA IDENTITY FULL;
ALTER TABLE public.expenses REPLICA IDENTITY FULL;
ALTER TABLE public.expense_participants REPLICA IDENTITY FULL;
ALTER TABLE public.settlements REPLICA IDENTITY FULL;

DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'trips',
    'trip_members',
    'trip_stops',
    'trip_legs',
    'expenses',
    'expense_participants',
    'settlements'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY v_tables LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = v_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
      END IF;
    END LOOP;
  END IF;
END;
$$;
