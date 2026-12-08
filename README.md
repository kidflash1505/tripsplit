# TripSplit — Collaborative Group Trip Planner & Expense Settlement Platform

Built for **GDG IIT Patna × Hack2Skill**, **TripSplit** is a collaborative travel workspace that connects multi-stop itinerary planning, attendance-aware expense splitting, real-time synchronization, exact minor-unit (`BigInt`) group accounting, and minimum-transaction peer settlement.

> **Interactive Rajasthan Demo:** Launch the isolated 4-traveler Rajasthan itinerary demo directly from `/demo`, `?demo=1`, or the **"Try Interactive Rajasthan Demo"** button on the sign-in screen and workspace header without modifying any live account data.

---

## Core Capabilities

1. **Multi-Stop Route & Transport Planning**
   - Supports trip **Origin → Destination** display (`trips.origin` + `trips.destination`).
   - Create, edit, delete, reorder, or insert intermediate itinerary stops anywhere along the route (`Add Stop Between`) with automatic detection of split direct transport legs.
   - Tracks inter-stop transport legs across **Flight**, **Train**, **Car**, **Bus**, **Bike / Scooter**, **Ferry**, and **Walking**, summing estimated route costs using overflow-safe `BigInt` minor units.

2. **Attendance-Aware Shared Expense Ledger**
   - **Equal Split** (exact paise/cent integer distribution with deterministic remainder allocation) and **Exact / Custom Split** (per-participant minor-unit entry with live remaining balance meter, including explicit `0` share support).
   - Automatic eligibility filtering for **Mid-Trip Joiners** and **Early Leavers**, with **Stop Selection** resolution when itinerary stops share a transition calendar date.
   - **Fixed / Advance Expenses** (`isAdvance`) and explicit opt-in **Admin Attendance Override** (`adminAttendanceOverride`, server-verified for active members only via DB trigger — never bypassing removed/invited access rules).
   - Optimistic concurrency checks (`expected_updated_at`) and historical participant share preservation.

3. **Real-Time BigInt Balances & Debt Simplification**
   - Live balance reconciliation computed in exact minor-unit integers (`BigInt`) via `src/lib/settlementEngine.ts`:
     `Net Balance = Paid − Consumed Share + Settled Outgoing − Settled Incoming`
   - **Minimum-Transaction Settlement Engine** matches exact opposing debts first and applies greedy largest-creditor/largest-debtor settlement to keep transfers `≤ N − 1`.
   - Record **Settled** or **Pending** payments with method (`UPI`, `Bank Transfer`, `Cash`, `Card / Wallet`) and optional payment reference, confirm/cancel pending entries, or append immutable reversal entries.
   - Strict **Trip Completion Gate** prevents marking a trip `completed` until all balances equal zero, no pending settlements remain, and group ledger sums reconcile cleanly.

4. **Spend Analytics & Workspace Experience**
   - **Category-Wise Spending Breakdown** (`Food`, `Stay`, `Transport`, `Activities`, `Shopping`, `Other`), **Day-Wise Spending Trend**, and **Per-Traveler Paid vs Consumed** comparisons.
   - Role-based member management (`Owner`, `Admin`, `Member`), shareable invite codes and `/join/:code` links, self-service **`leave_trip`**, 5 color themes across Light/Dark/System modes, and Supabase Realtime synchronization.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS 4, Lucide Icons
- **Backend & Database:** Supabase PostgreSQL, Row-Level Security (RLS), PL/pgSQL `SECURITY INVOKER` / guarded RPCs, Supabase Auth, Supabase Realtime
- **Verification:** Node `--experimental-strip-types` automated test suites (`tests/*.test.ts`), PostgreSQL pgTAP database RLS & trigger suites (`supabase/tests/*.test.sql`), GitHub Actions CI (`.github/workflows/ci.yml`)

---

## Database Schema & Security Migrations

Forward-only SQL migrations in `supabase/migrations/`:

1. `20261207000001_initial_tripsplit_schema.sql` — Profiles, Trips, Trip Members (with attendance dates/stops), Stops, Transport Legs, Expenses, Expense Participants, Settlements, immutable settlement triggers, and strict multi-tenant RLS policies.
2. `20261207000002_route_atomic_rpcs.sql` — Atomic stop insertion, deletion, and reordering RPCs.
3. `20261207000003_expense_ledger_rpcs.sql` — Complete un-truncated expense snapshot RPC and checked optimistic update RPC.
4. `20261208000004_trip_invite_codes_and_theme_preferences.sql` — Invite codes, link preview/redemption RPCs, and synced user theme preferences.
5. `20261208000005_competition_core_enhancements.sql` — Adds `bike` transport mode, `trips.origin`, `expenses.is_advance`, `expenses.admin_attendance_override`, admin override triggers, `v2` expense RPCs, and `leave_trip(uuid, date)`.

---

## Authentication Architecture Note

TripSplit currently runs on **Supabase Auth + UUID-scoped Row-Level Security** across all tables and RPCs so live accounts, foreign keys, trip invites, expense ledgers, and settlement permissions remain atomic and battle-tested. A forward migration roadmap for integrating **Clerk JWT authentication** without disrupting relational integrity is documented in [`docs/clerk-auth-migration-plan.md`](docs/clerk-auth-migration-plan.md).

---

## Local Development Setup

### Prerequisites
- Node.js 22+
- A Supabase project with migrations `001`–`005` applied

### Environment Variables
Copy `.env.example` to `.env.local` and provide your Supabase project URL and public publishable key (**never** expose `service_role` or secret keys in `VITE_*` variables):

```bash
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_your_key_here"
```

### Commands

```bash
npm install
npm run dev        # Start local Vite dev server
npm run lint       # Run TypeScript typecheck (tsc --noEmit)
npm run build      # Build production bundle to dist/
```

### Automated Verification Suites

```bash
node --experimental-strip-types tests/memberAndRouteRules.test.ts
node --experimental-strip-types tests/expenseSplitting.test.ts
node --experimental-strip-types tests/expenseAttendance.test.ts
node --experimental-strip-types tests/expenseSnapshot.test.ts
node --experimental-strip-types tests/upgradeFeatures.test.ts
node --experimental-strip-types tests/competitionScenarios.test.ts
```

Database trigger, RLS, and RPC verification suites live in `supabase/tests/` (`competition_core_enhancements.test.sql`, `expense_ledger_rpcs.test.sql`, `route_atomic_rpcs.test.sql`, `invite_codes_and_preferences.test.sql`, etc.).

---

## Deployment & Status

- **GitHub Repository:** `https://github.com/kidflash1505/tripsplit`
- **Configured Production URL:** `https://tripsplit-one-kappa.vercel.app` (tracked on branch `vercel-production`; live deployment & browser smoke verification remain pending user execution of Supabase migrations `004` + `005` and merge of the release PR due to VM outbound network restrictions).
- **Release Checklist (Exact Application Order):**
  1. Apply forward-only Supabase migrations in order via Supabase SQL Editor:
     - `supabase/migrations/20261208000004_trip_invite_codes_and_theme_preferences.sql`
     - `supabase/migrations/20261208000005_competition_core_enhancements.sql`
  2. Merge the release PR from `feature/tripsplit-product-upgrade-verification` into `vercel-production` and verify in Vercel Project Settings → Deployment Protection that public production access is enabled.
- **Known Scope / Limitations:**
  - Single-currency per-trip ledger lock (multi-currency FX conversion is outside this milestone).
  - Live Vercel deployment, Supabase database execution of migrations `004`/`005`, pgTAP execution, and live external browser checks could not run directly from this VM because external origins outside GitHub are blocked (`ERR_TUNNEL_CONNECTION_FAILED`).
