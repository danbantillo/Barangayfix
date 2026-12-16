# skills.md: BarangayFix (IT 109 Final Project)

Reference for AI coding assistants (Copilot, Claude Code, etc.) and teammates.
Read this before changing code. It follows the official **IT 109 Final Project Rubric (2026-2027)**.

## 1. Project summary
- **BarangayFix**: barangay issue reporting system. Residents report local problems; barangay officials review and update status.
- **Stack:** React + Vite, Supabase (Auth, Postgres, Storage, Realtime), plain CSS. Edge Functions are planned, not currently implemented.
- **Architecture chosen: MONOLITHIC.** The current UI calls Supabase directly; a separate service layer is a possible future improvement, not an existing project boundary. See `docs/architecture.md`.
- **Level:** 3rd-year BSIT. Simple, readable, commented code. No unnecessary libraries.
- **Rule of the rubric:** a faked integration (hard-coded response, no real call) scores 0 for that integration.

## 2. Phases

| Phase | Goal | Status |
|---|---|---|
| Skeleton | Structure, pages, login, Supabase connected | Done |
| **Mid-phase** | Finalized visuals + color scheme + working features + real API data | **In progress; validate live workflows before presenting** |
| Final | All 4 integrations, security tests passed, docs complete, every member can defend their part | Later |

### Mid-phase checklist (must be true when presenting)
- [ ] Finalized visuals, one consistent color scheme on every page
- [ ] Login/logout work; protected pages redirect to login
- [ ] **Create** report saves to Supabase
- [ ] **Read**: My Reports, Community Board, Dashboard use real queries (no "demo" text)
- [ ] **Update** and **Delete** work on reports (own reports; officials can change status)
- [ ] Loading, empty, and error states on every page
- [ ] At least one integration demonstrated live with real data (Supabase is implemented; verify it with test accounts and confirm with the instructor that it satisfies this checkpoint)
- [ ] RLS ON for every table; no secrets in code

The final rubric's four integrations are final-phase targets unless the instructor explicitly moves them earlier. Current code calls Supabase directly; that alone does not demonstrate a team-owned REST/GraphQL endpoint.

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
supabase/
  migration/    numbered SQL scripts (see README for apply order)
docs/
  architecture.md, mid-phase-assessment.md
.env            local secrets (NEVER committed)
.env.example    placeholders only (committed)
README.md
```
**Current implementation:** UI modules call the shared Supabase client directly. Keep authorization in database policies/functions; UI role checks are not a security boundary. A service layer can be introduced when extracting or reusing data logic.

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

```sql
alter table issues enable row level security;
alter table profiles enable row level security;

-- residents: insert only as themselves
create policy "insert own" on issues for insert to authenticated
  with check (user_id = auth.uid());

-- everyone signed in can read (community board)
create policy "read all" on issues for select to authenticated using (true);

-- owners delete their own; trusted staff update assigned issues
create policy "delete own" on issues for delete to authenticated
  using (user_id = auth.uid());

create policy "staff update" on issues for update to authenticated
  using (assigned_to = auth.uid() or exists (
    select 1 from profiles p where p.id = auth.uid() and p.role in ('staff', 'admin')
  ));

-- DB-level input checks (server-side validation)
alter table issues
  add constraint title_len check (char_length(title) between 3 and 150),
  add constraint desc_len check (char_length(description) between 5 and 2000),
  add constraint status_valid check (status in ('Pending','In Progress','Resolved'));
```
Also: a user must not be able to change their own `role` or verification status. Self-service edits are limited to profile details; changing an approved resident's address returns the account to pending review.

Public staff signup is an application, not role assignment: every new account starts as resident/pending, and `requested_role` only records review intent. A staff applicant uploads official proof; an administrator reviews it and approves through the protected admin workflow. Do not grant roles from signup metadata or email addresses. If email confirmation is enabled, applicants confirm and sign in first, then upload proof from the pending-approval page.

## 6. Future service-layer pattern (JavaScript)
The current app has a shared client in `src/lib/supabase.js`. An extracted service should import that client and return friendly errors:
```js
import { supabase } from '../lib/supabase'

export async function createIssue(input) {
  const { data: { user } } = await supabase.auth.getUser()
  const { error } = await supabase.from('issues').insert({ ...input, user_id: user.id })
  if (error) { console.error(error); throw new Error('Could not save the issue.') }
}

export async function getMyIssues() {
  const { data: { user } } = await supabase.auth.getUser()
  const { data, error } = await supabase.from('issues').select('*')
    .eq('user_id', user.id).order('created_at', { ascending: false })
  if (error) { console.error(error); throw new Error('Could not load your issues.') }
  return data
}

export async function countByStatus(status) {
  const { count } = await supabase.from('issues')
    .select('*', { count: 'exact', head: true }).eq('status', status)
  return count ?? 0
}
// also: updateIssue, deleteIssue, getAllIssues, getRecentIssues(5)
```
Page pattern: `useEffect` -> call service -> set `loading`, `error`, `data` state.

## 7. Integrations skill (the 30-point section)
Every integration must **run live**, be built/explained by one member, and appear on an **Integration Test page** (`/integration-test`) with a button for each.

| # | Integration | Pts | BarangayFix plan |
|---|---|---|---|
| 1 | **Third-party API** | 10 | Edge Function sends an email/SMS (e.g. Resend email) to the resident when status changes. Called from the **server side**; the API key lives in Edge Function secrets. |
| 2 | **REST or GraphQL** (pick ONE, decide as a group) | 10 | REST: full CRUD on `issues` with correct methods (GET/POST/PUT/DELETE) and status codes (200, 201, 400, 401, 404). GraphQL: queries + mutations for CRUD, plus one query returning nested data (issue + reporter) asking only for needed fields. |
| 3 | **RPC** | 5 | The app now uses `admin_update_profile` and `create_issue_notification` PostgreSQL RPC functions. The planned `get_daily_summary()` function is a separate final-rubric enhancement. |
| 4 | **Webhook** | 5 | Planned: database webhook on `issues` insert -> Edge Function that does real work (e.g. notify officials by email). Must check a secret header and return **401** if missing/wrong. |

Notes:
- The webhook and the third-party call can share the same email feature, but each must be demonstrable on its own.
- Plain `supabase.from(...)` calls from the client may not count as "your own REST/GraphQL API". **Ask the instructor**, or build a small Edge Function API (`/functions/v1/api/issues`) to be safe.
- Add rate/retry limits on outside calls (e.g. max 3 retries, 5s timeout).
- Show friendly fallback if the third-party service is down; the app must not crash.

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
- **docs/api-contract.md (1):** every REST endpoint (or GraphQL query/mutation), the RPC, and the webhook, each with sample request and response.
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
- Keep authorization in RLS/RPCs. If adding a service layer, extract Supabase calls into `src/services` and update `docs/architecture.md`.
- Never put secrets in code, never fake an integration, never skip RLS.
- If a file, table, or requirement is unclear, **ask** instead of guessing.
