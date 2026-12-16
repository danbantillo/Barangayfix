# BarangayFix API Contract

This document lists only the Supabase REST, Storage, Auth, RPC, and Edge Function webhook endpoints actually implemented or called in this repository.

**Base URL:** `<VITE_SUPABASE_URL>`  
**Common Headers (authenticated requests):**
* `apikey: <VITE_SUPABASE_ANON_KEY>`
* `Authorization: Bearer <access_token>`
* `Content-Type: application/json`

---

## 1. Supabase Auth Endpoints

### 1.1 Sign Up (`supabase.auth.signUp`)
* **Method & Path:** `POST /auth/v1/signup`
* **Caller:** `src/pages/Register.jsx`
* **Sample Request:**
  ```json
  {
    "email": "resident@example.com",
    "password": "StrongPassword#2026!",
    "data": {
      "full_name": "Juan dela Cruz",
      "requested_role": "resident"
    }
  }
  ```
* **Sample Response (`200 OK`):**
  ```json
  {
    "id": "11111111-1111-1111-1111-111111111111",
    "email": "resident@example.com",
    "confirmation_sent_at": "2026-12-09T02:00:00Z"
  }
  ```

### 1.2 Sign In with Password (`supabase.auth.signInWithPassword`)
* **Method & Path:** `POST /auth/v1/token?grant_type=password`
* **Callers:** `src/pages/Login.jsx`, `src/pages/Register.jsx`
* **Sample Request:**
  ```json
  {
    "email": "resident@example.com",
    "password": "StrongPassword#2026!"
  }
  ```
* **Sample Response (`200 OK`):**
  ```json
  {
    "access_token": "<jwt>",
    "token_type": "bearer",
    "expires_in": 3600,
    "user": {
      "id": "11111111-1111-1111-1111-111111111111",
      "email": "resident@example.com"
    }
  }
  ```

### 1.3 Send Email OTP (`supabase.auth.signInWithOtp` / `supabase.auth.resend`)
* **Method & Path:** `POST /auth/v1/otp` or `POST /auth/v1/resend`
* **Caller:** `src/pages/Register.jsx`
* **Sample Request (`/auth/v1/otp`):**
  ```json
  {
    "email": "resident@example.com",
    "create_user": false
  }
  ```
* **Sample Response (`200 OK`):**
  ```json
  {}
  ```

### 1.4 Verify Email OTP (`supabase.auth.verifyOtp`)
* **Method & Path:** `POST /auth/v1/verify`
* **Caller:** `src/pages/Register.jsx`
* **Sample Request:**
  ```json
  {
    "email": "resident@example.com",
    "token": "123456",
    "type": "signup"
  }
  ```
* **Sample Response (`200 OK`):**
  ```json
  {
    "access_token": "<jwt>",
    "token_type": "bearer",
    "user": {
      "id": "11111111-1111-1111-1111-111111111111",
      "email": "resident@example.com"
    }
  }
  ```

### 1.5 Sign Out (`supabase.auth.signOut`)
* **Method & Path:** `POST /auth/v1/logout`
* **Callers:** `src/App.jsx`, `src/pages/AdminApp.jsx`, `src/pages/Login.jsx`, `src/pages/PendingApproval.jsx`, `src/pages/Register.jsx`
* **Sample Request:** Empty body with `Authorization: Bearer <access_token>`.
* **Sample Response (`204 No Content`):** Empty body.

---

## 2. REST Endpoints (Supabase PostgREST)

### 2.1 `issues` — List / Read Reports
* **Method & Path:** `GET /rest/v1/issues?select=*&order=created_at.desc` (also filtered by `id=eq.<id>`, `user_id=eq.<uuid>`, `assigned_to=eq.<uuid>`, or `limit=3` / `limit=6`)
* **Callers:** `src/pages/CommunityBoard.jsx`, `src/pages/MyReports.jsx`, `src/pages/admin/AssignReports.jsx`, `src/pages/admin/OfficerAssigned.jsx`, `src/pages/admin/AdminDashboard.jsx`, `src/components/IssueDetailsModal.jsx`, `src/App.jsx`, `src/pages/AdminApp.jsx`, `src/pages/IntegrationTest.jsx`
* **Sample Request (`IntegrationTest.jsx`):**
  `GET /rest/v1/issues?select=id,title,status,created_at&limit=3`
* **Sample Response (`200 OK`):**
  ```json
  [
    {
      "id": 12,
      "title": "Broken streetlight near Purok 4",
      "status": "Pending",
      "created_at": "2026-12-09T01:30:00Z"
    }
  ]
  ```
* The Integration Test page additionally performs an admin-only temporary issue create/read/update/delete smoke test. It requests `Prefer: return=representation` to verify rows and attempts a user-scoped cleanup. The insert may trigger real email; run only against a test project.

### 2.2 `issues` — Create Report
* **Method & Path:** `POST /rest/v1/issues`
* **Caller:** `src/pages/ReportIssue.jsx`
* **Sample Request:**
  ```json
  {
    "title": "Broken streetlight near Purok 4",
    "description": "The post light has been out for three nights.",
    "location": "Purok 4, Brgy. Ampayon",
    "category": "Streetlight",
    "user_id": "11111111-1111-1111-1111-111111111111",
    "status": "Pending",
    "photo_path": "11111111-1111-1111-1111-111111111111/photo.jpg"
  }
  ```
* **Sample Response (`201 Created`):** Empty body (default `Prefer: return=minimal`).

### 2.3 `issues` — Update Report Status
* **Method & Path:** `PATCH /rest/v1/issues?id=eq.<issue_id>`
* **Caller:** `src/components/IssueDetailsModal.jsx` (RLS restricts updates to `status` by approved admins or the assigned approved staff member)
* **Sample Request:**
  ```json
  {
    "status": "In Progress"
  }
  ```
* **Sample Response (`204 No Content`):** Empty body.

### 2.4 `issues` — Delete Own Report
* **Method & Path:** `DELETE /rest/v1/issues?id=eq.<issue_id>&user_id=eq.<user_id>&select=id`
* **Caller:** `src/pages/MyReports.jsx`
* **Sample Response (`200 OK` with `Prefer: return=representation`):**
  ```json
  [
    { "id": 12 }
  ]
  ```

### 2.5 `issue_updates` — Read & Create Timeline Entries
* **Read:** `GET /rest/v1/issue_updates?select=*&issue_id=eq.<issue_id>&order=created_at.asc`
* **Create:** `POST /rest/v1/issue_updates?select=*`
* **Caller:** `src/components/IssueDetailsModal.jsx`
* **Sample Request (`POST`):**
  ```json
  {
    "issue_id": 12,
    "user_id": "22222222-2222-2222-2222-222222222222",
    "author_name": "Officer Reyes",
    "author_role": "staff",
    "caption": "Inspection team dispatched.",
    "photo_url": null,
    "status_change": "In Progress"
  }
  ```
* **Sample Response (`201 Created`):**
  ```json
  {
    "id": 45,
    "issue_id": 12,
    "user_id": "22222222-2222-2222-2222-222222222222",
    "author_name": "Officer Reyes",
    "author_role": "staff",
    "caption": "Inspection team dispatched.",
    "photo_url": null,
    "status_change": "In Progress",
    "created_at": "2026-12-09T02:15:00Z"
  }
  ```

### 2.6 `profiles` — Read Own / All Profiles (Admin)
* **Method & Path:** `GET /rest/v1/profiles?select=...` (by `id=eq.<user_id>` or full list ordered by `created_at.desc` for admins)
* **Callers:** `src/AuthGate.jsx`, `src/pages/Login.jsx`, `src/pages/admin/VerifyUsers.jsx`, `src/pages/admin/AllUsers.jsx`, `src/pages/admin/AdminDashboard.jsx`
* **Sample Request:**
  `GET /rest/v1/profiles?select=role,verification_status&id=eq.11111111-1111-1111-1111-111111111111`
* **Sample Response (`200 OK`):**
  ```json
  {
    "role": "resident",
    "verification_status": "approved"
  }
  ```

### 2.7 `profiles` — Update Own Editable Profile Fields
* **Method & Path:** `PATCH /rest/v1/profiles?id=eq.<user_id>&select=id`
* **Callers:** `src/pages/Register.jsx`, `src/pages/ProfileSettings.jsx`, `src/pages/PendingApproval.jsx`
* **Sample Request (`ProfileSettings.jsx`):**
  ```json
  {
    "full_name": "Juan dela Cruz",
    "address": "Purok 4, Brgy. Ampayon, Butuan City",
    "avatar_url": "https://<project>.supabase.co/storage/v1/object/public/avatars/11111111-1111-1111-1111-111111111111/profile-1733710000000.jpg"
  }
  ```
* **Sample Response (`200 OK`):**
  ```json
  { "id": "11111111-1111-1111-1111-111111111111" }
  ```

### 2.8 `staff_directory` — Read Approved Staff / Admin Directory
* **Method & Path:** `GET /rest/v1/staff_directory?select=id,full_name,role`
* **Callers:** `src/pages/admin/AssignReports.jsx`, `src/components/IssueDetailsModal.jsx`
* **Sample Response (`200 OK`):**
  ```json
  [
    {
      "id": "22222222-2222-2222-2222-222222222222",
      "full_name": "Officer Reyes",
      "role": "staff"
    }
  ]
  ```

### 2.9 `notifications` — Read & Mark Read
* **Read:** `GET /rest/v1/notifications?select=*&user_id=eq.<user_id>&order=created_at.desc&limit=20`
* **Update:** `PATCH /rest/v1/notifications?id=eq.<notif_id>` (or `?user_id=eq.<user_id>`)
* **Caller:** `src/components/NotificationBell.jsx`
* **Sample Request (`PATCH`):**
  ```json
  { "read": true }
  ```
* **Sample Response (`204 No Content`):** Empty body.

---

## 3. Storage Endpoints (Supabase Storage)

* `POST /storage/v1/object/avatars/<user_id>/<file>` — Upload profile avatar (`src/pages/Register.jsx`, `src/pages/ProfileSettings.jsx`).
* `POST /storage/v1/object/proofs/<user_id>/<file>` — Upload private proof document (`src/pages/Register.jsx`, `src/pages/PendingApproval.jsx`).
* `POST /storage/v1/object/sign/proofs/<user_id>/<file>` — Create 120s signed URL for admin review (`src/pages/admin/VerifyUsers.jsx`).
* `POST /storage/v1/object/issue-photos/<user_id>/<file>` — Upload report or update photo (`src/pages/ReportIssue.jsx`, `src/components/IssueDetailsModal.jsx`).

---

## 4. PostgreSQL RPC Endpoints

### 4.1 `admin_update_profile`
* **Method & Path:** `POST /rest/v1/rpc/admin_update_profile`
* **Definition:** `supabase/migration/013_revoke_unapproved_access.sql`
* **Callers:** `src/pages/admin/VerifyUsers.jsx`, `src/pages/admin/AllUsers.jsx`
* **Sample Request:**
  ```json
  {
    "target_profile_id": "11111111-1111-1111-1111-111111111111",
    "new_role": "staff",
    "new_verification_status": "approved"
  }
  ```
* **Sample Response (`204 No Content`):** Empty body (raises error if caller is not an approved admin).

### 4.2 `admin_assign_issue`
* **Method & Path:** `POST /rest/v1/rpc/admin_assign_issue`
* **Definition:** `supabase/migration/014_report_notifications_and_assignment.sql`
* **Caller:** `src/pages/admin/AssignReports.jsx`
* **Sample Request:**
  ```json
  {
    "target_issue_id": 12,
    "target_staff_id": "22222222-2222-2222-2222-222222222222",
    "new_status": "In Progress"
  }
  ```
* **Sample Response (`204 No Content`):** Empty body.

### 4.3 `create_issue_notification`
* **Method & Path:** `POST /rest/v1/rpc/create_issue_notification`
* **Definition:** `supabase/migration/013_revoke_unapproved_access.sql`
* **Callers:** `src/pages/admin/AssignReports.jsx`, `src/components/IssueDetailsModal.jsx`
* **Sample Request:**
  ```json
  {
    "target_user_id": "11111111-1111-1111-1111-111111111111",
    "notification_title": "Officer Assigned to Your Report",
    "notification_message": "Barangay Officer Reyes has been assigned to your report.",
    "target_issue_id": 12
  }
  ```
* **Sample Response (`204 No Content`):** Empty body.

### 4.4 `getDailySummary`
* **Method & Path:** `POST /rest/v1/rpc/getDailySummary`
* **Definition:** `supabase/migration/025_admin_daily_summary_persistent_email_limit.sql` (replaces the earlier function in migrations 015 and 016)
* **Caller:** `src/pages/IntegrationTest.jsx`
* **Authorization:** Approved administrators only. The function raises an authorization error for residents, unapproved users, and staff.
* **Sample Request:**
  ```json
  {}
  ```
* **Sample Response (`200 OK`):**
  ```json
  {
    "new_users": 2,
    "new_reports": 4,
    "pending_verifications": 1
  }
  ```

### 4.5 `consume_email_test_rate_limit`
* **Method & Path:** `POST /rest/v1/rpc/consume_email_test_rate_limit`
* **Definition:** `supabase/migration/025_admin_daily_summary_persistent_email_limit.sql`
* **Intended caller:** `send-test-email` Edge Function. Authenticated users can invoke the RPC, but it derives the caller ID from `auth.uid()` and can reserve only that user's quota. The backing table has no client grants.
* **Sample Request:** `{}`.
* **Response:** `true` when the request reserves the caller's one-per-60-second slot; `false` when the caller is still rate-limited.

---

## 6. Webhook Endpoint (Supabase Edge Function)

### 6.1 Issue Created Webhook (`issue-created-webhook`)
* **Method & Path:** `POST /functions/v1/issue-created-webhook`
* **Implementation:** `supabase/functions/issue-created-webhook/index.ts`
* **Caller:** Supabase Database Webhook (`issues` `INSERT`) & `src/pages/IntegrationTest.jsx`
* **Required Header:** `x-webhook-secret: <WEBHOOK_SECRET>`
* **Sample Request:**
  ```json
  {
    "type": "INSERT",
    "table": "issues",
    "record": {
      "id": 12,
      "title": "Broken streetlight near Purok 4",
      "category": "Streetlight",
      "location": "Purok 4, Brgy. Ampayon"
    }
  }
  ```
* **Sample Response (`200 OK`):**
  ```json
  {
    "ok": true,
    "delivered": 2,
    "emailId": "re_123456789"
  }
  ```
* **Sample Error Responses:**
  * `401 Unauthorized` (missing or wrong `x-webhook-secret`):
    ```json
    { "error": "Unauthorized: invalid or missing webhook secret" }
    ```
  * `400 Bad Request` (invalid payload):
    ```json
    { "error": "Expected an issues INSERT webhook payload" }
    ```

### 6.2 Resend Test Email (`send-test-email`)
* **Method & Path:** `POST /functions/v1/send-test-email`
* **Implementation:** `supabase/functions/send-test-email/index.ts`
* **Caller:** `src/pages/IntegrationTest.jsx` through `src/services/integrations.js`
* **Authentication:** Supabase user JWT; the function sends only to that user's email address.
* **Request body:** `{}`. This sends a real email and is rate-limited to one request per user per 60 seconds by the persistent `consume_email_test_rate_limit` database function.
* **Success response (`200 OK`):**
  ```json
  {
    "ok": true,
    "message": "Test email sent",
    "provider": {
      "request": {
        "method": "POST",
        "url": "https://api.resend.com/emails",
        "headers": {
          "Authorization": "Bearer [redacted]",
          "Content-Type": "application/json"
        },
        "body": {
          "to": ["[redacted signed-in account email]"],
          "subject": "[BarangayFix] Test email"
        }
      },
      "response": {
        "status": 200,
        "statusText": "OK",
        "body": { "id": "re_123456789" }
      }
    }
  }
  ```
* Failure responses include the Edge Function status, redacted provider request, and safe provider status/body summary when Resend responds. Network failures report a provider error without exposing the API key.

### 6.3 Integration Test Webhook Wrapper (`test-webhook`)
* **Method & Path:** `POST /functions/v1/test-webhook`
* **Implementation:** `supabase/functions/test-webhook/index.ts`
* **Caller:** Approved admin/staff through `src/pages/IntegrationTest.jsx` and `src/services/integrations.js`
* **Authentication:** Caller JWT and an approved official role. The wrapper sends its server-side `WEBHOOK_SECRET` only to `issue-created-webhook`.
* **Request body:** `{}`. It forwards a synthetic issue event and may send real email to approved officials.
* **Response:** The HTTP status matches the downstream webhook status. The JSON body contains the forwarded request with the secret redacted, plus the downstream response status, status text, and body. If the downstream call cannot be reached, the wrapper returns `502` with a safe error message.
