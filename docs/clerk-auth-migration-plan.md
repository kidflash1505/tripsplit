# Phase 1 — Authentication Redesign: Identity Audit & Clerk Migration Strategy

> - **Status:** Audited & Designed (Dashboard Setup Required Before Production Cutover)
> - **Live Auth Preserved:** Current production Supabase Email/Password authentication remains intact so zero existing sessions, RLS policies, or user data are broken prior to dashboard provisioning.
> - **Google OAuth Removal:** Verified `0` occurrences of Google OAuth (`signInWithOAuth`, Google providers, or Google buttons) across `src/`, `supabase/`, and `index.html`.

---

## 1. Why a Naive UI Replacement Would Break Production

In the current schema, Supabase's `auth.uid()` casts the JWT `sub` claim to PostgreSQL `uuid`.
Clerk user IDs use string format `user_2abc123XYZ...` (not RFC-4122 UUIDs), so querying any policy or RPC containing `auth.uid()` with a Clerk JWT raises:

```
ERROR: 22P02: invalid input syntax for type uuid: "user_..."
```

Additionally, 6+ tables reference `public.profiles(id uuid)` with strict foreign keys and `ON DELETE RESTRICT` / immutable ledger triggers. Dropping or changing those columns destructively would jeopardize existing user accounts, trip ownership, expense history, and settled ledgers.

---

## 2. Complete Database Identity Dependency Map (Audited Across Migrations 001–004)

### 2.1 Tables & Triggers Linked to `auth.users` / `public.profiles`
| Object | Reference | Notes |
| --- | --- | --- |
| `public.profiles.id` | `uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` | 1:1 root identity table |
| `on_auth_user_created` | `AFTER INSERT ON auth.users` -> `public.handle_new_user()` | Auto-provisions `profiles` row |
| `on_auth_user_email_updated` | `AFTER UPDATE OF email ON auth.users` -> `public.handle_auth_user_email_updated()` | Syncs `profiles.email` |
| `public.trips.owner_id` | `uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT` | Blocks orphan trips; immutable via trigger |
| `public.trip_stops.created_by` | `uuid REFERENCES public.profiles(id) ON DELETE SET NULL` | Audit attribution |
| `public.trip_legs.created_by` | `uuid REFERENCES public.profiles(id) ON DELETE SET NULL` | Audit attribution |
| `public.trip_members.user_id` | `uuid REFERENCES public.profiles(id) ON DELETE SET NULL` | Unique `(trip_id, user_id)` |
| `public.expenses.created_by` | `uuid REFERENCES public.profiles(id) ON DELETE SET NULL` | Immutable for non-service roles |
| `public.settlements.recorded_by` | `uuid REFERENCES public.profiles(id) ON DELETE SET NULL` | Immutable financial ledger |
| `public.trip_invite_codes.created_by` / `revoked_by` | `uuid REFERENCES public.profiles(id) ON DELETE SET NULL` | Invite code audit trail |
| `public.trip_invite_code_redemptions.user_id` | `uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` | Per-code per-user deduplication |

### 2.2 Security-Definer RLS Helper Functions (`20261207000001_initial_tripsplit_schema.sql`)
1. `public.is_active_trip_member(uuid)` — checks `tm.user_id = auth.uid()`
2. `public.is_authenticated_email(text)` — joins `auth.users u WHERE u.id = auth.uid()`
3. `public.is_invited_to_trip(uuid)` — matches `tm.user_id = auth.uid()` or `auth.users.email`
4. `public.is_trip_admin_or_owner(uuid)` — checks `tm.user_id = auth.uid()`
5. `public.is_trip_owner(uuid)` — checks `tm.user_id = auth.uid()`
6. `public.current_trip_member_id(uuid)` — returns active `tm.id` for `auth.uid()`
7. `public.can_manage_expense(uuid, uuid)` — checks `actor.user_id = auth.uid()` and `e.created_by = auth.uid()`

### 2.3 RLS Policies Using `auth.uid()`
- `profiles`: `profiles_select_self`, `profiles_update_self`
- `trips`: `trips_select_member_or_invited`, `trips_insert_owner`
- `trip_members`: `trip_members_select_authorized`, `trip_members_update_by_owner`, `trip_members_update_by_admin`
- `expenses`: `expenses_insert_active_member`, `expenses_update_authorized`, `expenses_delete_authorized`
- `settlements`: `settlements_insert_authorized`, `settlements_update_pending_authorized`
- Indirect via helpers: `trip_stops_*`, `trip_legs_*`, `expense_participants_*`, `trip_invite_codes_*`, `trip_invite_code_redemptions_*`

### 2.4 RPCs Using `auth.uid()` / `auth.users`
- Migration `001`: `create_expense_with_participants`, `update_expense_with_participants`, `accept_trip_invite`
- Migration `002`: `create_trip_stop_atomic`, `update_trip_stop_atomic`, `reorder_trip_stops_atomic`, `upsert_trip_leg_atomic`
- Migration `003`: `get_trip_expenses_with_participants`, `update_expense_with_participants_checked`
- Migration `004`: `get_my_theme_preference`, `set_my_theme_preference`, `create_trip_invite_code`, `list_trip_invite_codes`, `revoke_trip_invite_code`, `redeem_trip_invite_code`

---

## 3. Zero-Destruction Dual-Identity Bridge Strategy

To adopt **Clerk Username + Password Authentication** with native **Supabase Third-Party Auth** while preserving 100% of existing trips, routes, expenses, and immutable settlement ledgers:

1. **Preserve `public.profiles.id` as `uuid PRIMARY KEY` (with `DEFAULT gen_random_uuid()`):**
   - Keep all existing foreign keys (`trips.owner_id`, `trip_members.user_id`, `expenses.created_by`, `settlements.recorded_by`, etc.) untouched as `uuid`.
   - Zero existing rows are rewritten, dropped, or orphaned.
2. **Add additive Clerk & username columns to `public.profiles` (in a forward-only cutover migration):**
   - `clerk_user_id text UNIQUE`
   - `username text` with normalized index `CREATE UNIQUE INDEX profiles_username_lower_uidx ON public.profiles (lower(btrim(username))) WHERE username IS NOT NULL;`
   - `recovery_email text` (optional, nullable; never mandatory at sign-up)
   - Drop `CONSTRAINT profiles_id_fkey` (`REFERENCES auth.users(id)`) so Clerk users without `auth.users` rows can hold `profiles` rows.
3. **Add `public.current_profile_id()` Helper (`STABLE`, pinned `search_path`):**
   ```sql
   CREATE OR REPLACE FUNCTION public.current_profile_id()
   RETURNS uuid
   LANGUAGE plpgsql
   STABLE
   SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_sub text := NULLIF(auth.jwt() ->> 'sub', '');
     v_profile_id uuid;
   BEGIN
     IF v_sub IS NULL THEN
       RETURN NULL;
     END IF;
     -- Legacy Supabase Auth UUID tokens:
     IF v_sub ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
       RETURN v_sub::uuid;
     END IF;
     -- Clerk Third-Party Auth tokens ("user_..."):
     SELECT p.id INTO v_profile_id
     FROM public.profiles p
     WHERE p.clerk_user_id = v_sub;
     RETURN v_profile_id;
   END;
   $$;
   ```
   - Update all 7 RLS helper functions, RLS policies, and RPCs to call `public.current_profile_id()` instead of `auth.uid()`.
4. **Provisioning & Account Linking (`ensure_clerk_profile` RPC):**
   - On first Clerk sign-in, the frontend calls `ensure_clerk_profile(p_username text, p_full_name text, p_recovery_email text DEFAULT NULL, p_avatar_url text DEFAULT NULL)`.
   - Reads `v_sub := auth.jwt() ->> 'sub'` and verified email claim (`auth.jwt() ->> 'email'` + `'email_verified'`).
   - If a legacy `profiles` row has matching verified `email` and `clerk_user_id IS NULL`, atomically binds `clerk_user_id = v_sub` so existing users keep 100% of their trips, roles, and expense history.
   - Otherwise inserts a new `profiles` row with `id = gen_random_uuid()`, `clerk_user_id = v_sub`, normalized `username`, editable `full_name`, and optional `recovery_email`.

---

## 4. Exact Dashboard Configuration & Code Activation Steps

### Step A — Clerk Dashboard Setup
1. Open your **Clerk Dashboard** -> **Configure** -> **User & Authentication**.
2. Under **Email, Phone, Username**:
   - Enable **Username** as a **Required** sign-in identifier.
   - Enable **Password** authentication.
   - Set **Email address** to **Optional** (used strictly for optional password recovery).
   - Enable **First and Last Name** (optional / display name synced to `profiles.full_name`).
3. Under **SSO Connections / Social Connections**:
   - Disable **Google** (and any other social OAuth providers).
4. Under **Integrations -> Supabase**:
   - Activate the native **Clerk + Supabase** integration and copy your **Clerk Domain** (`https://<your-clerk-frontend-api>`). Ensure Clerk session tokens include the `"role": "authenticated"` claim required by Supabase Third-Party Auth.

### Step B — Supabase Dashboard Setup
1. Open **Supabase Dashboard** -> **Authentication** -> **Third-Party Auth** (Sign In / Providers -> Add Third-Party Auth).
2. Select **Clerk** and enter your Clerk Domain (`https://<your-clerk-frontend-api>`).
3. Apply the forward-only Dual-Identity Bridge migration (section 3 above) via `supabase db push` or SQL Editor.

### Step C — Environment Variables
Add to `.env.local` and Vercel Project Environment Variables (in addition to `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`):
```bash
VITE_CLERK_PUBLISHABLE_KEY="pk_live_..." # or pk_test_... for staging
```

### Step D — Frontend Wiring (After Dashboard Config & Package Install)
1. Install Clerk React SDK: `npm install @clerk/clerk-react`
2. Wrap `<App />` in `<ClerkProvider publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}>`.
3. Update `src/lib/supabase.ts` so `createClient` attaches Clerk's token:
   ```ts
   createClient(supabaseUrl, supabasePublishableKey, {
     accessToken: async () => (await getClerkToken()) ?? null,
   });
   ```
4. Configure `<SignIn />` / `<SignUp />` or custom Clerk `useSignIn` / `useSignUp` username+password forms (zero Google OAuth) and call `ensure_clerk_profile(...)` immediately after session establishment.
