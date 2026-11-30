# MessMate – Smart Bachelor Meal Manager

A production-ready, full-stack **Bachelor Mess Management System** built with **Next.js 16 (App Router)**, **TypeScript (strict mode)**, **Tailwind CSS**, **shadcn/ui (Radix UI)**, **Recharts**, **Decimal.js**, and **Supabase (PostgreSQL + Auth + Storage + Row Level Security)**.

## Key Features

- **Role-Based Access Control (Database + Server Action enforced)**
  - **Main Admin (House Manager)**: Strictly one primary admin per house (enforced by partial unique index). Manages house config, members, login assignments, monthly periods, approvals/rejections, month closing/reopening, and immutable audit logs.
  - **Normal Members**: Full read transparency across the entire house dashboard, meals, expenses, collections, and settlements. Can log/edit their own meals, submit grocery expenses (with receipts) and payments for admin approval, and inspect personal statements.
- **Automatic Decimal.js Accounting Engine**
  - `Monthly Meal Rate = Approved Meal-Eligible Expenses ÷ Total Monthly Meals` (`"Not Available"` when total meals = 0).
  - Separates **Meal-Eligible Bazar** from **Shared Utilities** (Water, Electricity, Internet, Cleaning) allocated via configurable policy (`Equal Split` or `Proportional to Meals`).
  - Separates **Purchased By** from **Payment Source** (`Common House Fund` vs `Personal Out-of-Pocket`) — guaranteeing common-fund purchases are never double-counted as personal credit.
  - Largest-Remainder cent reconciliation guarantees the double-entry identity:
    `Remaining Common Fund Cash + Member Receivables = Member Payables` with `0.00` discrepancy.
- **Monthly Accounting Periods & Historical Archive**
  - Auto-creates the current calendar month period without ever modifying or deleting past months.
  - Closing a month snapshots final `settlement_records` and locks records read-only for members.
  - Reopening a closed month requires an admin reason permanently recorded in `audit_logs`.
- **Financial Reports & Exports**
  - Multi-section **PDF Statement** export (`jsPDF` + `jspdf-autotable`).
  - Client & server-side authenticated **CSV** exports (`/api/reports/export`).
  - Month-over-month comparison and multi-month trend charts.

---

## Quick Start

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Supabase Database

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard.
3. Paste and run [`supabase/schema_all_in_one.sql`](./supabase/schema_all_in_one.sql) (or run the 3 numbered migration files inside `supabase/migrations/` in order: `001_schema.sql`, `002_rls_and_rpcs.sql`, `003_triggers_and_storage.sql`).
   - This creates all 10 normalized tables, constraints, indexes, Row Level Security policies, transactional RPCs, automatic audit triggers, and the private `receipts` storage bucket.

### 3. Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase URL and **Anon (Public)** key:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-public-key
MESSMATE_WEBHOOK_SECRET=your-optional-webhook-secret
```

> **Security Note:** Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser/public environment variables.

### 4. Run Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000), register your first account, and create your house (you automatically become the House Admin with all 11 expense categories and the current monthly period initialized). Share your house's **Invite Code** with roommates so they can sign up and join.

---

## Scripts

- `pnpm dev` — Run Next.js dev server
- `pnpm build` — Build production bundle
- `pnpm typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `pnpm lint` — ESLint check
- `pnpm test:accounting` — Run accounting engine unit tests
