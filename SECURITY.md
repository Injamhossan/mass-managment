# Security Policy

## Supported Versions

Only the latest deployment on the `main` branch receives active security updates.

## Reporting a Vulnerability

If you discover a security issue in **MessMate**, please **do not** open a public GitHub issue.
Instead, contact the repository maintainer privately with:

1. A clear description of the vulnerability and potential impact.
2. Steps to reproduce (URL, request payload, or affected component).
3. Any suggested remediation if known.

We will acknowledge reports within **48 hours** and aim to release a patch promptly.

---

## Implemented Security Controls

| Control | Implementation |
| --- | --- |
| **Authentication** | Supabase Auth (GoTrue) with server-verified `getUser()` in `src/proxy.ts`, Server Components, Server Actions, and Route Handlers. |
| **RBAC & Least Privilege** | Multi-layer enforcement (UI + Server Actions + PostgreSQL RLS + `SECURITY DEFINER` RPCs) with Last-Admin protection and DB column-level `REVOKE SELECT` on `houses.invite_code`. |
| **Rate Limiting & Anti-Abuse** | Sliding-window rate limiting on login, registration, password change, invite-code joining, CSV/JSON exports, and webhooks. |
| **Input & File Validation** | Strict Zod v4 schemas (UUID, range, real calendar date checks), CSV formula-injection neutralization, allowlisted receipt types (`jpg`, `png`, `webp`, `pdf` ≤ 5 MB) with house-scoped path checks, and open-redirect allowlist. |
| **Safe Error Handling** | Server-side diagnostic logging with generic client-facing errors (`handleSafeError`) and hardened `src/app/error.tsx` boundary. |
| **Secure Headers & Transport** | Strict `Content-Security-Policy`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `httpOnly`/`secure`/`sameSite: lax` cookies, and `poweredByHeader: false`. |
| **Audit Logging** | Automatic PostgreSQL `audit_logs` triggers recording sensitive changes, role updates, and period close/reopen reasons. |
| **Dependency Hygiene** | Automated weekly Dependabot alerts/PRs (`.github/dependabot.yml`). |

---

## Operational & Backup Checklist (Maintainer)

- **Supabase Backups**: Enable daily automated database backups (and Point-in-Time Recovery on Pro plans) in Supabase Dashboard → Database → Backups; test restoration periodically in a staging project.
- **MFA**: Enable TOTP Multi-Factor Authentication in Supabase Auth settings for House Admin accounts.
- **Secrets Rotation**: Never store `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, or `POSTGRES_URL` in `NEXT_PUBLIC_*` variables. Rotate `MESSMATE_WEBHOOK_SECRET` and DB credentials immediately if exposure is suspected.
- **Incident Response**: (1) Rotate compromised credentials/keys, (2) Inspect `audit_logs` and Supabase Auth/Postgres logs, (3) Revoke active user sessions if needed, (4) Patch & deploy via Vercel, (5) Notify affected house members.
