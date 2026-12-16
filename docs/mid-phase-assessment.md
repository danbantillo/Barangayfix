# BarangayFix Mid-Phase Readiness Assessment

**Assessment date:** 2026-11-28  
**Recommendation:** **Yes—the project now qualifies as a mid-phase build.** It has finished visual styling, resident/staff/admin workflows, a live Supabase data path, session restoration, report comments and progress updates, profile editing, and database-side authorization. For a confident presentation, apply migrations 008 and 009 and rehearse the write/authorization flows with test accounts; several writes have not yet been verified live.

## What “mid-phase” means here

The instructor’s mid-phase asks for finalized visuals, functional features, and integrated APIs. The final-project rubric in [`skills.md`](../skills.md) separately lists four integrations (third-party API, REST or GraphQL, RPC, and webhook). Those are **final-phase goals**, not a reason by themselves to fail the mid-phase. The project already integrates Supabase Auth and queries its Postgres API from the client, but the rubric explicitly cautions that `supabase.from(...)` may not count as the team’s own REST/GraphQL API. Confirm that interpretation with the instructor; do not claim all four final integrations are complete.

## Mid-phase checklist

| Requirement | Status | Evidence and assessment |
|---|---|---|
| Finalized visuals and consistent palette | **Present; partly verified** | `src/App.css` defines an indigo/white design system, consistent cards, navigation, badges, and layouts. Login, registration, resident dashboard/report details, and admin navigation have rendered locally. The notification bell and account profile entry are styled. Other authenticated screens and responsive layouts still need a full visual pass. The standalone `wireframe/` pages are references, not proof of the live UI. |
| Functional login/logout and protected screens | **Implemented in code; live verification required** | `src/AuthGate.jsx` restores the Supabase session and routes by the database profile role/status. Signup stays on the form while its uploads complete. Live sign-in, session persistence, logout, and role routing still need testing with accounts. |
| Create a report and save it | **Implemented; live save unverified** | `src/pages/ReportIssue.jsx` inserts a report into Supabase `issues` and displays success/error states. A real submission was not made because no test account/database operation was performed. |
| Read reports from live data | **Live read demonstrated** | The signed-in resident dashboard loaded a report, its assigned admin, and five timeline entries after migration 007 was applied. Other screens still need a data walkthrough. |
| Update and delete reports | **Implemented; write verification remains** | Admin/staff assignment and status changes, resident comments, issue progress updates, and owner-side deletion are implemented. Migration 007 is reported applied; role/verification changes now use its RPC. Live writes and cross-user denial still need testing. |
| User profiles | **Implemented in code; migration required for address review** | Residents, staff, and admins have a My Profile page to edit their name, address, and photo. Email and role remain protected. Migration 008 makes an approved resident’s address change return the account to pending review and must be applied before testing that behavior. |
| Secure staff applications | **Implemented in code; migration and live verification required** | Public staff applicants remain resident/pending until an administrator reviews official proof and approves them. With email confirmation enabled, applicants sign in and upload proof from the pending page. Migration 009 must be applied after 008; test a staff application and approval with dedicated accounts before presenting. |
| Loading, empty, and error states | **Mostly implemented; screen-by-screen review remains** | Resident report/community lists and admin screens include state handling. Some screens still need a live error/empty-state pass. |
| At least one API integration working live | **Demonstrated** | The signed-in app successfully read Supabase issue and timeline data after migration 007. The code also uses Supabase Auth, Storage, Realtime, and the `admin_update_profile` and `create_issue_notification` RPC functions. Confirm with the instructor whether Supabase meets the mid-phase API expectation. |
| Security basics: RLS and secrets | **Local hardening updated; live authorization remains unverified** | Migrations 012–013 reassert RLS and least-privilege grants, revoke unapproved elevated roles, restrict staff report updates to assigned reports and the status field, and force the proof bucket to private. The live schema and bucket configuration have not been queried; apply migrations 008–013 and test with separate resident, staff, and admin accounts before relying on these protections. The browser still receives the public Supabase URL and publishable/anon key; the historical secret still requires rotation and coordinated history cleanup. |

## Verification run

- `npm run build` **passes**, producing a production bundle. Vite warns that the JavaScript chunk is over 500 kB minified.
- `npm run lint` **passes**.
- The signed-in local app displayed live report details and five timeline entries after the user applied migration 007 in Supabase.
- The admin page rendered, and the new My Profile navigation entry and outlined notification icon appeared. The profile editor has not been submitted against live data.
- `package.json` has no test script. No automated end-to-end or integration tests were run.
- No local `psql` or Supabase CLI was available. Migration 007 was applied by the user in Supabase; migrations 008–013 still require live application/verification.

## Presentation blockers and evidence to collect

1. **Apply migrations 008–013** in order after their prerequisites using [`README.md`](../README.md). Before migration 013, confirm a trusted admin profile has `verification_status = 'approved'`; the migration demotes unapproved elevated accounts and clears assignments to ineligible accounts.
2. **Rehearse authorization with dedicated test accounts:** reject an elevated account and verify its DB privileges are removed; confirm staff can only change status on assigned reports; attempt an unauthorized assignment and a non-status field update; verify proof files are inaccessible to residents and anonymous users.
3. Rehearse normal writes with test accounts: submit a report/comment, approve a resident or staff applicant, assign a report, update status, and delete an owner-owned test report. Confirm another resident cannot alter or delete it.
4. Test profile name/photo updates and the notification flow. Do not change real residents’ data for the demo.
4. Demonstrate expected failure states and check loading/empty/error states on resident and admin pages.
5. **Confirm the API interpretation with the instructor.** Supabase and the two database RPCs are implemented, but there is no third-party API, team-owned REST/GraphQL endpoint, or webhook. Do not claim those final-phase integrations are complete.
6. The old `SECRET` remains in Git history and must be rotated/revoked if valid. Removing it from the shared remote history requires coordinated rewriting and has not been done.
7. [`docs/architecture.md`](architecture.md), [`README.md`](../README.md), and [`skills.md`](../skills.md) reflect the staff application model and migration order. Disclose the direct-UI-to-Supabase tradeoff during Q&A.

## Rubric boundary

For this checkpoint, prioritize a reliable, polished, data-backed working demo and explain what remains. The rubric’s complete third-party, REST/GraphQL, RPC, and webhook set, its integration-test page, full security test suite, API contract, and final team-defense requirements remain **final-phase work** unless the instructor says otherwise. Do not mark those complete based on plans or Supabase client calls alone.
