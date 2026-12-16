# BarangayFix Architecture

**Architecture:** Monolithic web application with Supabase-managed backend services
**Stack:** React, Vite, Supabase Auth, PostgREST/PostgreSQL, Storage, and Edge Functions

## System overview

BarangayFix has one browser frontend. UI modules use domain functions in `src/services/`; those modules share `src/lib/supabase.js` for Auth, PostgREST, Storage, and Edge Function calls. PostgreSQL row-level security is responsible for data authorization; hiding a page or control in React is not an authorization boundary. `NotificationBell` refreshes with polling; the source has no Supabase Realtime subscription. `AuthGate` renders the Integration Test route only for approved staff and administrators.

`IntegrationTest.jsx` uses `src/services/integrations.js` for authenticated PostgREST, RPC, and Edge Function requests. The shared request helper reports the request with credential headers redacted, HTTP status/body, timestamps, duration, and network errors. The admin-only CRUD smoke test performs a temporary issue create/read/update/delete and attempts cleanup even when an intermediate request fails.

```mermaid
flowchart LR
    Browser["Browser UI"]
    AuthGate["AuthGate"]
    Screens["Resident, staff, admin screens"]
    IntegrationTest["IntegrationTest"]
    Services["src/services/*"]
    Client["Shared Supabase client"]
    Auth["Supabase Auth"]
    PostgREST["Supabase PostgREST"]
    Database[("PostgreSQL<br/>RLS and RPC functions")]
    Storage["Supabase Storage"]
    TestWebhook["test-webhook<br/>JWT + official check"]
    IssueWebhook["issue-created-webhook<br/>shared-secret check"]
    EmailTest["send-test-email"]
    Trigger["issues INSERT trigger<br/>supabase/setup/issue_webhook.sql"]
    PgNet["pg_net"]
    Resend["Resend Email API"]

    Browser --> AuthGate
    AuthGate --> Auth
    AuthGate --> Screens
    AuthGate --> IntegrationTest
    Screens --> Services
    IntegrationTest --> Services
    Services --> Client
    Client --> Auth
    Client --> PostgREST
    PostgREST --> Database
    Client --> Storage
    Services -. "GET / POST / PATCH / DELETE" .-> PostgREST
    Services --> EmailTest
    Services --> TestWebhook
    TestWebhook --> PostgREST
    TestWebhook --> IssueWebhook
    Trigger --> PgNet
    PgNet --> IssueWebhook
    EmailTest --> Resend
    IssueWebhook --> PostgREST
    IssueWebhook --> Resend
```

## Main workflows

1. A resident signs up or an official submits a staff application. Every public signup starts with resident-level, pending access. Applicants upload residency proof or official credentials; an administrator reviews and approves or rejects the application.
2. Screen components call `src/services/issues.js`, `profiles.js`, `staff.js`, and related modules to create, read, and update Supabase records. Approved residents can edit their own pending report details; RLS and database triggers enforce the allowed fields and status.
3. Admin assignment, profile management, notification creation, and official status changes use database RPCs through service modules. Plain issue comments use the issue service.
4. `NotificationBell` polls notifications every 30 seconds while the tab is visible, skips hidden tabs, and refreshes when the tab becomes visible again; it does not subscribe to Realtime.
5. Approved officials can use the Integration Test page to call PostgREST, `getDailySummary`, the Resend test-email Edge Function, and the official-only `test-webhook` function. `getDailySummary` is limited to approved admins. The test-email cooldown is reserved atomically in PostgreSQL so it is shared across Edge Function instances. Real-email tests require explicit confirmation. The admin-only CRUD smoke test creates and deletes a temporary issue; the issue insert trigger may send an email.
6. `supabase/setup/issue_webhook.sql` defines an `issues` INSERT trigger which uses `pg_net` to call `issue-created-webhook`. That function checks `x-webhook-secret`, looks up approved staff/admin email addresses with the service-role client, then sends mail via Resend.
7. Signed-in users can update their own name, address, and profile photo. A verified resident who changes their address returns to pending review.

## Data model

| Table | Purpose and important fields |
|---|---|
| `profiles` | One row per auth user: `id`, `full_name`, `email`, `address`, `avatar_url`, `proof_url`, `requested_role`, `verification_status`, `role`, `created_at`. Users can edit their own name, address, and avatar; role, application intent, and verification status are managed through the signup trigger/admin workflow. |
| `issues` | Resident-submitted reports: `id`, `user_id`, `title`, `description`, `category`, `location`, `status`, `assigned_to`, `created_at`. Status is `Pending`, `In Progress`, or `Resolved`. |
| `issue_updates` | Progress notes and photos associated with an issue, including the author and optional status change. |
| `notifications` | Per-user notification messages linked to an issue, with a `read` flag. |

The ordered database scripts are in `supabase/migration/`; use the complete sequence in the [README setup steps](../README.md). `003-fix_safe_rerun.sql` is conditional repair material, and `004_make_admin.sql` is a one-time operator template. Later migrations add security helpers, RPCs, pending-report edits, delete policies, and tighter Storage listing access.

## Authorization and security

- Supabase Auth provides user sessions. `AuthGate` restores a session on reload and routes by the profile’s database role and verification status.
- RLS is enabled on the application tables by the migration scripts. Residents can read the community issue board, edit their own pending report details, and delete their own issues; staff and administrators can update issues according to role and assignment policies.
- Migration 007 removes client-side profile insertion, limits self-service profile updates to editable fields, and routes role/verification changes through `admin_update_profile`.
- Migration 008 returns approved residents to pending review when their address changes.
- Migration 009 stores staff application intent separately from the account role. New signups always start as resident/pending, and the admin RPC will only grant staff/admin roles to approved accounts. Staff applications must include proof before an administrator can approve them.
- `AuthGate` mounts administrator/staff tools only for accounts with both an elevated role and approved verification status.
- `staff_directory` exposes only staff/admin IDs, names, and roles to authenticated users; private profile details remain available only to the profile owner and administrators.
- Report and notification deletion are restricted by owner-scoped RLS policies. Issue-update deletion is limited to the author's plain rows (`status_change IS NULL`), so status history cannot be deleted through the authenticated policy.
- `create_issue_notification` checks report participation and recipient eligibility before inserting notifications. Issue-update inserts check the signed-in author’s profile role and relationship to the issue.
- Edge Functions keep `RESEND_API_KEY`, `WEBHOOK_SECRET`, and the service-role key server-side. `issue-created-webhook` returns 401 when the shared secret is missing or invalid; `send-test-email` verifies the user's JWT and sends only to that user's email.
- The browser uses only `VITE_SUPABASE_URL` and the public anon key. Never put a service-role key or third-party secret in frontend code.

These policies must be applied to the Supabase project and verified with separate resident and administrator/staff accounts; source files alone do not prove the live project is configured correctly.

## Architecture choice and tradeoff

A monolith fits a small, single-purpose class project: one frontend and one repository are easier for a three-person team to build and demonstrate than a fleet of application services. Supabase supplies managed authentication, persistence, and file storage; focused Edge Functions handle email and webhook work.

The service layer keeps most Supabase calls out of UI components, but its modules are thin wrappers around Supabase JS and expose Supabase/PostgREST result shapes. The frontend remains coupled to Supabase schemas and policies; integration checks intentionally call the PostgREST interface to demonstrate REST and RPC behavior. The Edge Functions are focused integrations, not a general-purpose application API.

## Integration scope

The source implements Supabase Auth, PostgREST database access, Storage, PostgreSQL RPCs, and three Edge Functions: `send-test-email`, `test-webhook`, and `issue-created-webhook`. Both email functions call the Resend Email API; the issue-created webhook is configured by the database trigger script. The Integration Test page uses Supabase PostgREST for REST, CRUD, and RPC checks. This is Supabase's REST interface, not a separate team-owned REST API; no GraphQL implementation exists. Deployment, secrets, and live webhook delivery still require setup and verification using the README.

The integration test page reports source-observed HTTP responses only; it does not prove migrations, RLS policies, secrets, Edge Functions, Resend delivery, or the database webhook trigger are deployed correctly. Those checks must be run against the intended Supabase project.
