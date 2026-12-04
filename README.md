<div align="center">
  <img src="./public/masslogo.png" alt="Hishably Logo" width="96" height="96" />

  <h1>Hishably</h1>
  <p><strong>Less Hassle. More Balance. — Smart Bachelor Meal &amp; Mess Management SaaS Platform (Bangladesh)</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19.3-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5_Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Supabase-Postgres_%2B_RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Accounting-Decimal.js-111827?style=flat-square" alt="Decimal.js" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0071E3?style=flat-square" alt="MIT License" /></a>
  </p>

  <p>
    Track daily meals, bazar receipts, bKash/Nagad/Rocket deposits, and automated monthly settlements down to the exact paisa — built for Bangladesh bachelor messes with an Apple-inspired UI, multi-role RBAC, and a Website Owner Super Admin Control Center.
  </p>

  <p>
    <a href="#-features">Features</a> •
    <a href="#-public-pages--user-flows">Routes</a> •
    <a href="#-role-permissions">Roles</a> •
    <a href="#-accounting-engine">Accounting</a> •
    <a href="#-security-architecture">Security</a> •
    <a href="#-architecture">Architecture</a> •
    <a href="#-quick-start">Quick Start</a> •
    <a href="#-scripts">Scripts</a>
  </p>
</div>

---

## ✨ Features

| Area | Highlights |
| --- | --- |
| **🍽️ Daily Meal Tracking** | Log Breakfast, Lunch, and Dinner (`0`, `0.5`, `1`, `1.5`, `2`) with touch-friendly mobile controls, weekly matrix, monthly summary, interactive calendar view, and entry history. |
| **🛒 Bazar & Shared Bills** | Separate **Meal-Eligible Bazar** from **Shared Utilities** (Gas, Water, Electricity, Internet, Cleaning, Cook) and track **Purchased By** separately from **Payment Source** (`Common Fund` vs `Personal Out-of-Pocket`). |
| **💳 Bangladesh Payments & Receipts** | Built for BDT (`৳`) with **Cash, bKash, Nagad, Rocket, Bank Transfer, and Other**, TrxID fields, and server-verified receipt/screenshot uploads (`JPG`, `PNG`, `WebP`, `GIF`, `HEIC`, `PDF` ≤ 8 MB) for **both** Expenses and Collections via private 5-minute signed URLs. |
| **🧮 Automated Settlements** | 28-digit `Decimal.js` engine with Largest-Remainder (Hamilton) cent reconciliation, zero-meal `"Not Available"` guard, month close/reopen locks, and payment settlement tracking. |
| **🧾 A–Z Member PDF Receipts & CSV** | Apple/Stripe-style **Individual Member A–Z PDF Receipt**, full house Monthly Financial Statement PDF, and formula-safe CSV exports (`/api/reports/export`). |
| **🛡️ Owner Super Admin Console** | Dedicated `/super-admin` control center for Website Owners: global maintenance mode, live announcement banner, global & per-user/per-house feature switches, user suspension, house plan overrides, invite rotation, closed-period rescue, and internal Platform + House Audit Logs with JSON diffs. |
| **📱 Apple-Inspired UI & Performance** | Cohesive Apple HIG design across public storefront, auth (with password show/hide toggles), onboarding, dashboard, and owner console — self-hosted variable `DM Sans`, frosted `.material-bar` chrome, light & true-black dark mode, Radix `ConfirmDialog` (zero native `window.confirm`), theme-aware Sonner toasts, parallelized queries, and lazy-loaded `jsPDF`. |

---

## 🌐 Public Pages & User Flows

| Route | Purpose |
| --- | --- |
| `/` | Public SaaS landing page for guests; signed-in users automatically route to `/dashboard`, `/super-admin`, or `/onboarding`. |
| `/overview` | Interactive workspace tour with live **House Admin vs Roommate** perspective switcher and chapter rail. |
| `/accounting-engine` | Obsidian technical overview with a **live in-browser `Decimal.js` settlement calculator** running the production accounting engine + RLS tech specs. |
| `/pricing` | Transparent BDT SaaS tiers (**Starter Free ৳0**, **Pro Mess ৳299/mo**, **Hostel ৳799/mo**) with monthly/yearly toggle and feature comparison. |
| `/faq` | Apple Support-style knowledge base with instant search and category filters. |
| `/login` & `/register` | Auth pages with show/hide password eye toggles, rate limiting, and open-redirect protection. |
| `/onboarding` | Setup Assistant to create a new house as Admin or join an existing house via invite code. |
| `/dashboard`, `/meals`, `/expenses`, `/collections`, `/accounting`, `/members`, `/reports`, `/history`, `/settings` | Authenticated house workspace inside `AppShell`. |
| `/super-admin` | Isolated Website Owner / Super Admin Control Center (strictly hidden from regular users and house admins). |

---

## 🔐 Role Permissions

Enforced across **four layers**: UI, Next.js Proxy (`src/proxy.ts`), Server Actions / Route Handlers (`getActiveAuthHouseContext`), and PostgreSQL Row Level Security (RLS).

| Capability | Website Owner / Super Admin | House Admin / Co-Admin | Normal Member |
| --- | :---: | :---: | :---: |
| Control site maintenance mode, announcements & global feature switches | ✅ | ❌ | ❌ |
| Manage all users, suspensions, per-user permissions & house plans (`/super-admin`) | ✅ | ❌ | ❌ |
| Inspect internal Platform & House Audit Logs with JSON diffs | ✅ | ❌ | ❌ |
| View house dashboard, meals, expenses, collections & reports | Optional (if in a house) | ✅ | ✅ |
| Log & edit own daily meals | Optional | ✅ | ✅ |
| Submit bazar expenses & deposits with receipt proofs | Optional | ✅ (Auto-approved) | ✅ (Pending Admin approval) |
| Download individual A–Z PDF Receipt & CSV Statement | Optional | ✅ | ✅ |
| View & regenerate House Invite Code | ✅ (Owner Rescue) | ✅ | ❌ (DB column revoked) |
| Approve / reject expenses & collections | Optional | ✅ | ❌ |
| Manage house members, grant/revoke Co-Admin & transfer Admin | ✅ (Owner Rescue) | ✅ | ❌ |
| Close / reopen monthly periods | ✅ (Owner Rescue) | ✅ | ❌ |

> **Safety Guarantees:** Last-Admin protection (`set_member_role`, `transfer_house_admin`) prevents a house from losing its final active admin; Last-Owner protection in `/super-admin` prevents removing the last active Website Owner; Super Admins always bypass maintenance mode and suspensions.

---

## 🧮 Accounting Engine

All financial calculations run on 28-digit [`Decimal.js`](./src/lib/calculations/accounting-engine.ts) — never native JavaScript floating-point math.

```text
Monthly Meal Rate   = Approved Meal-Eligible Expenses ÷ Total Monthly Meals
                      ("Not Available" when Total Monthly Meals = 0)

Member Total Cost   = (Member Meals × Monthly Meal Rate) + Allocated Shared Utilities
Member Credits      = Approved Cash Deposits + Approved Personal Out-of-Pocket Bazar
Member Net Balance  = Member Credits − Member Total Cost
                      (+ Will Receive  |  − Need to Pay  |  0.00 Settled)

Double-Entry Check  = Remaining Common Fund + Total Receivables
                      + Unallocated Meal Expenses − Total Payables  ===  0.00
```

- **Zero Double-Counting:** Expenses paid from the **Common House Fund** reduce house cash without inflating the purchaser's personal credit.
- **Exact Cent Reconciliation:** Largest-Remainder (Hamilton) apportionment guarantees indivisible splits (e.g., `৳10,000 ÷ 3`) reconcile to `0.00`.
- **Verified by Tests:** Run `pnpm test` and `pnpm test:accounting` to validate zero-meal guards, common-fund separation, and exact cent reconciliation.

---

## 🛡️ Security Architecture

See [`SECURITY.md`](./SECURITY.md) for the full security policy. Key implemented controls:

- **PostgreSQL RLS (15 Tables):** Enabled across all 10 house tables (`001`–`006`) and all 5 platform control tables (`007`) with `SECURITY DEFINER` helpers (`is_house_member`, `is_house_admin`, `is_platform_admin`, `is_platform_owner`).
- **Column-Level & Trigger Hardening:** `REVOKE SELECT (invite_code)` on `houses` for normal members; cross-house IDOR FK triggers; closed-period read-only mutation locks.
- **Private Receipt Storage:** House-scoped private `receipts` bucket with server-side MIME/extension validation, path-traversal protection, and 5-minute signed preview URLs.
- **API & Server Action Hardening:**
  - Every mutating Server Action and `/api/reports/export` enforces maintenance mode, user suspension, and paused-house guards via `getActiveAuthHouseContext()`.
  - `src/proxy.ts` blocks cross-origin state-changing `/api/*` requests (`Origin` CSRF guard) and skips auth session round-trips on secret-authenticated webhooks.
  - `/api/webhooks/supabase` enforces a ≥32-char secret compared via SHA-256 `timingSafeEqual`, a 10-failure/10-minute brute-force lockout, strict `application/json`, and a 64 KB streamed body cap.
  - `/api/reports/export` enforces per-IP + per-user rate limits, Fetch Metadata cross-site `fetch()` blocking, and CSV formula-injection neutralization (`=`, `+`, `-`, `@`).
  - Strict response headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `COOP`, `CORP`, `no-store` & `noindex` on `/api/*`, `poweredByHeader: false`).

---

## 🗂️ Architecture

```text
mass-managment/
├── public/
│   └── masslogo.png                    # Official Hishably squircle logo
├── src/
│   ├── app/
│   │   ├── page.tsx                    # Public landing (or smart redirect for signed-in users)
│   │   ├── overview/                   # /overview (Interactive Workspace Tour)
│   │   ├── accounting-engine/          # /accounting-engine (Live Decimal.js Calculator)
│   │   ├── pricing/                    # /pricing (BDT SaaS Plans)
│   │   ├── faq/                        # /faq (Instant-Search Knowledge Base)
│   │   ├── (auth)/                     # /login, /register
│   │   ├── onboarding/                 # Create House / Join via Invite Code
│   │   ├── (dashboard)/                # /dashboard, /meals, /expenses, /collections,
│   │   │                               # /accounting, /members, /reports, /history, /settings
│   │   ├── super-admin/                # /super-admin (Owner Control Center)
│   │   ├── api/                        # /api/reports/export, /api/webhooks/supabase
│   │   └── fonts/                      # Self-hosted DM Sans variable font (.woff2)
│   ├── actions/                        # Server Actions (auth, house, member, meal, expense,
│   │                                   # collection, accounting, receipt, platform-admin)
│   ├── components/
│   │   ├── layout/                     # AppShell (Sidebar, Mobile Drawer, Bottom Nav)
│   │   ├── shared/                     # BrandLogo, PageHeader, StatCard, ConfirmDialog,
│   │   │                               # ReceiptUpload, PlatformAnnouncementBar, PlatformBlockedScreen
│   │   ├── charts/                     # Apple HIG Recharts visualizations
│   │   └── ui/                         # Radix primitives, Spinner, AppToaster (Sonner)
│   ├── features/                       # Feature views (marketing, auth, dashboard, meals,
│   │                                   # expenses, collections, accounting, reports, members,
│   │                                   # monthly-periods, settings, super-admin)
│   ├── lib/
│   │   ├── calculations/               # Decimal.js accounting engine
│   │   ├── data/                       # Parallelized & cached Supabase server queries
│   │   ├── exports/                    # Lazy jsPDF receipts/reports + safe CSV builder
│   │   ├── platform/                   # Super Admin guards, access evaluators & queries
│   │   ├── saas/                       # BDT plan catalog & pricing helpers
│   │   ├── security/                   # api.ts, errors.ts, rate-limit.ts, redirect.ts
│   │   ├── supabase/                   # client, server, admin (server-only), middleware
│   │   └── validations/                # Zod v4 schemas
│   └── proxy.ts                        # Next.js 16 Proxy (CSRF origin guard + session refresh)
├── supabase/
│   └── migrations/                     # 001 → 007 ordered incremental SQL migrations
└── tests/                              # 9 Jest test suites (55 tests) + accounting-engine.test.mjs
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** `20+` and **pnpm** `10+`
- A [Supabase](https://supabase.com) project (or Vercel + Supabase integration)

### 1. Clone & Install

```bash
git clone https://github.com/Injamhossan/mass-managment.git
cd mass-managment
pnpm install
```

### 2. Apply Database Migrations to Supabase

Open **SQL Editor** in your Supabase Dashboard and run the numbered migrations in `supabase/migrations/` in order:

| Order | File | Purpose |
| :---: | --- | --- |
| 1 | `001_schema.sql` | 10 core house tables, constraints & indexes (default currency: BDT `৳`) |
| 2 | `002_rls_and_rpcs.sql` | `SECURITY DEFINER` helpers, RLS policies & transactional RPCs |
| 3 | `003_triggers_and_storage.sql` | Auth sync, period/approval guards, `audit_logs` triggers & private `receipts` bucket |
| 4 | `004_admin_role_delegation.sql` | Co-Admin delegation (`set_member_role`, `transfer_house_admin`) & Last-Admin protection |
| 5 | `005_security_hardening.sql` | `invite_code` column privilege lock, `get_house_invite_code()` RPC & cross-house IDOR guards |
| 6 | `006_bangladesh_payments_and_receipts.sql` | Bangladeshi payment methods (`bkash`, `nagad`, `rocket`, `bank`, `cash`, `other`), `collections.receipt_url` & storage policies |
| 7 | `007_super_admin_platform.sql` | 5 platform tables (`platform_admins`, `platform_settings`, `user_account_controls`, `house_platform_controls`, `platform_audit_logs`), RLS & grandfathered house backfill |

### 3. Configure Environment Variables

Create `.env.local` (gitignored via `.env*`):

```env
# Public (safe for browser)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
# Supports either NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-public-key

# Server-Only Secrets (NEVER prefix with NEXT_PUBLIC_)
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
MESSMATE_WEBHOOK_SECRET=your-32-plus-char-random-secret
PLATFORM_OWNER_EMAILS=owner@example.com
```

> ⚠️ **Never** commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, or `MESSMATE_WEBHOOK_SECRET` in `NEXT_PUBLIC_*` variables.

### 4. Start Developing

```bash
pnpm dev
```

Visit [http://localhost:3000](http://localhost:3000):
- Register a regular account and create or join a house via `/onboarding`.
- Sign in with an account listed in `public.platform_admins` (or `PLATFORM_OWNER_EMAILS`) to open the **Owner Control Center** at `/super-admin`.

---

## 📦 Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start Next.js 16 Turbopack dev server |
| `pnpm build` | Build production bundle (self-hosted DM Sans, zero external font requests) |
| `pnpm start` | Start production server |
| `pnpm typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `pnpm lint` | Run ESLint across the repository |
| `pnpm test` | Run full Jest suite (9 suites, 55 tests) |
| `pnpm test:watch` | Run Jest in watch mode |
| `pnpm test:accounting` | Run standalone `Decimal.js` accounting engine verification |

---

## ☁️ Deploying to Vercel

1. Push this repository to GitHub and import it in [Vercel](https://vercel.com).
2. Connect the **Supabase Integration** (or configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `MESSMATE_WEBHOOK_SECRET` in Vercel Environment Variables).
3. Ensure migrations `001`–`007` are applied to your Supabase project and your owner email is active in `public.platform_admins` (or set `PLATFORM_OWNER_EMAILS`).
4. Deploy — builds work cleanly with zero external font fetches.

---

## 📄 License

Licensed under the [MIT License](./LICENSE) — Copyright © 2026 [Injamhossan](https://github.com/Injamhossan).
