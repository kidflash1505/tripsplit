# TripSplit — PostgreSQL / Supabase Database Design

> **Scope**: Backend database architecture & security design for TripSplit on Supabase (PostgreSQL 15+, Supabase Auth, Row Level Security, and Realtime).
>
> **Migration file**: [`20261207000001_initial_tripsplit_schema.sql`](../supabase/migrations/20261207000001_initial_tripsplit_schema.sql)

---

## 1. Architectural Principles

1. **Normalized Relational Schema (No Embedded Child Arrays or Cached Ledger Totals)**:
   The prototype [`Trip`](../src/types/trip.ts#L70-L87) interface embeds `members[]`, `stops[]`, `expenses[]`, `settlementPlan[]`, and mutable `totalSpent`, `paidTotal`, `shareTotal`, and `netBalance`. In PostgreSQL, child entities live in normalized tables (`trip_members`, `trip_stops`, `trip_legs`, `expenses`, `expense_participants`, `settlements`), and all financial totals (`totalSpent`, per-member `paidTotal`, `shareTotal`, `netBalance`, and suggested minimum-cash-flow settlement steps) are computed deterministically from immutable ledger rows.
2. **Integer Minor Currency Units (`bigint`) — Zero Floating-Point Storage**:
   Every monetary column (`total_budget_minor`, `estimated_cost_minor`, `amount_minor`, `share_minor`) uses `bigint`. Floating-point types (`float`, `real`, `double precision`) and variable-precision rounding ambiguities are avoided entirely.
3. **Cross-Trip Isolation via Composite Foreign Keys**:
   Composite unique keys `(trip_id, id)` on `trip_stops`, `trip_members`, and `expenses`, plus `(id, currency)` on `trips`, guarantee at the database constraint level that legs, participants, expenses, and settlements can never link records across different trips or mix currencies within a trip.
4. **Server-Side Expense Attendance Validation & Historical Snapshot Preservation**:
   Attendance boundaries (`join_date`, `leave_date`, `join_stop_id`, `leave_stop_id`, and `membership_status` on `trip_members`) are enforced directly at the database level for both direct table writes and RPC calls when creating or editing expenses/splits (`validate_active_expense_payer` & `validate_expense_member_eligibility`). Once committed, splits live explicitly in `expense_participants`, so later attendance adjustments **never** retroactively rewrite historical expense records.
5. **Exact Split Sum Integrity at Commit Time**:
   A `DEFERRABLE INITIALLY DEFERRED` constraint trigger enforces that every committed expense has at least one participant row and `SUM(expense_participants.share_minor) = expenses.amount_minor` (and equal-split variance $\le 1$ minor unit).
6. **Defense-in-Depth RLS, Explicit Privileges & Immutability Guards**:
   All 8 application tables explicitly revoke default grants from `PUBLIC`, `anon`, and `authenticated` before issuing deterministic RLS-aligned grants (`GRANT USAGE ON SCHEMA public TO authenticated`), enforce RLS scoped strictly to `TO authenticated`, harden functions via `REVOKE ALL FROM PUBLIC, anon[, authenticated]` + `SET search_path = public, pg_temp`, and pair policies with trigger guards blocking privilege escalation, invalid attendance splits, and tampering with financial/audit history.
7. **Supabase Realtime Ready**:
   All collaborative tables are added to `supabase_realtime` with `REPLICA IDENTITY FULL`, and `expense_participants` denormalizes `trip_id` so clients can subscribe with `trip_id=eq.<trip_uuid>` on all channels.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 id"
    PROFILES ||--o{ TRIPS : "owns (owner_id)"
    PROFILES ||--o{ TRIP_MEMBERS : "user_id (nullable if invited)"
    TRIPS ||--o{ TRIP_STOPS : "has"
    TRIPS ||--o{ TRIP_LEGS : "has"
    TRIPS ||--o{ TRIP_MEMBERS : "has"
    TRIPS ||--o{ EXPENSES : "has (id, currency)"
    TRIPS ||--o{ EXPENSE_PARTICIPANTS : "has"
    TRIPS ||--o{ SETTLEMENTS : "has (id, currency)"

    TRIP_STOPS ||--o| TRIP_LEGS : "from_stop_id"
    TRIP_STOPS ||--o| TRIP_LEGS : "to_stop_id"
    TRIP_STOPS ||--o{ TRIP_MEMBERS : "join_stop_id / leave_stop_id"
    TRIP_STOPS ||--o{ EXPENSES : "optional stop_id"

    TRIP_MEMBERS ||--o{ EXPENSES : "paid_by_member_id"
    TRIP_MEMBERS ||--o{ EXPENSE_PARTICIPANTS : "member_id"
    TRIP_MEMBERS ||--o{ SETTLEMENTS : "from_member_id"
    TRIP_MEMBERS ||--o{ SETTLEMENTS : "to_member_id"

    EXPENSES ||--|{ EXPENSE_PARTICIPANTS : "exact split rows"
```

---

## 3. Table-by-Table Specification

### 3.1 `public.profiles`
Stores private/account-level user identity linked 1:1 with Supabase Auth (`auth.users`). Automatically provisioned on user signup by `on_auth_user_created` (`public.handle_new_user()`) and synced on email updates via `on_auth_user_email_updated`. Readable and updatable only by the owning user (`id = auth.uid()`), with client `UPDATE` restricted to `(full_name, avatar_url)`.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` |
| `email` | `text` | Unique case-insensitively (`profiles_email_lower_uidx`) when non-null; Auth-managed and read-only to clients |
| `full_name` | `text` | `NOT NULL`, non-blank check (client-editable) |
| `avatar_url` | `text` | Nullable (client-editable) |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

---

### 3.2 `public.trips`
Top-level trip workspace.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `owner_id` | `uuid` | `NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT` |
| `title`, `destination` | `text` | `NOT NULL`, non-blank checks |
| `description` | `text` | `NOT NULL DEFAULT ''` |
| `cover_image_url` | `text` | Nullable |
| `emoji` | `text` | `NOT NULL DEFAULT '✈️'` |
| `start_date`, `end_date` | `date` | `CHECK (end_date >= start_date)` |
| `currency` | `char(3)` | `NOT NULL DEFAULT 'USD'`, `CHECK (currency ~ '^[A-Z]{3}$')`, `UNIQUE (id, currency)` |
| `status` | `public.trip_status` | `'planning' \| 'ongoing' \| 'completed'` |
| `total_budget_minor` | `bigint` | `NOT NULL DEFAULT 0 CHECK (total_budget_minor >= 0)` |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Design Decisions**:
- **`UNIQUE (id, currency)`**: Referenced by `expenses` and `settlements` via `(trip_id, currency)` so all financial rows in a trip share the exact same ISO-4217 currency code, and a trip's currency cannot be silently mutated once financial entries exist.
- **`ON DELETE RESTRICT` on `owner_id`**: Prevents deleting a user profile while they still own active trips (trip deletion or ownership transfer must happen explicitly).
- **`on_trip_created_add_owner` trigger**: Automatically creates the owner's active `trip_members` row (`role = 'owner'`) immediately after trip insertion.

---

### 3.3 `public.trip_stops`
Ordered itinerary stops within a trip.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `trip_id` | `uuid` | `NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE` |
| `stop_order` | `integer` | `NOT NULL CHECK (stop_order > 0)` |
| `name` | `text` | `NOT NULL`, non-blank check |
| `location`, `notes` | `text` | `NOT NULL DEFAULT ''` |
| `arrival_date`, `departure_date` | `date` | `CHECK (departure_date >= arrival_date)` |
| `created_by` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Constraints & Indexes**:
- `UNIQUE (trip_id, id)`: Target for composite FKs from `trip_legs`, `trip_members`, and `expenses`.
- `UNIQUE (trip_id, stop_order) DEFERRABLE INITIALLY DEFERRED`: Enables reordering stops in a single transaction (e.g., swapping stop 2 and stop 3) without temporary collisions.
- Index `trip_stops_trip_order_idx (trip_id, stop_order)`.

---

### 3.4 `public.trip_legs`
Normalized transport segments between stops (replaces the nested `RouteStop.transportToNext` object in [`src/types/trip.ts`](../src/types/trip.ts#L11-L18)).

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `trip_id` | `uuid` | `NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE` |
| `from_stop_id`, `to_stop_id` | `uuid` | Composite FKs `(trip_id, from_stop_id)` and `(trip_id, to_stop_id)` -> `trip_stops(trip_id, id) ON DELETE CASCADE` |
| `transport_mode` | `public.transport_mode` | `'flight' \| 'train' \| 'car' \| 'bus' \| 'ferry' \| 'walking'` |
| `duration_minutes` | `integer` | Nullable, `>= 0` (replaces freeform `"4h 05m"` string) |
| `distance_km` | `numeric(8, 2)` | Nullable, `>= 0` (exact fixed-point decimal supporting fractional km, replacing `"489 km"`; all monetary columns remain `bigint` minor units) |
| `estimated_cost_minor` | `bigint` | `NOT NULL DEFAULT 0 CHECK (estimated_cost_minor >= 0)` |
| `carrier`, `booking_ref` | `text` | Nullable |
| `notes` | `text` | `NOT NULL DEFAULT ''` |
| `created_by` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Constraints**:
- `CHECK (from_stop_id <> to_stop_id)`: Prevents self-loops.
- `UNIQUE (trip_id, from_stop_id)` and `UNIQUE (trip_id, to_stop_id)`: Enforces a clean linear itinerary chain (at most one outgoing leg and one incoming leg per stop).

---

### 3.5 `public.trip_members`
Bridges `trips` and `profiles`, supports email invitations before user registration, and models partial-trip attendance. Shared member UI cards render from `display_name` and `avatar_url` rather than reading other users' private `profiles` records.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `trip_id` | `uuid` | `NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE` |
| `user_id` | `uuid` | Nullable `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `invited_email` | `text` | Nullable, non-blank when present; matched strictly against verified `auth.users.email` (`email_confirmed_at IS NOT NULL`) for email-only invite preview/claim and cleared to `NULL` once accepted (also `NULL` for auto-inserted trip owners); direct `user_id` invites do not require email matching |
| `display_name` | `text` | `NOT NULL`, non-blank check (preserved even if `user_id` is nullified) |
| `avatar_url` | `text` | Nullable |
| `role` | `public.trip_member_role` | `'owner' \| 'admin' \| 'member'` |
| `membership_status` | `public.membership_status` | `'invited' \| 'active' \| 'removed'` |
| `join_date`, `leave_date` | `date` | Nullable; `CHECK (join_date IS NULL OR leave_date IS NULL OR leave_date >= join_date)` |
| `join_stop_id`, `leave_stop_id` | `uuid` | Composite FKs `(trip_id, join_stop_id / leave_stop_id)` -> `trip_stops(trip_id, id) ON DELETE SET NULL (col)` |
| `joined_at` | `timestamptz` | Nullable; populated when membership becomes `'active'` |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Constraints & Partial Unique Indexes**:
- `trip_members_identity_chk`: Invited rows must specify `user_id` or `invited_email`; active/removed rows remain structurally valid if a non-owner later deletes their auth account (`ON DELETE SET NULL` on `user_id`).
- `trip_members_invited_email_nonblank_chk`: Prevents blank/whitespace-only `invited_email` strings.
- `trip_members_owner_active_chk`: An `'owner'` must always have `user_id IS NOT NULL` and `membership_status = 'active'`.
- `trip_members_one_owner_per_trip_uidx`: Partial unique index ensuring at most one `'owner'` per trip.
- `trip_members_trip_user_uidx` & `trip_members_trip_email_uidx` (`lower(btrim(invited_email))`): Prevent duplicate user or duplicate email invites within the same trip.
- `ON DELETE SET NULL (join_stop_id)` / `ON DELETE SET NULL (leave_stop_id)`: PostgreSQL 15 column-scoped cascade clears deleted stop references while preserving the member row, and `trip_stops_preserve_member_attendance_on_delete` (`BEFORE DELETE` on `trip_stops`) preserves effective `join_date` / `leave_date` attendance bounds beforehand (see Section 4.3).

---

### 3.6 `public.expenses`
Represents each shared expense paid by a member.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `trip_id` | `uuid` | `NOT NULL` |
| `stop_id` | `uuid` | Optional composite FK `(trip_id, stop_id)` -> `trip_stops(trip_id, id) ON DELETE SET NULL (stop_id)` |
| `title` | `text` | `NOT NULL`, non-blank check |
| `amount_minor` | `bigint` | `NOT NULL CHECK (amount_minor > 0)` |
| `currency` | `char(3)` | `NOT NULL`, composite FK `(trip_id, currency)` -> `trips(id, currency) ON DELETE CASCADE` |
| `category` | `public.expense_category` | `'lodging' \| 'transport' \| 'food' \| 'activities' \| 'shopping' \| 'other'` |
| `paid_by_member_id` | `uuid` | Composite FK `(trip_id, paid_by_member_id)` -> `trip_members(trip_id, id) ON DELETE NO ACTION` |
| `expense_date` | `date` | `NOT NULL` |
| `split_type` | `public.split_type` | `'equal' \| 'exact'` |
| `notes` | `text` | `NOT NULL DEFAULT ''` |
| `receipt_url` | `text` | Nullable |
| `created_by` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Why `ON DELETE NO ACTION` (not `RESTRICT`) on `paid_by_member_id`?**

In the diamond foreign-key graph (`trips` -> `trip_members` -> `expenses` <- `trips`), `ON DELETE RESTRICT` is checked immediately during row deletion and would fail when deleting a `trips` row whose `trip_members` cascade simultaneously with `expenses`. `ON DELETE NO ACTION` is evaluated after all cascades in the statement complete: deleting a `trip` succeeds cleanly, while directly deleting a `trip_members` row that paid for expenses is still rejected with `23503` (use `membership_status = 'removed'` instead).

---

### 3.7 `public.expense_participants`
Normalized split allocations for each expense (`1` row per participating member per expense).

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `trip_id` | `uuid` | `NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE` |
| `expense_id` | `uuid` | Composite FK `(trip_id, expense_id)` -> `expenses(trip_id, id) ON DELETE CASCADE` |
| `member_id` | `uuid` | Composite FK `(trip_id, member_id)` -> `trip_members(trip_id, id) ON DELETE NO ACTION` |
| `share_minor` | `bigint` | `NOT NULL CHECK (share_minor >= 0)` |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Design Decisions**:
- `UNIQUE (expense_id, member_id)`: Each member appears at most once per expense.
- Denormalized `trip_id`: Enforces `(trip_id, expense_id)` and `(trip_id, member_id)` same-trip consistency, speeds up per-trip ledger queries (`expense_participants_trip_member_idx`), simplifies RLS checks, and enables Realtime `trip_id=eq.<uuid>` filtering.

---

### 3.8 `public.settlements`
Recorded peer-to-peer repayments between trip members. Financial history is append-only once settled or cancelled.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `trip_id` | `uuid` | `NOT NULL`, `UNIQUE (trip_id, id)` |
| `from_member_id`, `to_member_id` | `uuid` | Composite FKs `(trip_id, *_member_id)` -> `trip_members(trip_id, id) ON DELETE NO ACTION`; `CHECK (from_member_id <> to_member_id)` |
| `amount_minor` | `bigint` | `NOT NULL CHECK (amount_minor > 0)` |
| `currency` | `char(3)` | Composite FK `(trip_id, currency)` -> `trips(id, currency) ON DELETE CASCADE` |
| `status` | `public.settlement_status` | `'pending' \| 'settled' \| 'cancelled'` (default `'settled'`; cannot be inserted as `'cancelled'`) |
| `payment_method`, `payment_reference` | `text` | `NOT NULL DEFAULT ''` |
| `settled_at` | `timestamptz` | Server-stamped when `'settled'`; must be `NULL` when `'pending'` or `'cancelled'` |
| `recorded_by` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `reverses_settlement_id` | `uuid` | Optional composite FK `(trip_id, reverses_settlement_id)` -> `settlements(trip_id, id) ON DELETE NO ACTION`; at most one non-cancelled reversal per original settled record |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Lifecycle, Cancellation vs. Deletion, Immutability & Reversals**:
- **Valid state transitions**: Only `'pending' -> 'settled'` (stamps `settled_at = now()`) or `'pending' -> 'cancelled'` (`settled_at = NULL`, metadata unchanged) are allowed.
- **Cancellation is NOT deletion**: Cancelling a pending repayment transitions its `status` from `'pending'` to `'cancelled'` via `UPDATE`, leaving the row permanently in the audit log as an immutable cancelled entry rather than deleting it.
- **Deletion rules (`guard_settlement_delete()`)**:
  - `'settled'` records are unconditionally undeletable across **all** database roles (including owners, admins, and privileged service/admin sessions).
  - `'pending'` and `'cancelled'` records are also blocked from deletion for `authenticated` and `anon` clients (direct `DELETE` privilege is revoked, zero `DELETE` RLS policies exist, and the trigger rejects client deletions even when invoked indirectly).
- **Immutable once finalized**: `'settled'` and `'cancelled'` rows cannot be edited by any user. Financial and audit fields (`amount_minor`, `currency`, `from_member_id`, `to_member_id`, `recorded_by`, `reverses_settlement_id`) are immutable after creation.
- **Impact on Hard-Deleting Trips (Recommend Archiving)**: Because `settlements (trip_id, currency) REFERENCES trips (id, currency) ON DELETE CASCADE`, deleting a `trips` row cascades `DELETE` to child `settlements`. Therefore, **any** existing settlement record (`pending`, `cancelled`, or `settled`) prevents authenticated hard deletion of the parent trip. Applications should archive completed or retired trips (`UPDATE trips SET status = 'completed'`) rather than hard-deleting them, reserving trip hard deletion exclusively for unused drafts with zero settlement history.
- **Audited corrections**: To correct an erroneous `'settled'` entry, record a reversing settlement (`reverses_settlement_id = original.id`, swapped `from_member_id` / `to_member_id`, matching `amount_minor` and `currency`) and optionally insert a new corrected settlement.
- **Suggested vs recorded**: Suggested minimum-cash-flow transfers are **never stored**—they are computed dynamically from `expenses`, `expense_participants`, and `settlements (WHERE status = 'settled')`.

---

## 4. Mid-Trip Joiners, Early Leavers & Historical Expense Preservation

1. **Attendance Metadata on `trip_members`**:
   - Full-trip traveler: `join_date = trip.start_date`, `leave_date = trip.end_date`, `join_stop_id = null`, `leave_stop_id = null`.
   - Mid-trip joiner (e.g., David Kim joining at Stop 2 Zurich on `2026-06-16`): `join_date = '2026-06-16'`, `join_stop_id = <zurich_stop_id>`.
   - Early leaver (e.g., Sophia Dubois leaving at Stop 3 Milan on `2026-06-19`): `leave_date = '2026-06-19'`, `leave_stop_id = <milan_stop_id>`.
   - Derived flags (`isMidTripJoiner`, `isEarlyLeaver`) are evaluated dynamically by comparing `join_date > trip.start_date` and `leave_date < trip.end_date`.
2. **How Expense Responsibility Works**:
   - When creating a new expense on date `expense_date` (or at `stop_id`), the client uses member attendance windows to **pre-select** eligible participants (and the payer can override checkboxes or switch to `'exact'` amounts within the valid attendance window).
   - Once saved, the exact participating members and their `share_minor` values are persisted in `expense_participants`.
   - **Why historical expenses are never corrupted**: Because balances sum `expense_participants` directly rather than dynamically re-dividing past `expenses` across current `trip_members`, adding a new member mid-trip or updating `join_date` / `leave_date` later **never** retroactively rewrites earlier `expense_participants` allocations.
3. **Server-Side Expense Payer & Attendance Validation (Triggers + RPCs)**:
   Every direct table write and RPC (`create_expense_with_participants`, `update_expense_with_participants`) enforces attendance integrity using SQLSTATE `23514` (`check_violation`):
   - **Payer & Stop Membership (`guard_expense_payer_and_stop` / `validate_active_expense_payer`)**: `BEFORE INSERT OR UPDATE OF trip_id, paid_by_member_id, stop_id ON public.expenses` guarantees `paid_by_member_id` belongs to the same trip with `membership_status = 'active'`, and any non-null `stop_id` belongs to the same trip (preventing cross-trip stops).
   - **Participant Attendance (`guard_expense_participant_attendance` / `validate_expense_member_eligibility`)**: `BEFORE INSERT OR UPDATE ON public.expense_participants` enforces:
     - Same-trip `trip_id` and `membership_status = 'active'` (rejecting `'invited'` and `'removed'` members),
     - Explicit date bounds (`expense_date >= join_date` when set, `expense_date <= leave_date` when set),
     - When `expense.stop_id IS NOT NULL`: resolves `expense.stop_id`, `join_stop_id`, and `leave_stop_id` within the same trip and rejects participation when `expense_stop.stop_order < join_stop.stop_order` or `expense_stop.stop_order > leave_stop.stop_order`.
   - **Safe Behavior When `expense.stop_id IS NULL` With Stop Boundaries**:
     - Stop-based membership boundaries are **never silently bypassed** by omitting `stop_id`.
     - When a member has `join_stop_id` and `expense.stop_id IS NULL`, `validate_expense_member_eligibility()` enforces `expense_date >= join_stop.arrival_date` **and** rejects `expense_date` if any earlier trip stop (`stop_order < join_stop.stop_order`) overlaps `expense_date` (`departure_date >= expense_date`), requiring an explicit `stop_id`.
     - Symmetrically, when a member has `leave_stop_id` and `expense.stop_id IS NULL`, it enforces `expense_date <= leave_stop.departure_date` **and** rejects `expense_date` if any later trip stop (`stop_order > leave_stop.stop_order`) overlaps `expense_date` (`arrival_date <= expense_date`).
   - **Expense Date/Stop Edits (`expenses_validate_participants_attendance`)**:
     - A `DEFERRABLE INITIALLY IMMEDIATE` constraint trigger (`AFTER UPDATE OF expense_date, stop_id`) immediately re-validates all linked `expense_participants` if `expense_date` or `stop_id` changes via direct `UPDATE`. Inside `update_expense_with_participants()`, the constraint is deferred while old participants are replaced in the same transaction and immediately restored via `SET CONSTRAINTS ... IMMEDIATE`.
     - Editing unrelated columns (such as `notes`, `title`, or `receipt_url`) does not re-trigger attendance rejection against historical snapshots, and FK `ON DELETE SET NULL (stop_id)` stop deletions (`pg_trigger_depth() > 1`) preserve historical expense splits cleanly.
   - **Stop Deletion Boundary Preservation (`trip_stops_preserve_member_attendance_on_delete`)**:
     - Deleting a `trip_stops` row triggers `ON DELETE SET NULL (join_stop_id)` / `ON DELETE SET NULL (leave_stop_id)` on `trip_members`. Without intervention, members relying solely on stop-based attendance bounds would lose those bounds.
     - A `SECURITY DEFINER` `BEFORE DELETE ON public.trip_stops` trigger (`preserve_member_attendance_on_stop_delete()`, `SET search_path = public, pg_temp`) materializes effective date bounds immediately before the stop references are nullified:
       - `join_date = GREATEST(COALESCE(join_date, OLD.arrival_date), OLD.arrival_date)` when `join_stop_id = OLD.id`,
       - `leave_date = LEAST(COALESCE(leave_date, OLD.departure_date), OLD.departure_date)` when `leave_stop_id = OLD.id`.
     - Historical `expense_participants` rows remain untouched, existing `ON DELETE SET NULL` foreign keys remain intact, and future expense/participant validations continue enforcing the preserved `join_date` / `leave_date` window.

---

## 5. Money Representation & Exact Split Sum Enforcement

### 5.1 Minor Currency Units & Remainder Distribution
- All monetary columns store signed/non-negative `bigint` values in minor units (e.g., cents for `USD`/`EUR`/`GBP`/`INR`, whole yen for `JPY` where minor exponent = 0).
- For `equal` splits of `amount_minor` across $N$ participants:
  - Base share: $q = \lfloor \text{amount\_minor} / N \rfloor$
  - Remainder cents: $r = \text{amount\_minor} \bmod N$
  - First $r$ participants (in deterministic order, e.g., sorted `member_id`) receive $q + 1$, remaining $N - r$ receive $q$.
  - Total always equals $q \cdot N + r = \text{amount\_minor}$ with at most $1$ minor unit difference across participants.

### 5.2 Database Sum Enforcement + Atomic RPCs
- PostgREST HTTP requests run as separate transactions per table call, which would fail immediate checks when inserting into `expenses` before `expense_participants`.
- Therefore, the migration provides:
  1. **Deferred constraint triggers** (`expenses_verify_participants_sum` and `expense_participants_verify_sum`, `DEFERRABLE INITIALLY DEFERRED`) calling `verify_expense_participants_sum_for_expense(uuid)` at transaction commit to reject:
     - 0 participants (`23514`),
     - `SUM(share_minor) <> amount_minor` (`23514`),
     - `MAX(share_minor) - MIN(share_minor) > 1` when `split_type = 'equal'` (`23514`).
  2. **Transactional `SECURITY INVOKER` RPCs**:
     - `public.create_expense_with_participants(...)`
     - `public.update_expense_with_participants(...)`
     Because both execute inside one database transaction under the caller's RLS permissions, PostgREST clients call a single `.rpc(...)` and satisfy the deferred sum check on commit.

### 5.3 Derived Ledger Formula
For each member $m$ in a trip:
- $\text{paidMinor}(m) = \sum \text{expenses.amount\_minor}$ where $\text{paid\_by\_member\_id} = m$
- $\text{shareMinor}(m) = \sum \text{expense\_participants.share\_minor}$ where $\text{member\_id} = m$
- $\text{settledOutMinor}(m) = \sum \text{settlements.amount\_minor}$ where $\text{from\_member\_id} = m \land \text{status} = \text{'settled'}$
- $\text{settledInMinor}(m) = \sum \text{settlements.amount\_minor}$ where $\text{to\_member\_id} = m \land \text{status} = \text{'settled'}$
- $\text{netBalanceMinor}(m) = (\text{paidMinor}(m) - \text{shareMinor}(m)) + \text{settledOutMinor}(m) - \text{settledInMinor}(m)$

Because $\sum_m \text{paidMinor}(m) = \sum_m \text{shareMinor}(m)$ (guaranteed by the sum constraint trigger) and every settlement adds $+A$ to `from_member_id` and $-A$ to `to_member_id`, $\sum_m \text{netBalanceMinor}(m) = 0$ is an invariant across the entire trip ledger.

---

## 6. Row Level Security (RLS) & Explicit Privileges Model

All 8 tables enable RLS, explicitly `REVOKE ALL` privileges from `PUBLIC`, `anon`, and `authenticated` before issuing deterministic RLS-aligned grants, grant `USAGE ON SCHEMA public TO authenticated`, and define policies exclusively `TO authenticated`. Migration owner and `service_role` privileges remain untouched.

### 6.1 Explicit Table, Column & Function Privileges Matrix

| Object / Scope | `PUBLIC` | `anon` | `authenticated` | `service_role` / Migration Owner |
| --- | --- | --- | --- | --- |
| **Schema `public`** | Default schema grants unmodified | None on domain objects | `USAGE` explicitly granted | Preserved |
| **`public.profiles`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT`; `UPDATE (full_name, avatar_url)` only; no `INSERT`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` | Preserved |
| **`public.trips`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT, INSERT, UPDATE, DELETE` (no `TRUNCATE`, `REFERENCES`, `TRIGGER`) | Preserved |
| **`public.trip_members`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT, INSERT, UPDATE, DELETE` (no `TRUNCATE`, `REFERENCES`, `TRIGGER`) | Preserved |
| **`public.trip_stops`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT, INSERT, UPDATE, DELETE` (no `TRUNCATE`, `REFERENCES`, `TRIGGER`) | Preserved |
| **`public.trip_legs`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT, INSERT, UPDATE, DELETE` (no `TRUNCATE`, `REFERENCES`, `TRIGGER`) | Preserved |
| **`public.expenses`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT, INSERT, UPDATE, DELETE` (no `TRUNCATE`, `REFERENCES`, `TRIGGER`) | Preserved |
| **`public.expense_participants`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT, INSERT, UPDATE, DELETE` (no `TRUNCATE`, `REFERENCES`, `TRIGGER`) | Preserved |
| **`public.settlements`** | None (`REVOKE ALL`) | None (`REVOKE ALL`) | `SELECT, INSERT`; `UPDATE (status, payment_method, payment_reference)` only; no `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` | Preserved |
| **7 RLS helper functions + 3 client RPCs** | Revoked (`FROM PUBLIC, anon`) | Revoked (`FROM PUBLIC, anon`) | `EXECUTE` explicitly granted | Preserved |
| **19 trigger & internal validation functions** | Revoked (`FROM PUBLIC, anon, authenticated`) | Revoked (`FROM PUBLIC, anon, authenticated`) | Revoked (`FROM PUBLIC, anon, authenticated`) | Preserved (triggers & `SECURITY DEFINER` callers execute cleanly) |

### 6.2 RLS Role Permission Matrix

| Resource / Action | Owner (`role='owner'`) | Admin (`role='admin'`) | Member (`role='member'`) | Invited (`status='invited'`) | Non-Member |
| --- | --- | --- | --- | --- | --- |
| **View `profiles`** | Self only | Self only | Self only | Self only | Self only |
| **Update `profiles`** | Self only (`full_name`, `avatar_url`) | Self only (`full_name`, `avatar_url`) | Self only (`full_name`, `avatar_url`) | Self only (`full_name`, `avatar_url`) | Self only (`full_name`, `avatar_url`) |
| **View `trips`** | Yes | Yes | Yes | Yes (metadata to preview invite; email invites require verified `auth.users.email`; direct `user_id` invites preserved) | No |
| **Create `trips`** | Yes (`owner_id = auth.uid()`) | Yes (becomes owner of new trip) | Yes (becomes owner of new trip) | Yes (becomes owner of new trip) | Yes (becomes owner of new trip) |
| **Update `trips`** | Yes (not `owner_id`) | Yes (not `owner_id`) | No | No | No |
| **Delete `trips`** | **Yes** (only when zero settlements exist; any `pending`, `cancelled`, or `settled` settlement blocks authenticated cascade delete — archive trips with `status = 'completed'` instead) | No | No | No | No |
| **Invite / Add `trip_members`** | Yes (`admin` or `member`) | Yes (`member` only) | No | No | No |
| **Edit `trip_members`** | Yes (anyone except demoting self) | Yes (`member` rows or own dates; cannot change roles) | No (only `accept_trip_invite` RPC for self) | Accept own invite via `accept_trip_invite()` (requires verified email for email-only invites; direct `user_id` invites supported; never reactivates `'removed'`) | No |
| **Remove `trip_members`** | Yes (anyone except self) | Yes (`member` rows only) | No | No | No |
| **Manage `trip_stops` & `trip_legs`** | Select + Write | Select + Write | Select only | No | No |
| **View `expenses` & `expense_participants`** | Yes | Yes | Yes | No | No |
| **Create `expenses` (+ splits)** | Yes | Yes | Yes (`created_by = auth.uid()`; active payer & attendance verified) | No | No |
| **Edit / Delete `expenses` (+ splits)** | Any in trip (attendance validated on date/stop/participant edits) | Any in trip (attendance validated on date/stop/participant edits) | Only if `created_by = auth.uid()` or `paid_by_member_id` is self (attendance validated) | No | No |
| **View `settlements`** | Yes | Yes | Yes | No | No |
| **Record `settlements`** | Any in trip | Any in trip | Only if `recorded_by = auth.uid()` and self is `from_member_id` or `to_member_id` | No | No |
| **Update `settlements`** | Cancel (`pending -> cancelled`) or confirm (`pending -> settled`) only; settled/cancelled rows immutable | Cancel (`pending -> cancelled`) or confirm (`pending -> settled`) only; settled/cancelled rows immutable | Cancel (`pending -> cancelled`) or confirm (`pending -> settled`) only if involved / `recorded_by` | No | No |
| **Delete `settlements`** | **No** (all client deletes blocked, including `pending`/`cancelled`; `settled` unconditionally undeletable) | **No** | **No** | **No** | **No** |

### 6.3 Key Security Mechanisms
- **Authoritative & Verified `auth.users.email` Invitation Matching**: `is_authenticated_email(text)`, `is_invited_to_trip(uuid)`, and `accept_trip_invite(uuid)` match email-only invitations (`user_id IS NULL`) exclusively against `auth.users.email` **with `auth.users.email_confirmed_at IS NOT NULL`** (case-insensitive trimmed equality on non-blank strings), never `public.profiles.email`. Unverified users cannot preview invited trips/member rows (`trips_select_member_or_invited`, `trip_members_select_authorized`) or claim email-based invitations (`accept_trip_invite`). Direct `user_id`-assigned invitations (`tm.user_id = auth.uid()`) remain supported, and `'removed'` memberships can never be reactivated via `accept_trip_invite()`.
- **Profile Privacy & Column-Level Privileges**: Co-travelers cannot read other users' `profiles` rows (`profiles_select_self` restricts `SELECT` to `id = auth.uid()`); shared member cards render from `trip_members.display_name` and `trip_members.avatar_url`. Direct client `INSERT`/`DELETE` on `profiles` is revoked, `UPDATE` is granted only on `(full_name, avatar_url)`, and `guard_profile_mutations()` rejects any client change to `id` or `email`. Signup provisioning (`on_auth_user_created`) and Auth email changes (`on_auth_user_email_updated`) keep `profiles` synced from `auth.users`.
- **Recursion-free RLS helpers & Function Hardening**: `is_active_trip_member`, `is_invited_to_trip`, `is_authenticated_email`, `is_trip_admin_or_owner`, `is_trip_owner`, `current_trip_member_id`, and `can_manage_expense` are `SECURITY DEFINER` with `SET search_path = public, pg_temp`, `REVOKE ALL FROM PUBLIC, anon`, and `GRANT EXECUTE TO authenticated`. Internal trigger/validation functions revoke `EXECUTE` from `PUBLIC`, `anon`, and `authenticated`.
- **`INSERT ... RETURNING *` on `trips`**: The `trips` `SELECT` policy explicitly includes `owner_id = auth.uid()`, so `INSERT INTO trips ... RETURNING *` succeeds immediately in the same statement before the `AFTER INSERT` trigger inserts the owner's `trip_members` row.
- **Settlement Cancellation vs. Deletion & Unconditional Immutability Guards**: `guard_settlement_insert()`, `guard_settlement_mutations()`, and `guard_settlement_delete()`, paired with `REVOKE DELETE`, zero `DELETE` policies, and column-scoped `GRANT UPDATE (status, payment_method, payment_reference)`, enforce that `'settled'` and `'cancelled'` rows cannot be edited, `'pending'` rows can only transition to `'settled'` (server-stamped `settled_at = now()`) or be **cancelled** (`'cancelled'`, clearing `settled_at = NULL`, metadata frozen, audit trail preserved), and `'settled'` mistakes are corrected strictly via an auditable reversing settlement (`reverses_settlement_id`, limited to at most one non-cancelled reversal per settled entry by `settlements_reverses_settlement_uidx`).
- **Remaining Operational Considerations**:
  1. **Database + Auth Email Verification Alignment**: Email verification (`auth.users.email_confirmed_at IS NOT NULL`) is enforced directly inside database invitation helpers and `accept_trip_invite()`. Still ensure Supabase Auth is configured to require real email verification (never auto-confirming unverified signups) so legitimate invitees receive `email_confirmed_at` only after proving email ownership.
  2. **Invited Email Visibility Inside Active Trips**: Active trip members can view `trip_members.invited_email` while an invitation is `'invited'`; once claimed via `accept_trip_invite()`, `invited_email` is cleared to `NULL`.
  3. **Settlement Records Block Authenticated Hard Deletion of Parent Trips (Archive Instead)**: `guard_settlement_delete()` unconditionally blocks `'settled'` deletions for all roles **and** blocks `authenticated`/`anon` deletion of `'pending'` and `'cancelled'` settlement rows. Because deleting a parent `trips` row cascades to `settlements`, **any** existing settlement record (`pending`, `cancelled`, or `settled`) prevents authenticated hard deletion of that trip. Applications should archive completed or inactive trips by updating `trips.status = 'completed'` rather than hard-deleting them (reserving `DELETE FROM trips` strictly for unused draft trips with zero settlements; privileged backend roles can only delete non-settled rows, while `'settled'` records remain permanently undeletable).
  4. **Re-inviting Previously Removed Members**: Because `accept_trip_invite()` locks and rejects reactivation if the user already has a `'removed'` `trip_members` row for the trip, owners/admins who intend to reinstate a removed member must explicitly update that member's existing `trip_members` row rather than creating a separate email-only invite.

---

## 7. Supabase Realtime Readiness

1. **Publication membership**: The migration idempotently adds `trips`, `trip_members`, `trip_stops`, `trip_legs`, `expenses`, `expense_participants`, and `settlements` to the `supabase_realtime` publication.
2. **`REPLICA IDENTITY FULL`**: Configured on all 7 collaborative tables so `UPDATE` and `DELETE` Postgres Changes events include full `old` payloads (specifically `trip_id`).
3. **Channel filtering & RLS**: Because `expense_participants` denormalizes `trip_id`, frontend channels can filter every table consistently with `filter: 'trip_id=eq.<tripId>'`, and Supabase Realtime automatically enforces each user's `SELECT` RLS policies before broadcasting events.

---

## 8. Required Changes to Existing TypeScript Models

Inspecting [`src/types/trip.ts`](../src/types/trip.ts) and [`src/components/modals/AddExpenseModal.tsx`](../src/components/modals/AddExpenseModal.tsx) reveals the following concrete model changes needed when integrating Supabase (do **not** apply yet during this DB-only phase):

1. **Add `Profile` interface (current user only)**:
   - Represent `public.profiles` (`id`, `email`, `fullName`, `avatarUrl`, `createdAt`, `updatedAt`) for the signed-in user's own account settings (`fullName` and `avatarUrl` editable; `email` read-only from Auth). Shared trip member UI displays should read `TripMember.displayName` and `TripMember.avatarUrl` rather than querying co-travelers' `profiles` rows.
2. **Use `*_minor: number` integer fields instead of floating-point dollar numbers**:
   - `Trip.totalBudget` -> `totalBudgetMinor` (`total_budget_minor`), `TripLeg.estimatedCostMinor`, `Expense.amountMinor`, `ExpenseParticipant.shareMinor`, `Settlement.amountMinor`.
3. **Remove stored derived fields from DB row interfaces (move to a computed view-model layer)**:
   - Remove `totalSpent` from persisted `Trip`.
   - Remove `paidTotal`, `shareTotal`, `netBalance`, `isMidTripJoiner`, `isEarlyLeaver` from persisted `TripMember`.
   - Remove `settled?` from `ExpenseSplit` (`ExpenseParticipant` has no per-split `settled` flag; settlements occur at the net-member level in `settlements`).
4. **Update `Trip` & `TripMember` identity / permission fields**:
   - Add `ownerId: string` and `coverImageUrl?: string` on `Trip`; keep `currency` as 3-letter ISO code.
   - Expand `TripMember.role` from `'admin' | 'member'` to `'owner' | 'admin' | 'member'`.
   - Add `userId: string | null`, `invitedEmail: string | null`, `displayName: string`, `avatarUrl: string | null`, `membershipStatus: 'invited' | 'active' | 'removed'`, `joinedAt: string | null`, and make `joinDate` / `leaveDate` nullable (`string | null`) on `TripMember`.
5. **Split `RouteStop` and `TripLeg` into distinct entities**:
   - Rename/map `RouteStop` -> `TripStop` (`stopOrder`, `tripId`, `createdBy`, `createdAt`, `updatedAt`), removing embedded `transportToNext`.
   - Create `TripLeg` (`id`, `tripId`, `fromStopId`, `toStopId`, `transportMode`, `durationMinutes: number | null`, `distanceKm: number | null`, `estimatedCostMinor: number`, `carrier: string | null`, `bookingRef: string | null`, `notes: string`). Numeric `durationMinutes` and decimal-capable `distanceKm` (`numeric(8, 2)`) replace freeform strings `"4h 05m"` and `"489 km"`.
6. **Align `Expense` & fix the `'stay'` category bug**:
   - Add `stopId: string | null`, `currency: string`, `createdBy: string | null`, `createdAt`, `updatedAt` to `Expense`; rename `splits` view field / table type to `ExpenseParticipant` (`id`, `tripId`, `expenseId`, `memberId`, `shareMinor`).
   - **Bug to fix later in [`AddExpenseModal.tsx`](../src/components/modals/AddExpenseModal.tsx#L148)**: the `<Select>` option currently uses `{ value: 'stay', label: '🏨 Lodging & Stay' }`, which does not match `expense_category` enum (`'lodging'`) and would fail DB insertion.
7. **Separate `Settlement` (DB record) from `SuggestedSettlement` (computed UI view)**:
   - `Settlement` record: `id`, `tripId`, `fromMemberId`, `toMemberId`, `amountMinor`, `currency`, `status: 'pending' | 'settled' | 'cancelled'`, `paymentMethod`, `paymentReference`, `settledAt`, `recordedBy`, `reversesSettlementId: string | null`.
   - Keep a separate client-computed `SuggestedSettlement` type (`fromMemberId`, `toMemberId`, `amountMinor`, `currency`) generated by the minimum-cash-flow algorithm from open net balances (netting settled entries and any settled reversal entries).

---

## 9. SQL Commands to Run & Verify in Supabase

### 9.1 Applying the Migration
- **Option A — Supabase CLI** (from repository root, once linked to your Supabase project):
  ```bash
  supabase db push
  ```
- **Option B — Supabase Dashboard SQL Editor**:
  Paste and execute the entire contents of [`supabase/migrations/20261207000001_initial_tripsplit_schema.sql`](../supabase/migrations/20261207000001_initial_tripsplit_schema.sql) as a single run.

### 9.2 Verification Queries (Run in Supabase SQL Editor after Migration)

```sql
-- 1. Verify all 8 tables exist and have Row Level Security enabled
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'trips',
    'trip_stops',
    'trip_legs',
    'trip_members',
    'expenses',
    'expense_participants',
    'settlements'
  )
ORDER BY tablename;

-- 2. Verify all 7 custom enum types and their values
SELECT t.typname AS enum_name, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS values
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
GROUP BY t.typname
ORDER BY t.typname;

-- 3. Verify all RLS policies (including zero DELETE policies on settlements)
SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd, policyname;

-- 4. Verify explicit table privileges across PUBLIC, anon, and authenticated
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles',
    'trips',
    'trip_stops',
    'trip_legs',
    'trip_members',
    'expenses',
    'expense_participants',
    'settlements'
  )
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;

-- 5. Verify column-level privileges on profiles and settlements for authenticated
SELECT table_name, column_name, privilege_type
FROM information_schema.column_privileges
WHERE grantee = 'authenticated'
  AND table_schema = 'public'
  AND table_name IN ('profiles', 'settlements')
ORDER BY table_name, privilege_type, column_name;

-- 6. Verify constraint triggers (deferred sum & attendance checks) and guard triggers
SELECT tgname, tgrelid::regclass AS table_name, tgdeferrable, tginitdeferred
FROM pg_trigger
WHERE NOT tgisinternal
  AND tgrelid::regclass::text LIKE 'public.%'
ORDER BY table_name, tgname;

-- 7. Verify Realtime publication membership and REPLICA IDENTITY FULL ('f')
SELECT
  c.relname AS table_name,
  c.relreplident AS replica_identity,
  EXISTS (
    SELECT 1
    FROM pg_publication_tables pt
    WHERE pt.pubname = 'supabase_realtime'
      AND pt.schemaname = 'public'
      AND pt.tablename = c.relname
  ) AS in_supabase_realtime
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
    'trips',
    'trip_members',
    'trip_stops',
    'trip_legs',
    'expenses',
    'expense_participants',
    'settlements'
  )
ORDER BY c.relname;
```

### 9.3 Running Automated pgTAP Database Security Tests
The migration security and financial integrity test suite lives at [`supabase/tests/database_security.test.sql`](../supabase/tests/database_security.test.sql) (79 pgTAP assertions running inside a clean `BEGIN ... ROLLBACK` transaction):

```bash
supabase db reset
supabase test db
```

Alternatively, run directly against a local PostgreSQL 15+ Supabase instance with `pgtap` installed:

```bash
pg_prove -d "<LOCAL_POSTGRES_URL>" supabase/tests/database_security.test.sql
```
