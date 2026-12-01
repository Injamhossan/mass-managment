<div align="center">
  <img src="./public/masslogo.png" alt="MessMate Logo" width="96" height="96" />

  <h1>MessMate</h1>
  <p><strong>Smart Bachelor Meal &amp; Mess Management System</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5_Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Supabase-Postgres_%2B_RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Accounting-Decimal.js-111827?style=flat-square" alt="Decimal.js" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0071E3?style=flat-square" alt="MIT License" /></a>
  </p>

  <p>
    Track daily meals, bazar expenses, money collections, and automated monthly settlements with zero floating-point drift — designed with an Apple-inspired, mobile-first interface.
  </p>

  <p>
    <a href="#-features">Features</a> •
    <a href="#-role-permissions">Roles</a> •
    <a href="#-accounting-engine">Accounting</a> •
    <a href="#-architecture">Architecture</a> •
    <a href="#-quick-start">Quick Start</a> •
    <a href="#-scripts">Scripts</a>
  </p>
</div>

---

## ✨ Features

| Area | Highlights |
| --- | --- |
| **🍽️ Daily Meal Tracking** | Log Breakfast, Lunch, and Dinner (`0`, `0.5`, `1`, `1.5`, `2`) with touch-friendly mobile cards, weekly overview, interactive monthly calendar, and filterable entry history. |
| **🛒 Bazar & Shared Bills** | Separate **Meal-Eligible Bazar** from **Shared Utilities** (Water, Electricity, Internet, Cleaning) and distinguish **Purchased By** vs **Payment Source** (`Common Fund` vs `Personal Money`). |
| **💰 Money Collections** | Track deposits (Cash, bKash, Nagad, Bank, Rocket), receipt attachments, pending approval queues, and real-time member balances. |
| **🧮 Automated Settlements** | Cent-accurate `Decimal.js` engine with Largest-Remainder reconciliation, month closing/reopening with audit trail, and payment settlement tracking. |
| **🧾 A–Z Member Receipts** | 1-click **Individual Member PDF Receipt** & **CSV Statement** (daily meals, meal rate, shared bills, deposits, personal bazar, and final Pay/Receive verdict) plus full house Monthly PDF & API CSV exports. |
| **📱 Apple-Style Responsive UI** | Built for 320px phones to wide desktops — translucent `backdrop-filter` chrome, SF Pro typography scale, light & true-black dark mode, theme-aware Sonner toasts, and pure-CSS iOS 12-tick loader. |
| **⚡ Fast Route Loading** | Parallelized Supabase queries, per-request `cache()` deduplication, instant `<Link>` pending feedback, and lazy-loaded `jsPDF` bundles. |

---

## 🔐 Role Permissions

Enforced at **four layers**: UI, Next.js Proxy (`src/proxy.ts`), Server Actions / Route Handlers, and PostgreSQL Row Level Security (RLS).

| Capability | House Admin / Co-Admin | Normal Member |
| --- | :---: | :---: |
| View house dashboard, meals, expenses, collections & reports | ✅ | ✅ |
| Log & edit own daily meals | ✅ | ✅ |
| Submit bazar expenses & money deposits (pending approval) | ✅ (Auto-approved) | ✅ (Requires Admin approval) |
| Download individual A–Z PDF Receipt & CSV Statement | ✅ (Any member) | ✅ (Full transparency) |
| View & share House Invite Code | ✅ | ❌ (Blocked at DB column level) |
| Approve / reject expenses & collections | ✅ | ❌ |
| Manage members, grant/revoke Co-Admin & transfer Admin | ✅ | ❌ |
| Close / reopen monthly periods & view Audit Logs | ✅ | ❌ |

> **Last-Admin Protection:** Database RPCs (`set_member_role`, `transfer_house_admin`) guarantee a house always keeps at least one active admin.

---

## 🧮 Accounting Engine

All financial math runs on [`Decimal.js`](./src/lib/calculations/accounting-engine.ts) — never native floating-point arithmetic.

```text
Monthly Meal Rate   = Approved Meal-Eligible Expenses ÷ Total Monthly Meals
                      ("Not Available" when Total Monthly Meals = 0)

Member Total Cost   = (Member Meals × Monthly Meal Rate) + Allocated Shared Utilities
Member Credits      = Approved Cash Deposits + Approved Personal Out-of-Pocket Bazar
Member Net Balance  = Member Credits − Member Total Cost
                      (+ Receivable from House  |  − Payable to House)

Double-Entry Check  = Remaining Common Fund + Total Receivables
                      + Unallocated Meal Expenses − Total Payables  ===  0.00
```

- **Zero Double-Counting:** Expenses paid from the **Common House Fund** reduce the house fund without inflating the buyer's personal credit.
- **Verified by Tests:** Run `pnpm test:accounting` to verify zero-meal guards, common-fund separation, and cent-level reconciliation.

---

## 🛡️ Security Architecture

- **Row Level Security (RLS)** enabled on all 10 PostgreSQL tables with `SECURITY DEFINER` membership helpers.
- **Column-Level Privilege Hardening (`005_security_hardening.sql`)**: `REVOKE SELECT (invite_code)` on `houses` for authenticated users; invite codes are served exclusively through the admin-verified `get_house_invite_code()` RPC.
- **Cross-House IDOR Guards**: Database triggers verify that referenced members, categories, and periods belong to the same house.
- **Application Hardening**: `httpOnly` period cookies, strict open-redirect allowlist on login, CSV formula-injection neutralization (`=`, `+`, `-`, `@`), timing-safe webhook secret validation, and strict HTTP security headers (`HSTS`, `X-Frame-Options: DENY`, `nosniff`, `Permissions-Policy`).

---

## 🗂️ Architecture

```text
mass-managment/
├── public/
│   └── masslogo.png                  # Official MessMate squircle logo
├── src/
│   ├── app/
│   │   ├── (auth)/                   # /login, /register
│   │   ├── (dashboard)/              # /dashboard, /meals, /expenses, /collections,
│   │   │                             # /accounting, /members, /reports, /history, /settings
│   │   ├── api/                      # /api/reports/export, /api/webhooks/supabase
│   │   ├── onboarding/               # Create House / Join via Invite Code
│   │   ├── icon.png & apple-icon.png # Browser favicon & iOS touch icon
│   │   └── layout.tsx                # Root layout + ThemeProvider + AppToaster
│   ├── actions/                      # Server Actions (auth, house, member, meal, expense, collection, accounting)
│   ├── components/
│   │   ├── layout/                   # AppShell (Sidebar, Mobile Drawer, Bottom Nav)
│   │   ├── shared/                   # BrandLogo, PageHeader, PageLoader, StatCard, StatusBadge
│   │   ├── charts/                   # Recharts financial visualizations
│   │   └── ui/                       # Apple-styled Radix primitives, Spinner, AppToaster
│   ├── features/                     # Feature modules per route
│   ├── lib/
│   │   ├── calculations/             # Decimal.js accounting engine
│   │   ├── data/                     # Parallelized & cached Supabase server queries
│   │   ├── exports/                  # Lazy jsPDF receipts/reports + safe CSV builder
│   │   ├── supabase/                 # SSR client, server client, middleware helper
│   │   └── validations/              # Zod v4 schemas
│   └── proxy.ts                      # Next.js 16 Proxy session refresh & route guard
├── supabase/
│   ├── migrations/                   # 001 → 005 ordered SQL migrations
│   ├── schema_all_in_one.sql         # Combined base schema
│   ├── setup_everything.sql          # Full schema + default admin bootstrap
│   └── create_admin.sql              # Admin account helper
└── tests/
    └── accounting-engine.test.mjs    # Accounting unit tests
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** `20+` and **pnpm** `10+`
- A free [Supabase](https://supabase.com) project (or Vercel + Supabase integration)

### 1. Clone & Install

```bash
git clone https://github.com/Injamhossan/mass-managment.git
cd mass-managment
pnpm install
```

### 2. Push Database Schema to Supabase

Open **SQL Editor** in your Supabase Dashboard and run the numbered migrations in `supabase/migrations/` in order:

| Order | File | Purpose |
| :---: | --- | --- |
| 1 | `001_schema.sql` | 10 normalized tables, constraints & indexes (default currency: BDT `৳`) |
| 2 | `002_rls_and_rpcs.sql` | `SECURITY DEFINER` helpers, RLS policies & transactional RPCs |
| 3 | `003_triggers_and_storage.sql` | Auth sync, period/approval guards, `audit_logs` triggers & private `receipts` bucket |
| 4 | `004_admin_role_delegation.sql` | Co-Admin delegation (`set_member_role`, `transfer_house_admin`) & Last-Admin protection |
| 5 | `005_security_hardening.sql` | `invite_code` column privilege lock, `get_house_invite_code()` RPC & cross-house IDOR guards |

<details>
<summary>Alternative: One-shot SQL files</summary>

- [`supabase/schema_all_in_one.sql`](./supabase/schema_all_in_one.sql) — base schema + RLS + triggers.
- [`supabase/setup_everything.sql`](./supabase/setup_everything.sql) — base schema + starter admin user.
- Make sure `004_admin_role_delegation.sql` and `005_security_hardening.sql` are also applied for full role delegation and security hardening.

</details>

### 3. Configure Environment Variables

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
# Supports either NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (Vercel integration) or NEXT_PUBLIC_SUPABASE_ANON_KEY
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-public-key
MESSMATE_WEBHOOK_SECRET=your-optional-webhook-secret
```

> ⚠️ **Never** place `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` in `NEXT_PUBLIC_*` variables.

### 4. Start Developing

```bash
pnpm dev
```

Visit [http://localhost:3000](http://localhost:3000), register your account, and create your house. You automatically become the **House Admin** with default expense categories and the current monthly period ready to go.

---

## 📦 Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start Next.js 16 Turbopack dev server |
| `pnpm build` | Build production bundle (offline-safe system font stack) |
| `pnpm start` | Start production server |
| `pnpm typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `pnpm lint` | Run ESLint across `src/` |
| `pnpm test` | Run full Jest test suite |
| `pnpm test:accounting` | Run `Decimal.js` accounting engine unit tests |

---

## ☁️ Deploying to Vercel

1. Push this repository to GitHub and import it in [Vercel](https://vercel.com).
2. Connect the **Supabase Integration** (or manually add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
3. Deploy — `next build` requires zero external font downloads and works cleanly on Vercel out of the box.

---

## 📄 License

Licensed under the [MIT License](./LICENSE) — Copyright © 2026 [Injamhossan](https://github.com/Injamhossan).
