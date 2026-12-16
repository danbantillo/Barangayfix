# skills.md: BarangayFix (IT 109 Final Project)

Reference for AI coding assistants (Copilot, Claude Code, etc.) and teammates.
Read this before changing code. It follows the official **IT 109 Final Project Rubric (2026-2027)**.

## 1. Project summary
- **BarangayFix**: barangay issue reporting system. Residents report local problems; barangay officials review and update status.
- **Stack:** React + Vite, Supabase (Auth, Postgres/PostgREST, Storage), Supabase Edge Functions, and plain CSS. Notification refresh currently polls; the source has no Realtime subscription.
- **Architecture chosen: MONOLITHIC frontend.** Domain modules in `src/services/` wrap the shared Supabase client. Focused Edge Functions handle email and webhook work; they are not a general-purpose application API. See `docs/architecture.md`.
- **Level:** 3rd-year BSIT. Simple, readable, commented code. No unnecessary libraries.
- **Rule of the rubric:** a faked integration (hard-coded response, no real call) scores 0 for that integration.

## 2. Phases

| Phase | Goal | Status |
|---|---|---|
| Skeleton | Structure, pages, login, Supabase connected | Done |
| **Mid-phase** | Finalized visuals + color scheme + working features + real API data | **In progress; validate live workflows before presenting** |
| Final | All 4 integrations, security tests passed, docs complete, every member can defend their part | Integration code present; live verification and presentation remain |

### Mid-phase checklist (must be true when presenting)
- [ ] Finalized visuals, one consistent color scheme on every page
- [ ] Login/logout work; protected pages redirect to login
- [ ] **Create** report saves to Supabase
- [ ] **Read**: My Reports, Community Board, Dashboard use real queries (no "demo" text)
- [ ] **Update** and **Delete** work on reports (own reports; officials can change status)
- [ ] Loading, empty, and error states on every page
- [ ] At least one integration demonstrated live with real data (verify the deployed project with test accounts and confirm with the instructor that it satisfies this checkpoint)
- [ ] RLS ON for every table; no secrets in code

Source code now includes a Resend email integration, direct Supabase PostgREST REST/RPC checks, and webhook functions. Verify deployed secrets, trigger setup, and live behavior before claiming they work in the target project. The PostgREST call is not a custom team-owned API, and no GraphQL implementation exists.

### Final checklist (maps to rubric, 100 pts)
- [ ] **A. Running app (15):** runs from a fresh clone using the README only; full CRUD on all modules
- [ ] **B. Architecture (15):** layers followed, diagram matches code, written reason + one tradeoff
- [ ] **C. API integrations (30):** third-party (10), REST or GraphQL (10), RPC (5), webhook (5), all live on an **integration test page**
- [ ] **D. Security (25):** see section 8
- [ ] **E. Docs and teamwork (5):** README, architecture doc, API contract, GitHub workflow
- [ ] **F. Presentation (10):** every member explains and defends their part

## 3. Current project layout
```
src/
  main.jsx, App.jsx, AuthGate.jsx
  pages/        Login, Register, resident screens, ProfileSettings, AdminApp, admin screens
  components/   shared UI, notifications, issue details
  lib/          supabase.js (shared Supabase client)
  services/     domain services for auth, admin, issues, integrations, notifications, profiles, staff, and storage
supabase/
  migration/    numbered SQL scripts (see README for apply order)
  functions/    send-test-email, test-webhook, issue-created-webhook
  setup/        issue_webhook.sql (database trigger setup)
docs/
  architecture.md, mid-phase-assessment.md
.env            local secrets (NEVER committed)
.env.example    placeholders only (committed)
README.md
```
**Current implementation:** UI modules use domain functions in `src/services/`, which import the shared Supabase client. The Integration Test page intentionally uses direct `fetch` calls for a PostgREST GET and RPC POST. Keep authorization in database policies/functions; UI role checks are not a security boundary.

## 4. Design rules
- Keep the existing look: white cards, indigo/blue palette, rounded corners, sidebar, hero banner.
- Reuse existing CSS classes. New pages follow the same style.
- Status badges: Pending = orange/yellow, In Progress = blue, Resolved = green.
- Every page has **loading**, **empty**, and **error** states with friendly messages.

## 5. Database skill
Tables (minimum):

**profiles**: `id` (= auth.users.id), `full_name`, `address`, `avatar_url`, `proof_url`, `requested_role` (`resident` | `staff`), `role` (`resident` | `staff` | `admin`, default `resident`), `verification_status`

**issues**: `id`, `user_id`, `title`, `description`, `category`, `location`, `status` (`Pending` default | `In Progress` | `Resolved`), `assigned_to`, `created_at`

Additional tables: `issue_updates` (timeline entries) and `notifications` (per-user alerts).

Rules:
- New changes go in a **new** migration file. Never edit a migration that already ran.
- **Enable RLS on every table.** No table without policies.
- Roles are checked in the database/server, not only hidden in the UI.

Use the numbered migrations as the source of truth for current RLS, grants, triggers, and constraints; do not copy simplified permissive policies into the project.
Also: a user must not be able to change their own `role` or verification status. Self-service edits are limited to profile details; changing an approved resident's address returns the account to pending review.

Public staff signup is an application, not role assignment: every new account starts as resident/pending, and `requested_role` only records review intent. A staff applicant uploads official proof; an administrator reviews it and approves through the protected admin workflow. Do not grant roles from signup metadata or email addresses. If email confirmation is enabled, applicants confirm and sign in first, then upload proof from the pending-approval page.

## 6. Services layer (JavaScript)
The app's service modules import the shared client in `src/lib/supabase.js`. Keep new Supabase database, Storage, and Edge Function calls in the corresponding service module. Follow existing result/error handling; do not assume every service throws or returns a friendly message.
```js
import { supabase } from '../lib/supabase'

export function createIssue(issue) {
  return supabase.from('issues').insert(issue)
}
```
Current service domains include `auth`, `admin`, `issues`, `integrations`, `notifications`, `profiles`, `staff`, and `storage`. Pages/components call these functions and handle the returned Supabase result according to the existing pattern.

## 7. Integrations skill (the 30-point section)
Every integration must **run live**, be built/explained by one member, and appear on an **Integration Test page** (`/integration-test`) with a button for each.

| # | Integration | Pts | Current code |
|---|---|---|---|
| 1 | **Third-party API** | 10 | `send-test-email` verifies the caller JWT and sends a test email only to the caller via Resend. `issue-created-webhook` also sends new-issue emails to approved officials. |
| 2 | **REST** | 10 | `IntegrationTest.jsx` directly sends an authenticated GET to Supabase PostgREST `/rest/v1/issues`. Normal service queries also use PostgREST via Supabase JS. This is not a custom team-owned API; no GraphQL implementation exists. |
| 3 | **RPC** | 5 | The test page directly POSTs to `/rest/v1/rpc/getDailySummary`; service modules call database RPCs including `admin_update_profile`, `admin_assign_issue`, `create_issue_notification`, and `update_issue_status`. |
| 4 | **Webhook** | 5 | `supabase/setup/issue_webhook.sql` creates an `issues` INSERT trigger that calls `issue-created-webhook` through `pg_net`. The function checks `x-webhook-secret`; `test-webhook` verifies JWT and official status before making the server-side call. |

Notes:
- Both email-sending functions (`send-test-email` and `issue-created-webhook`) call the Resend Email API with an 8-second timeout and up to two retries for network errors or 5xx responses. `send-test-email` also limits each verified user to one email per 60 seconds in an in-memory map.
- The test webhook and issue-created webhook can send real emails. The Integration Test page requires confirmation before calling the webhook test.
- Supabase PostgREST is REST usage, but confirm with the instructor whether it satisfies the rubric's REST item; do not describe it as a separate custom API.
- Set the required Edge Function secrets and apply the database webhook setup script before claiming the deployed integration works.

## 8. Security skill (25 pts, tested live)

| Part | Pts | Must have |
|---|---|---|
| 1. Authentication | 5 | Supabase Auth, sessions expire, logout ends session, protected pages redirect to login |
| 2. Authorization | 5 | RLS on **every** table; User A can't read/change User B's data; roles checked server-side |
| 3. Secrets | 5 | No keys in code or Git history; `.env` in `.gitignore`; `.env.example` has placeholders only; service/third-party keys only in Edge Function secrets |
| 4. Input validation | 4 | Server-side checks (type, length, format) via DB constraints/Edge Functions; no string-built SQL; React escapes output (never use `dangerouslySetInnerHTML`); file uploads check type and size |
| 5. Secure integration | 3 | HTTPS; webhook checks secret header -> 401; rate/retry limits |
| 6. Errors and dependencies | 3 | Friendly messages only; log stack traces, never show them; `npm audit` has no high/critical |

**Hard rules from the rubric:**
- A secret key in the bundle or Git history sets part 3 to **0** (and the key must be rotated).
- A working injection or cross-user leak caps Security at **15/25**.
- The Supabase **anon** key is public by design and safe only because RLS is on. Never put the **service role** key in frontend code. Be ready to explain this in Q&A.

**Tests the instructor will run (practice all of them):**
- [ ] Log in as User A, open a record ID owned by User B
- [ ] Call the API with no token, then an expired token
- [ ] Enter `' OR 1=1 --` and `<script>alert(1)</script>` in a form
- [ ] Call the webhook URL without the secret header
- [ ] Search the repo and its Git history for keys
- [ ] Check the browser dev tools / bundle for secret keys

## 9. Documentation skill (5 pts)
- **README (1):** setup steps that work from a fresh clone + env variable **names only**.
- **docs/architecture.md (2):** diagram, why monolithic, tradeoff accepted, security measures used.
- **API_CONTRACT.md (1):** document the current PostgREST query, database RPCs, Edge Functions, and webhook with sample requests/responses; distinguish source implementation from deployed configuration.
- **GitHub workflow (1):** feature branches, reviewed pull requests, commits from **every** member.
- Save `npm audit` output (e.g. `docs/npm-audit.txt`) and add the instructor as a repo collaborator.

## 10. Git workflow (group of 3)
- Own branch per feature, open a PR, a teammate reviews before merging.
- Clear commit messages, e.g. `feat: add report form insert`.
- Pull latest before starting; never commit `.env`.
- If a secret is ever committed: **rotate the key first**, then clean the history.

## 11. Testing and presenting
- Test APIs with Postman or Thunder Client and mention the tool during the presentation.
- Use two accounts (a resident and an official) to test RLS and roles.
- Every member must be able to explain the part they built. A member who can't may get a lower individual score.

## 12. AI assistant rules
- Read existing files first. Do not redesign the UI.
- One task at a time; say which files changed and how to test.
- Keep explanations short and code commented at 3rd-year level.
- Keep authorization in RLS/RPCs. Put new Supabase database, Storage, and function calls in the existing `src/services/` modules and update `docs/architecture.md` when architecture changes.
- Never put secrets in code, never fake an integration, never skip RLS.
- If a file, table, or requirement is unclear, **ask** instead of guessing.
