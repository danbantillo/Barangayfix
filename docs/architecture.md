# BarangayFix Architecture

**Architecture:** Monolithic web application
**Stack:** React, Vite, Supabase Auth, PostgreSQL, Storage, and Realtime

## System overview

BarangayFix is one browser application with one deployable frontend. React renders the resident and administrator experiences. A shared Supabase client authenticates users and sends database, storage, and realtime requests to Supabase. PostgreSQL row-level security is responsible for data authorization; hiding a page or control in React is not an authorization boundary.

The current UI modules call Supabase directly rather than using a separate `services/` layer. This keeps the current project small, but couples screens to database table names. If the project grows, extract data operations into service modules as a separate architecture improvement.

```mermaid
flowchart LR
    Browser["Browser"]
    AuthGate["AuthGate<br/>session and profile"]
    Resident["Resident app<br/>dashboard, reporting, community"]
    Admin["Admin and staff app<br/>verification, assignment, field tasks"]
    Components["Shared components<br/>notifications, issue timeline"]
    Client["Shared Supabase client<br/>src/lib/supabase.js"]
    Auth["Supabase Auth"]
    Database[("PostgreSQL<br/>profiles, issues, issue_updates, notifications")]
    Storage["Supabase Storage<br/>proofs, avatars, issue photos"]
    Realtime["Supabase Realtime<br/>notification inserts"]

    Browser --> AuthGate
    AuthGate --> Auth
    AuthGate --> Resident
    AuthGate --> Admin
    Resident --> Client
    Admin --> Client
    Components --> Client
    Client --> Auth
    Client --> Database
    Client --> Storage
    Client --> Realtime
```

## Main workflows

1. A resident signs up or an official submits a staff application. Every public signup starts with resident-level, pending access. Applicants upload residency proof or official credentials; an administrator reviews and approves or rejects the application.
2. An approved resident creates an issue. Residents can read the community board and their own reports.
3. An administrator assigns an issue to staff and updates its status. The report owner and assigned staff can post issue updates.
4. The app creates notifications for issue participants. Notification inserts and administrator profile changes use database RPC functions so the database can check authorization.
5. Notification updates appear through Supabase Realtime, with polling as a refresh fallback.
6. Signed-in users can update their own name, address, and profile photo. A verified resident who changes their address returns to pending review.

## Data model

| Table | Purpose and important fields |
|---|---|
| `profiles` | One row per auth user: `id`, `full_name`, `email`, `address`, `avatar_url`, `proof_url`, `requested_role`, `verification_status`, `role`, `created_at`. Users can edit their own name, address, and avatar; role, application intent, and verification status are managed through the signup trigger/admin workflow. |
| `issues` | Resident-submitted reports: `id`, `user_id`, `title`, `description`, `category`, `location`, `status`, `assigned_to`, `created_at`. Status is `Pending`, `In Progress`, or `Resolved`. |
| `issue_updates` | Progress notes and photos associated with an issue, including the author and optional status change. |
| `notifications` | Per-user notification messages linked to an issue, with a `read` flag. |

The ordered database scripts are in `supabase/migration/`. Apply migrations 001, 002, 003_profiles_storage, 005 through 014 in order, following the [README setup steps](../README.md). `003-fix_safe_rerun.sql` is a repair script, and `004_make_admin.sql` is a one-off administrator setup script—not part of the normal sequence. Migration 014 restores the admin assignment RPC and creates notifications for approved admins when reports are submitted.

## Authorization and security

- Supabase Auth provides user sessions. `AuthGate` restores a session on reload and routes by the profile’s database role and verification status.
- RLS is enabled on the application tables by the migration scripts. Residents can read the community issue board and delete only their own issues; administrators can manage profiles; staff and administrators can update issues according to role and assignment policies.
- Migration 007 removes client-side profile insertion, limits self-service profile updates to editable fields, and routes role/verification changes through `admin_update_profile`.
- Migration 008 returns approved residents to pending review when their address changes.
- Migration 009 stores staff application intent separately from the account role. New signups always start as resident/pending, and the admin RPC will only grant staff/admin roles to approved accounts. Staff applications must include proof before an administrator can approve them.
- `AuthGate` mounts administrator/staff tools only for accounts with both an elevated role and approved verification status.
- `staff_directory` exposes only staff/admin IDs, names, and roles to authenticated users; private profile details remain available only to the profile owner and administrators.
- Report deletion is restricted to the report owner by RLS.
- `create_issue_notification` checks report participation and recipient eligibility before inserting notifications. Issue-update inserts check the signed-in author’s profile role and relationship to the issue.
- The browser uses only `VITE_SUPABASE_URL` and the public anon key. Never put a service-role key or third-party secret in frontend code.

These policies must be applied to the Supabase project and verified with separate resident and administrator/staff accounts; source files alone do not prove the live project is configured correctly.

## Architecture choice and tradeoff

A monolith fits a small, single-purpose class project: one frontend, one repository, and one deployment are easier for a three-person team to build and demonstrate than multiple services. Supabase supplies managed authentication, persistence, file storage, and realtime delivery.

The accepted tradeoff is that UI components currently contain Supabase queries and therefore know about database tables. This is straightforward for the current scope but makes reuse and automated testing harder. A service layer can be introduced if the project expands; it is not represented as an existing layer today.

## Integration scope

Implemented integrations include Supabase Auth, database access, Storage, Realtime, and the `admin_update_profile` and `create_issue_notification` PostgreSQL RPC functions. There is not yet a third-party API, a team-owned REST/GraphQL endpoint, or a webhook. The final-project rubric’s four-integration requirements should be tracked as final-phase work unless the instructor requires an earlier milestone.
