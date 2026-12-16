# Live Integration Demo

> Use a demo project and test accounts. Email, webhook, and CRUD tests can trigger real emails. The CRUD test creates and deletes a temporary issue; verify cleanup and do not run it against production.

## Before starting

1. Sign in as an approved staff/admin and open `/integration-test`. This route is restricted to approved officials; only approved admins can run the CRUD smoke test and daily-summary RPC.
2. Confirm `send-test-email`, `test-webhook`, and `issue-created-webhook` are deployed, with `RESEND_API_KEY` and `WEBHOOK_SECRET` configured.
3. For the actual database-trigger demo, confirm `supabase/setup/issue_webhook.sql` has been run with the project's URL and webhook secret. Keep access to the signed-in user's inbox and an approved official's inbox.

## Resend test

1. Confirm the real-email checkbox, then click **Run Resend email**.
2. Verify the result is marked **Passed**, the HTTP response is successful, and the response body reports `ok: true`. The panel includes a redacted request, response, timestamps, and duration.
3. Check the signed-in user's inbox for **[BarangayFix] Test email**. The persistent database limiter allows one request per user every 60 seconds; a successful API response is not proof of inbox delivery.

## REST test

1. Click **Run PostgREST read**.
2. Verify **Passed**, HTTP status `200`, and a JSON array in the response body. An empty array is valid if RLS allows no visible issues.

## CRUD smoke test

1. In a non-production project, sign in as an approved administrator, confirm the warning, then click **Run PostgREST CRUD smoke test**.
2. The test creates a uniquely named issue, reads it, updates its title, and deletes it with a user-scoped filter. Review each reported status and the cleanup step.
3. The issue insert trigger may send email. If the cleanup step fails, the result flags that manual cleanup may be required; use the returned test title to find the row.

## RPC test

1. As an approved administrator, click **Run Admin daily-summary RPC**.
2. Verify **Passed**, HTTP status `200`, and `new_users`, `new_reports`, and `pending_verifications` values in the response body.

## Webhook test and real database trigger

1. Confirm the real-email warning, then click **Run Issue-created webhook**. It sends a synthetic issue event through `test-webhook` to `issue-created-webhook`.
2. Verify **Passed**, the wrapper's HTTP status, and the nested downstream response status/body. `delivered: 0` means no approved official email address was available; it does not demonstrate email delivery.
3. Be clear: this button calls the Edge Function directly; it does **not** prove the database trigger is installed.
4. To demonstrate the actual trigger, sign in with an approved resident, open `/resident/report`, enter a clearly marked demo issue, and click **Submit Report** once. Show the success message and the resulting email in an approved official's inbox. This creates a real report and sends email.

## Code to open if asked

- Resend test UI and service: [IntegrationTest.jsx](../src/pages/IntegrationTest.jsx), [integrations.js](../src/services/integrations.js); delivery: [send-test-email/index.ts](../supabase/functions/send-test-email/index.ts).
- REST/RPC/CRUD requests: [IntegrationTest.jsx](../src/pages/IntegrationTest.jsx) and [integrations.js](../src/services/integrations.js); RPC definition and authorization: [016_security_audit_fixes.sql](../supabase/migration/016_security_audit_fixes.sql).
- Webhook smoke-test wrapper: [test-webhook/index.ts](../supabase/functions/test-webhook/index.ts); handler/email delivery: [issue-created-webhook/index.ts](../supabase/functions/issue-created-webhook/index.ts).
- Database trigger setup: [issue_webhook.sql](../supabase/setup/issue_webhook.sql); report submission: [ReportIssue.jsx](../src/pages/ReportIssue.jsx), [issues.js](../src/services/issues.js).
