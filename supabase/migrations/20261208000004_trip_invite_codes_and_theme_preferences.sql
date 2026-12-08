-- =============================================================================
-- TripSplit: Shareable Invite Codes & Per-User Appearance Theme Preferences
-- Migration: 20261208000004_trip_invite_codes_and_theme_preferences.sql
--
-- Features:
--   1. Per-user theme preference storage & validated RPCs on public.profiles
--      supporting mode (light | dark | system) and palette
--      (forest | ocean | sunset | lavender | monochrome).
--   2. Secure trip invite-code system (public.trip_invite_codes and
--      public.trip_invite_code_redemptions):
--      - Cryptographically random unambiguous codes (excludes 0/O/1/I/L).
--      - Stores SHA-256 code_hash + 4-char display prefix (never reusable plaintext).
--      - Supports configurable expiry, usage limits, labels, and revocation.
--      - Safe unauthenticated preview RPC exposing only sanitized trip metadata
--        (never trip_id, owner_id, emails, budgets, or code_hash).
--      - Atomic, row-locked redemption RPC forcing 'member' role and preserving
--        attendance date bounds while blocking duplicate or removed redemptions.
-- =============================================================================

-- =============================================================================
-- 1. PER-USER APPEARANCE THEME PREFERENCES
-- =============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS theme_preference jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_theme_preference_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_theme_preference_chk
      CHECK (
        theme_preference IS NULL
        OR (
          jsonb_typeof(theme_preference) = 'object'
          AND COALESCE(
            (theme_preference ->> 'mode') IN ('light', 'dark', 'system'),
            FALSE
          )
          AND COALESCE(
            (theme_preference ->> 'palette') IN ('forest', 'ocean', 'sunset', 'lavender', 'monochrome'),
            FALSE
          )
        )
      );
  END IF;
END;
$$;

GRANT UPDATE (theme_preference) ON TABLE public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_theme_preference()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_pref jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.theme_preference
    INTO v_pref
  FROM public.profiles p
  WHERE p.id = v_user_id;

  RETURN v_pref;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_my_theme_preference(
  p_mode text,
  p_palette text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_mode text := lower(btrim(COALESCE(p_mode, '')));
  v_palette text := lower(btrim(COALESCE(p_palette, '')));
  v_payload jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF v_mode NOT IN ('light', 'dark', 'system') THEN
    RAISE EXCEPTION 'Theme mode "%" is invalid', p_mode
      USING ERRCODE = '22023';
  END IF;

  IF v_palette NOT IN ('forest', 'ocean', 'sunset', 'lavender', 'monochrome') THEN
    RAISE EXCEPTION 'Theme palette "%" is invalid', p_palette
      USING ERRCODE = '22023';
  END IF;

  v_payload := jsonb_build_object(
    'mode', v_mode,
    'palette', v_palette
  );

  UPDATE public.profiles
  SET theme_preference = v_payload
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_payload;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_theme_preference() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_my_theme_preference(text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_my_theme_preference() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_my_theme_preference(text, text) TO authenticated;

-- =============================================================================
-- 2. TRIP INVITE CODES TABLES & CONSTRAINTS
-- =============================================================================

CREATE TABLE public.trip_invite_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips (id) ON DELETE CASCADE,
  code_hash text NOT NULL UNIQUE,
  code_prefix text NOT NULL CHECK (char_length(code_prefix) = 4),
  label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 80),
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  expires_at timestamptz,
  max_uses integer CHECK (max_uses IS NULL OR (max_uses >= 1 AND max_uses <= 1000)),
  use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT trip_invite_codes_uses_chk
    CHECK (max_uses IS NULL OR use_count <= max_uses)
);

CREATE INDEX trip_invite_codes_trip_created_idx
  ON public.trip_invite_codes (trip_id, created_at DESC);

CREATE TRIGGER trip_invite_codes_set_updated_at
  BEFORE UPDATE ON public.trip_invite_codes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.trip_invite_code_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code_id uuid NOT NULL REFERENCES public.trip_invite_codes (id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.trips (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.trip_members (id) ON DELETE CASCADE,
  redeemed_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT trip_invite_code_redemptions_code_user_uq
    UNIQUE (invite_code_id, user_id)
);

CREATE INDEX trip_invite_code_redemptions_trip_user_idx
  ON public.trip_invite_code_redemptions (trip_id, user_id);

ALTER TABLE public.trip_invite_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_invite_code_redemptions ENABLE ROW LEVEL SECURITY;

-- Keep direct table privileges revoked so code_hash is never queried via PostgREST.
REVOKE ALL ON TABLE
  public.trip_invite_codes,
  public.trip_invite_code_redemptions
FROM PUBLIC, anon, authenticated;

-- Defense-in-depth RLS policies if service/owner inspects rows under RLS
CREATE POLICY trip_invite_codes_select_admin_or_owner
  ON public.trip_invite_codes
  FOR SELECT
  TO authenticated
  USING (public.is_trip_admin_or_owner(trip_id));

CREATE POLICY trip_invite_code_redemptions_select_admin_or_owner
  ON public.trip_invite_code_redemptions
  FOR SELECT
  TO authenticated
  USING (public.is_trip_admin_or_owner(trip_id));

-- =============================================================================
-- 3. INTERNAL CODE NORMALIZATION & RANDOM GENERATION HELPERS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.normalize_invite_code(p_code text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT upper(regexp_replace(COALESCE(btrim(p_code), ''), '[\s-]+', '', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.generate_unambiguous_invite_code(p_length integer DEFAULT 10)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_alphabet CONSTANT text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_alphabet_len CONSTANT integer := 31;
  v_limit CONSTANT integer := 248; -- 31 * 8 for modulo bias-free rejection sampling
  v_result text := '';
  v_bytes bytea;
  v_idx integer;
  v_byte integer;
BEGIN
  IF p_length IS NULL OR p_length < 8 OR p_length > 16 THEN
    RAISE EXCEPTION 'Invite code length must be between 8 and 16'
      USING ERRCODE = '22023';
  END IF;

  WHILE char_length(v_result) < p_length LOOP
    v_bytes := extensions.gen_random_bytes(32);
    FOR v_idx IN 0..31 LOOP
      EXIT WHEN char_length(v_result) >= p_length;
      v_byte := get_byte(v_bytes, v_idx);
      IF v_byte < v_limit THEN
        v_result := v_result || substr(v_alphabet, 1 + (v_byte % v_alphabet_len), 1);
      END IF;
    END LOOP;
  END LOOP;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.normalize_invite_code(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_unambiguous_invite_code(integer) FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- 4. NARROWLY SCOPED INVITE CODE RPCs
-- =============================================================================

-- 4.1 Create a shareable trip invite code (Owner or Admin only)
CREATE OR REPLACE FUNCTION public.create_trip_invite_code(
  p_trip_id uuid,
  p_expires_in_hours integer DEFAULT 168,
  p_max_uses integer DEFAULT NULL,
  p_label text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_attempt integer;
  v_raw_code text;
  v_code_hash text;
  v_code_prefix text;
  v_formatted_code text;
  v_expires_at timestamptz;
  v_clean_label text := left(btrim(COALESCE(p_label, '')), 80);
  v_inserted public.trip_invite_codes%ROWTYPE;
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

  IF NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners and admins may create invite codes'
      USING ERRCODE = '42501';
  END IF;

  IF p_expires_in_hours IS NOT NULL AND (p_expires_in_hours < 1 OR p_expires_in_hours > 8760) THEN
    RAISE EXCEPTION 'Expiry window must be between 1 and 8760 hours, or NULL for no expiry'
      USING ERRCODE = '22023';
  END IF;

  IF p_max_uses IS NOT NULL AND (p_max_uses < 1 OR p_max_uses > 1000) THEN
    RAISE EXCEPTION 'Usage limit must be between 1 and 1000, or NULL for unlimited'
      USING ERRCODE = '22023';
  END IF;

  v_expires_at := CASE
    WHEN p_expires_in_hours IS NULL THEN NULL
    ELSE now() + make_interval(hours => p_expires_in_hours)
  END;

  FOR v_attempt IN 1..5 LOOP
    v_raw_code := public.generate_unambiguous_invite_code(10);
    v_code_hash := encode(extensions.digest(convert_to(v_raw_code, 'UTF8'), 'sha256'), 'hex');
    v_code_prefix := substr(v_raw_code, 1, 4);
    v_formatted_code := substr(v_raw_code, 1, 5) || '-' || substr(v_raw_code, 6, 5);

    BEGIN
      INSERT INTO public.trip_invite_codes (
        trip_id,
        code_hash,
        code_prefix,
        label,
        created_by,
        expires_at,
        max_uses
      )
      VALUES (
        p_trip_id,
        v_code_hash,
        v_code_prefix,
        v_clean_label,
        v_user_id,
        v_expires_at,
        p_max_uses
      )
      RETURNING * INTO v_inserted;

      RETURN jsonb_build_object(
        'id', v_inserted.id,
        'code', v_formatted_code,
        'code_prefix', v_inserted.code_prefix,
        'label', v_inserted.label,
        'expires_at', v_inserted.expires_at,
        'max_uses', v_inserted.max_uses,
        'use_count', v_inserted.use_count,
        'created_at', v_inserted.created_at
      );
    EXCEPTION
      WHEN unique_violation THEN
        IF v_attempt = 5 THEN
          RAISE EXCEPTION 'Could not generate a unique invite code; please retry'
            USING ERRCODE = '40001';
        END IF;
    END;
  END LOOP;

  RAISE EXCEPTION 'Unexpected failure generating invite code'
    USING ERRCODE = '40001';
END;
$$;

-- 4.2 List invite code summaries for a trip (Owner or Admin only; never exposes hash or plaintext)
CREATE OR REPLACE FUNCTION public.list_trip_invite_codes(p_trip_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_result jsonb;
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

  IF NOT public.is_trip_admin_or_owner(p_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners and admins may view invite codes'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'code_prefix', c.code_prefix,
        'label', c.label,
        'expires_at', c.expires_at,
        'max_uses', c.max_uses,
        'use_count', c.use_count,
        'revoked_at', c.revoked_at,
        'last_used_at', c.last_used_at,
        'created_at', c.created_at,
        'status', CASE
          WHEN c.revoked_at IS NOT NULL THEN 'revoked'
          WHEN c.expires_at IS NOT NULL AND c.expires_at <= now() THEN 'expired'
          WHEN c.max_uses IS NOT NULL AND c.use_count >= c.max_uses THEN 'exhausted'
          ELSE 'active'
        END
      )
      ORDER BY c.created_at DESC, c.id DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.trip_invite_codes c
  WHERE c.trip_id = p_trip_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- 4.3 Revoke an invite code (Owner or Admin only)
CREATE OR REPLACE FUNCTION public.revoke_trip_invite_code(p_invite_code_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_trip_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF p_invite_code_id IS NULL THEN
    RAISE EXCEPTION 'p_invite_code_id is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT c.trip_id
    INTO v_trip_id
  FROM public.trip_invite_codes c
  WHERE c.id = p_invite_code_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite code not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_trip_admin_or_owner(v_trip_id) THEN
    RAISE EXCEPTION 'Only trip owners and admins may revoke invite codes'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.trip_invite_codes
  SET
    revoked_at = COALESCE(revoked_at, now()),
    revoked_by = COALESCE(revoked_by, v_user_id)
  WHERE id = p_invite_code_id;

  RETURN p_invite_code_id;
END;
$$;

-- 4.4 Safe public preview of an invite code (anon & authenticated; reveals ZERO sensitive fields)
CREATE OR REPLACE FUNCTION public.preview_trip_invite_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_norm text := public.normalize_invite_code(p_code);
  v_hash text;
  v_rec record;
  v_active_count integer;
  v_remaining integer;
BEGIN
  IF char_length(v_norm) < 6 OR char_length(v_norm) > 24 OR v_norm !~ '^[A-Z0-9]+$' THEN
    RETURN jsonb_build_object(
      'status', 'invalid',
      'message', 'This invite code format is invalid. Double-check the code shared with you.',
      'trip', NULL,
      'expires_at', NULL,
      'remaining_uses', NULL
    );
  END IF;

  v_hash := encode(extensions.digest(convert_to(v_norm, 'UTF8'), 'sha256'), 'hex');

  SELECT
    c.id,
    c.trip_id,
    c.expires_at,
    c.max_uses,
    c.use_count,
    c.revoked_at,
    t.title,
    t.destination,
    t.emoji,
    t.cover_image_url,
    t.start_date,
    t.end_date
    INTO v_rec
  FROM public.trip_invite_codes c
  JOIN public.trips t ON t.id = c.trip_id
  WHERE c.code_hash = v_hash;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'status', 'invalid',
      'message', 'Invite code not found. Ask your trip organizer for a current link or code.',
      'trip', NULL,
      'expires_at', NULL,
      'remaining_uses', NULL
    );
  END IF;

  IF v_rec.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'revoked',
      'message', 'This invite link has been revoked by the trip organizer.',
      'trip', NULL,
      'expires_at', v_rec.expires_at,
      'remaining_uses', 0
    );
  END IF;

  IF v_rec.expires_at IS NOT NULL AND v_rec.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'status', 'expired',
      'message', 'This invite link has expired. Ask your trip organizer to generate a fresh code.',
      'trip', NULL,
      'expires_at', v_rec.expires_at,
      'remaining_uses', 0
    );
  END IF;

  IF v_rec.max_uses IS NOT NULL AND v_rec.use_count >= v_rec.max_uses THEN
    RETURN jsonb_build_object(
      'status', 'exhausted',
      'message', 'This invite link has reached its maximum number of redemptions.',
      'trip', NULL,
      'expires_at', v_rec.expires_at,
      'remaining_uses', 0
    );
  END IF;

  SELECT count(*)::integer
    INTO v_active_count
  FROM public.trip_members tm
  WHERE tm.trip_id = v_rec.trip_id
    AND tm.membership_status = 'active';

  v_remaining := CASE
    WHEN v_rec.max_uses IS NULL THEN NULL
    ELSE GREATEST(0, v_rec.max_uses - v_rec.use_count)
  END;

  RETURN jsonb_build_object(
    'status', 'valid',
    'message', 'Invite code is valid.',
    'trip', jsonb_build_object(
      'title', v_rec.title,
      'destination', v_rec.destination,
      'emoji', COALESCE(NULLIF(btrim(v_rec.emoji), ''), '✈️'),
      'cover_image_url', v_rec.cover_image_url,
      'start_date', v_rec.start_date,
      'end_date', v_rec.end_date,
      'active_member_count', COALESCE(v_active_count, 1)
    ),
    'expires_at', v_rec.expires_at,
    'remaining_uses', v_remaining
  );
END;
$$;

-- 4.5 Atomically redeem an invite code as the authenticated user (strictly joins as 'member')
CREATE OR REPLACE FUNCTION public.redeem_trip_invite_code(
  p_code text,
  p_join_date date DEFAULT NULL,
  p_leave_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_norm text := public.normalize_invite_code(p_code);
  v_hash text;
  v_code public.trip_invite_codes%ROWTYPE;
  v_trip public.trips%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_user_email text;
  v_email_confirmed_at timestamptz;
  v_existing_member public.trip_members%ROWTYPE;
  v_email_invite_id uuid;
  v_member_id uuid;
  v_join_date date;
  v_leave_date date;
  v_display_name text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to join a trip'
      USING ERRCODE = '42501';
  END IF;

  IF char_length(v_norm) < 6 OR char_length(v_norm) > 24 OR v_norm !~ '^[A-Z0-9]+$' THEN
    RAISE EXCEPTION 'Invalid invite code format'
      USING ERRCODE = '22023';
  END IF;

  v_hash := encode(extensions.digest(convert_to(v_norm, 'UTF8'), 'sha256'), 'hex');

  -- Lock the invite code row to guarantee atomic use_count enforcement under concurrency
  SELECT *
    INTO v_code
  FROM public.trip_invite_codes c
  WHERE c.code_hash = v_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite code not found or no longer valid'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_code.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invite code has been revoked by a trip organizer'
      USING ERRCODE = '22023';
  END IF;

  IF v_code.expires_at IS NOT NULL AND v_code.expires_at <= now() THEN
    RAISE EXCEPTION 'This invite code has expired'
      USING ERRCODE = '22023';
  END IF;

  IF v_code.max_uses IS NOT NULL AND v_code.use_count >= v_code.max_uses THEN
    RAISE EXCEPTION 'This invite code has reached its usage limit'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_trip
  FROM public.trips t
  WHERE t.id = v_code.trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated trip no longer exists'
      USING ERRCODE = 'P0002';
  END IF;

  v_join_date := COALESCE(p_join_date, v_trip.start_date);
  v_leave_date := COALESCE(p_leave_date, v_trip.end_date);

  IF v_leave_date < v_join_date THEN
    RAISE EXCEPTION 'Leave date cannot precede join date'
      USING ERRCODE = '23514';
  END IF;

  IF v_join_date < v_trip.start_date OR v_leave_date > v_trip.end_date THEN
    RAISE EXCEPTION 'Attendance window must fall within trip dates (% to %)', v_trip.start_date, v_trip.end_date
      USING ERRCODE = '23514';
  END IF;

  -- Check existing user membership on this trip before consuming a code use
  SELECT *
    INTO v_existing_member
  FROM public.trip_members tm
  WHERE tm.trip_id = v_code.trip_id
    AND tm.user_id = v_user_id
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing_member.membership_status = 'active' THEN
      RAISE EXCEPTION 'You are already an active member of this trip'
        USING ERRCODE = '23505';
    ELSIF v_existing_member.membership_status = 'removed' THEN
      RAISE EXCEPTION 'Your membership on this trip was removed. Ask the trip owner or admin to reinstate you.'
        USING ERRCODE = '42501';
    END IF;

    -- Activate direct invited row; invite codes strictly assign 'member' role
    UPDATE public.trip_members
    SET
      role = 'member',
      membership_status = 'active',
      joined_at = COALESCE(joined_at, now()),
      invited_email = NULL,
      join_date = CASE WHEN p_join_date IS NOT NULL THEN v_join_date ELSE COALESCE(join_date, v_trip.start_date) END,
      leave_date = CASE WHEN p_leave_date IS NOT NULL THEN v_leave_date ELSE COALESCE(leave_date, v_trip.end_date) END
    WHERE id = v_existing_member.id
    RETURNING id INTO v_member_id;
  ELSE
    SELECT u.email, u.email_confirmed_at
      INTO v_user_email, v_email_confirmed_at
    FROM auth.users u
    WHERE u.id = v_user_id;

    -- If user already has an unclaimed email invite for this trip and verified email, claim it as 'member'
    IF v_user_email IS NOT NULL AND v_email_confirmed_at IS NOT NULL THEN
      SELECT tm.id
        INTO v_email_invite_id
      FROM public.trip_members tm
      WHERE tm.trip_id = v_code.trip_id
        AND tm.membership_status = 'invited'
        AND tm.user_id IS NULL
        AND tm.invited_email IS NOT NULL
        AND lower(btrim(tm.invited_email)) = lower(btrim(v_user_email))
      LIMIT 1
      FOR UPDATE;
    END IF;

    IF v_email_invite_id IS NOT NULL THEN
      UPDATE public.trip_members
      SET
        user_id = v_user_id,
        role = 'member',
        membership_status = 'active',
        joined_at = COALESCE(joined_at, now()),
        invited_email = NULL,
        join_date = CASE WHEN p_join_date IS NOT NULL THEN v_join_date ELSE COALESCE(join_date, v_trip.start_date) END,
        leave_date = CASE WHEN p_leave_date IS NOT NULL THEN v_leave_date ELSE COALESCE(leave_date, v_trip.end_date) END
      WHERE id = v_email_invite_id
      RETURNING id INTO v_member_id;
    ELSE
      SELECT *
        INTO v_profile
      FROM public.profiles p
      WHERE p.id = v_user_id;

      v_display_name := COALESCE(
        NULLIF(btrim(v_profile.full_name), ''),
        NULLIF(split_part(COALESCE(v_profile.email, v_user_email, ''), '@', 1), ''),
        'Trip Traveler'
      );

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
        v_code.trip_id,
        v_user_id,
        NULL,
        v_display_name,
        v_profile.avatar_url,
        'member',
        'active',
        v_join_date,
        v_leave_date,
        now()
      )
      RETURNING id INTO v_member_id;
    END IF;
  END IF;

  INSERT INTO public.trip_invite_code_redemptions (
    invite_code_id,
    trip_id,
    user_id,
    member_id
  )
  VALUES (
    v_code.id,
    v_code.trip_id,
    v_user_id,
    v_member_id
  );

  UPDATE public.trip_invite_codes
  SET
    use_count = use_count + 1,
    last_used_at = now()
  WHERE id = v_code.id;

  RETURN jsonb_build_object(
    'trip_id', v_code.trip_id,
    'member_id', v_member_id,
    'role', 'member'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_trip_invite_code(uuid, integer, integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_trip_invite_codes(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_trip_invite_code(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.preview_trip_invite_code(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_trip_invite_code(text, date, date) FROM PUBLIC, anon;

-- Ensure anon can resolve public.preview_trip_invite_code even if PUBLIC schema usage is revoked;
-- all direct public table privileges remain revoked from anon.
GRANT USAGE ON SCHEMA public TO anon;

GRANT EXECUTE ON FUNCTION public.create_trip_invite_code(uuid, integer, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_trip_invite_codes(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_trip_invite_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preview_trip_invite_code(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_trip_invite_code(text, date, date) TO authenticated;
