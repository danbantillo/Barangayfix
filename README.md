# BarangayFix

A web app where residents of a barangay report local problems (damaged roads, broken streetlights, garbage, drainage) and barangay officials update their status. Monolithic React + Vite app on Supabase. See [docs/architecture.md](docs/architecture.md) and [API_CONTRACT.md](API_CONTRACT.md).

## Setup (fresh clone)

Requirements: [Node.js](https://nodejs.org) 20.19+ or 22.12+ (needed by Vite 8), Git.

```bash
git clone https://github.com/Caeilanlightwood77/it109_ckem1.git
cd it109_ckem1
git checkout ckem1-barangayfix
npm install
```

In Windows PowerShell, copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Already cloned? Get the latest instead (run this inside the `it109_ckem1` folder):

```bash
git switch ckem1-barangayfix
git pull
npm install
```

Populate `.env` with your project's Supabase values (Supabase → Project Settings → API) using the variable names listed in [Environment variables](#environment-variables) below.

## Run commands

```powershell
# Build and serve the production preview at http://127.0.0.1:4173
npm run dev

# Or run the Vite dev server with hot reload at http://127.0.0.1:5173
npx vite

# Production build and preview only
npm run build
npm run preview

# Lint check
npm run lint
```

Open `http://127.0.0.1:4173`, sign up (requiring a Strong password, email verification code, and clear proof document), then log in. Authenticated users can also visit `/integration-test` to verify Third-party Email OTP, REST, RPC, GraphQL, and Webhook endpoints live.

`npm run dev` builds and serves the production bundle so Vite's development modules and HMR token do not appear in Network. Use this command for demonstrations; it serves the app at `http://127.0.0.1:4173`. The browser can still inspect the bundled frontend and its public client settings; never put private keys in browser code. For actual deployment, publish the `dist` folder to a production static host.

## Environment variables

Variable names only (never commit real values; `.env` is ignored by `.gitignore` and `.env.example` holds placeholders):

**Frontend (`.env`):**
* `VITE_SUPABASE_URL`
* `VITE_SUPABASE_ANON_KEY`

**Supabase Edge Function secrets (`issue-created-webhook`):**
* `WEBHOOK_SECRET`
* `RESEND_API_KEY`
* `NOTIFY_FROM_EMAIL` (optional sender address)
* `SUPABASE_URL` (provided by Supabase Edge runtime)
* `SUPABASE_SERVICE_ROLE_KEY` (provided by Supabase Edge runtime)

Never put a service-role or third-party secret in a `VITE_*` variable. `vite.config.js` rejects known service-role or secret variables in browser builds.

### Supabase setup (once per group)

1. Create a project at https://supabase.com.
2. Keep **Confirm email** enabled in Authentication → Sign In / Providers → Email, and include `{{ .Token }}` in your **Confirm signup** (and **Magic Link**) email templates so users receive the 6-digit verification code. Use test accounts for demonstrations; never disable confirmation on a publicly reachable project.
3. In the SQL Editor, run these scripts in order:
   1. `supabase/migration/001_init.sql`
   2. `supabase/migration/002_add_user_rls.sql`
   3. `supabase/migration/003_profiles_storage.sql`
   4. `supabase/migration/005_fix_rls_and_admin.sql`
   5. `supabase/migration/006_notifications_and_updates.sql`
   6. `supabase/migration/007_mid_phase_hardening.sql`
   7. `supabase/migration/008_profile_address_reverification.sql`
   8. `supabase/migration/009_secure_staff_applications.sql`
   9. `supabase/migration/010_proof_storage_policies.sql`
   10. `supabase/migration/011_avatar_storage_policies.sql`
   11. `supabase/migration/012_security_hardening.sql`
   12. `supabase/migration/013_revoke_unapproved_access.sql`
   13. `supabase/migration/014_report_notifications_and_assignment.sql`
   14. `supabase/migration/015_get_daily_summary_rpc.sql`
4. `003-fix_safe_rerun.sql` is a repair script, not part of the normal migration sequence. `004_make_admin.sql` is a one-time operator template; replace `NULL` with a verified Auth user UUID before running it.
5. Deploy the webhook Edge Function (with its Edge Function secrets configured) and wire a Database Webhook on `issues` `INSERT` sending the `x-webhook-secret` header:
   ```powershell
   npx supabase functions deploy issue-created-webhook --no-verify-jwt
   ```
6. Populate `.env` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then run the app.

The final setup steps create the `admin_update_profile`, `admin_assign_issue`, `create_issue_notification`, and `getDailySummary` database functions, restrict profile/report operations, notify approved admins when new reports are submitted, return approved residents to review when they change their address, and support staff applications. Public sign-up offers resident registration or a staff application. Staff applicants sign in as residents while pending and remain without staff access until an administrator reviews their official proof and approves them through the verification queue; public signup metadata never grants staff or admin roles.

Migrations never assign administrator roles based on email or signup metadata. New accounts start as resident/pending; assign an administrator only after identity verification using the UUID template. Migration 012 reasserts RLS and least-privilege grants for application tables, limits profile column updates, and installs the safe signup trigger. Migration 013 revokes unapproved elevated roles, restricts report updates to status-only for assigned staff, routes assignment through an admin-only function, and forces the proof bucket to private. Confirm migrations 007–015 are applied to the live Supabase project and test resident/staff/admin authorization and proof-file access separately.

Never commit `.env` (it is in `.gitignore`). Only publishable settings belong in `VITE_*` variables; browser-visible values cannot be made secret.

### Checks

```powershell
npm run lint
npm run build
```

## Who did what

| Member name | GitHub username | Part | PR number |
|---|---|---|---|
| Anthony Adlawon | daijoubu-desuka | A – App skeleton | #3 |
| Anthony Adlawon | daijoubu-desuka | B – Supabase and login | #4 |
| Bantillo Daniel | danbantillo | C – Database | #12 |
| Bantillo Daniel | danbantillo | D – Screens (placeholder pages + navigation) | #11 |
| Franz Jedd M. Abejay | FranzJedd-Abejay | E – Architecture docs | #1 |
