# BarangayFix Mid-Phase Readiness Assessment

**Review date:** 2026-12-17  
**Recommendation:** The repository contains the service-layer and integration code described below. A successful build does not verify that the target Supabase project has the migrations, secrets, functions, or webhook trigger configured.

## Current code evidence

| Area | Repository evidence |
|---|---|
| Services layer | `src/services/` organizes Auth, admin, issues, integrations, notifications, profiles, staff, and Storage calls around the shared client in `src/lib/supabase.js`. |
| REST usage | `src/pages/IntegrationTest.jsx` sends an authenticated GET to Supabase PostgREST at `/rest/v1/issues`. Normal service queries also use PostgREST through Supabase JS. This is not a custom team-owned REST API; no GraphQL implementation is present in `src/`. |
| RPC | The integration page POSTs to `/rest/v1/rpc/getDailySummary`. Service modules also invoke database RPCs, including `admin_update_profile`, `admin_assign_issue`, `create_issue_notification`, and `update_issue_status`. |
| Third-party email | `send-test-email` verifies the caller's JWT and sends a Resend test email only to that user's email address. Migration 025 reserves a persistent one-per-60-second cooldown in PostgreSQL, shared across Edge Function instances. |
| Daily summary RPC | Migration 025 restricts `getDailySummary` to approved administrators; staff and residents are denied by the database function. Live role tests remain outstanding. |
| Issue webhook | `issue-created-webhook` requires `x-webhook-secret`, loads approved staff/admin email recipients with the service-role client, and sends email through Resend. Its Resend requests have an eight-second timeout and up to two retries for network errors or 5xx responses. |
| Webhook test | `test-webhook` verifies the caller's JWT and official role, calls `issue-created-webhook` server-side using `WEBHOOK_SECRET`, and returns downstream status/body details with the secret redacted. The Integration Test page warns that this can send real emails and requires confirmation. |
| CRUD smoke test | The admin-only Integration Test writes a uniquely named issue, reads and updates it, and performs a user-scoped cleanup. The insert trigger may send email, so it requires explicit confirmation and should only be used in a test project. |
| Database webhook setup | `supabase/setup/issue_webhook.sql` defines an `issues` INSERT trigger that calls the webhook through `pg_net`. Its project URL and secret placeholders must be replaced before the SQL is run. |
| Notification refresh | `NotificationBell` polls through `src/services/notifications.js` every three seconds; no Realtime subscription is implemented in the source. |
| Report editing/deletion | The issues service and My Reports UI support editing a user's own pending report fields and deleting the user's own report. Migration 020 adds owner-only deletion of plain comments and notifications; status history is excluded by `status_change IS NULL`. |

The Integration Test page uses `src/services/integrations.js` to make authenticated PostgREST GET/POST/PATCH/DELETE and Edge Function requests. It displays redacted request headers, response details, timestamps, and durations. These are implemented code paths, not evidence that deployed integrations are currently configured or reachable.

## Before presenting against a live project

1. Apply the migrations in the order documented in [`README.md`](../README.md), including migrations 016–025. The 003 repair script is conditional; 004 is a one-time operator template.
2. Deploy `issue-created-webhook` with JWT verification disabled (it authenticates the database webhook using its secret); deploy `send-test-email` and `test-webhook` with JWT verification enabled.
3. Configure the required Edge Function secret names `RESEND_API_KEY` and `WEBHOOK_SECRET`; Supabase provides its runtime variables. Keep secret values out of the repository and browser bundle.
4. Replace placeholders in `supabase/setup/issue_webhook.sql` and run it in the target project's SQL Editor. Verify the trigger with a test issue and an authorized official account; this flow can send real emails.
5. Test resident and official accounts against the live policies, RPCs, storage rules, and email delivery. Source migrations alone do not prove the live project is using them.
6. Confirm with the instructor whether direct Supabase PostgREST usage satisfies the rubric's REST requirement. Do not describe it as a custom REST API or claim a GraphQL API.

## Local checks

- `npm run lint` passed with no reported problems.
- `npm run build` passed with Vite 8.4.4; generated JavaScript was 259.76 kB (82.78 kB gzip), with no large-chunk warning.
- `npm audit` reported 0 vulnerabilities.
- A critical Vite advisory in the original lockfile was fixed using `npm audit fix` within the declared version range.
- A clean clone with the current worktree overlaid passed `npm ci`, lint, and build.
- These checks cover the local source build only, not the live Supabase project or Resend delivery.
