# Live Integration Demo

> Use a demo project and test accounts. The email and webhook tests send real emails.

## Before starting

1. Sign in as an approved staff/admin and open `/integration-test`. This route is restricted to approved officials.
2. Confirm `send-test-email`, `test-webhook`, and `issue-created-webhook` are deployed, with `RESEND_API_KEY` and `WEBHOOK_SECRET` configured.
3. For the actual database-trigger demo, confirm `supabase/setup/issue_webhook.sql` has been run with the project's URL and webhook secret. Keep access to the signed-in user's inbox and an approved official's inbox.

## Resend test

1. On Integration Test, click **Third-party**.
2. Proves success: the result shows `data.ok: true` and `error: null`; open the signed-in user's inbox for **[BarangayFix] Test email**.
3. The test email goes to the currently signed-in account; it is rate-limited. If it fails, check the Edge Function logs and Resend configuration.

## REST test

1. Click **REST**.
2. Proves success: result shows `status: 200` and a JSON array in `body` (an empty array is valid if no issues are visible).

## RPC test

1. Click **RPC**.
2. Proves success: result shows `status: 200`; `body` contains `new_users`, `new_reports`, and `pending_verifications` counts for today.

## Webhook test and real database trigger

1. Check **This test will send real emails**, then click **Webhook**. It sends a synthetic issue event through `test-webhook` to `issue-created-webhook`.
2. Proves the smoke test succeeded: the page shows `error: null` (the wrapper returns the webhook's HTTP status). Check an approved official's inbox for the new-issue email; no message is sent if there are no approved officials with email addresses.
3. Be clear: this button calls the Edge Function directly; it does **not** prove the database trigger is installed.
4. To demonstrate the actual trigger, sign in with an approved resident, open `/resident/report`, enter a clearly marked demo issue, and click **Submit Report** once. Show the success message and the resulting email in an approved official's inbox. This creates a real report and sends email.

## Code to open if asked

- Resend test UI and service: [IntegrationTest.jsx](../src/pages/IntegrationTest.jsx), [integrations.js](../src/services/integrations.js); delivery: [send-test-email/index.ts](../supabase/functions/send-test-email/index.ts).
- REST/RPC requests: [IntegrationTest.jsx](../src/pages/IntegrationTest.jsx); RPC definition and authorization: [016_security_audit_fixes.sql](../supabase/migration/016_security_audit_fixes.sql).
- Webhook smoke-test wrapper: [test-webhook/index.ts](../supabase/functions/test-webhook/index.ts); handler/email delivery: [issue-created-webhook/index.ts](../supabase/functions/issue-created-webhook/index.ts).
- Database trigger setup: [issue_webhook.sql](../supabase/setup/issue_webhook.sql); report submission: [ReportIssue.jsx](../src/pages/ReportIssue.jsx), [issues.js](../src/services/issues.js).
