# BarangayFix – Architecture

**Architecture: MONOLITHIC**
**Track: WEB**

BarangayFix is a web app where residents of a barangay report local problems (damaged roads, broken streetlights, garbage, drainage) and barangay officials update the status of each report.

---

## 1. Architecture choice: Monolithic

BarangayFix is **one codebase and one app**: a single React + Vite front end that talks directly to **Supabase** (Auth + PostgreSQL). We run it with one command (`npm run dev`) and deploy it as one static build (`npm run build`).

**Why monolithic fits our system**

- The system is small and has one job: file a report, then track its status. There is no part that needs to scale or deploy on its own, so splitting it into services would add work without any benefit.
- Supabase already provides the "backend" (authentication, database, row-level security). We do not need to write or host our own API server.
- One repo, one `npm install`, one `.env` means every member can run the skeleton on their own PC without extra setup.
- With a small group and a short timeline, one codebase keeps merging and pull requests simple.

---

## 2. Diagram

```mermaid
flowchart LR
    subgraph Browser["Browser (web)"]
        subgraph App["BarangayFix – React + Vite app (monolith)"]
            Router["React Router<br/>(src/main.jsx, src/App.jsx)"]
            Login["Login / Sign up<br/>(src/pages/Login.jsx)"]
            Dash["Dashboard<br/>(placeholder page)"]
            List["Reports list<br/>(placeholder page)"]
            New["New report<br/>(placeholder page)"]
            Lib["Supabase client + roleOf()<br/>(src/lib/supabase.js)"]
            Router --> Login
            Router --> Dash
            Router --> List
            Router --> New
            Login --> Lib
            Dash --> Lib
            List --> Lib
            New --> Lib
        end
    end

    subgraph Supabase["Supabase (group project)"]
        Auth["Supabase Auth<br/>(sign up / log in / log out)"]
        DB[("PostgreSQL<br/>table: reports")]
    end

    Lib -- "VITE_SUPABASE_URL + ANON KEY (.env)" --> Auth
    Lib -- "queries (checked by RLS)" --> DB
    Auth -. "user id + role in JWT" .-> DB
```

**How the parts connect**

1. The user opens the app in the browser. React Router decides which screen to show.
2. Every screen uses the single Supabase client in `src/lib/supabase.js`, which is configured from `.env`.
3. Sign up, log in and log out go to **Supabase Auth**. After login, Supabase returns a session (JWT) that holds the user id and role.
4. Reads and writes to the `reports` table go to **PostgreSQL**. The session decides what each user is allowed to see or change.

---

## 3. Main record: `reports`

Defined in `supabase/migrations/001_init.sql` (Part C).

| # | Field | Type | Purpose |
|---|---|---|---|
| 1 | `id` | `uuid` (primary key, auto-generated) | Unique id of the report |
| 2 | `reporter_id` | `uuid` (foreign key → `auth.users.id`) | The resident who filed the report |
| 3 | `title` | `text` (required) | Short summary, e.g. "Broken streetlight on Purok 3" |
| 4 | `category` | `text` (required) | Type of problem: `road`, `streetlight`, `garbage`, `drainage`, `other` |
| 5 | `description` | `text` | Details and exact location of the problem |
| 6 | `status` | `text` (default `'pending'`) | `pending` → `in_progress` → `resolved` |

> Note for Part C: if the migration uses different field names or values, update this table so the doc and the SQL match. Keep it at 4–6 fields for this checkpoint.

---

## 4. Users and roles

Everyone logs in through Supabase Auth (email + password). The role is stored in the user's `app_metadata.role`. Only an admin (SQL Editor or Supabase dashboard) can set it, so a user cannot make themselves an official. The app reads it with `roleOf(user)` in `src/lib/supabase.js`; a user with no role set is a `resident`.

| Role | Who | What they can do |
|---|---|---|
| `resident` (default) | Any barangay resident who signs up | Sign up, log in, log out. Create reports. View their own reports and the status of each. |
| `official` | Barangay officials, set manually by an admin | Everything a resident can do, plus view all reports and update the `status` of any report. |

**How to make someone an official** (run in the Supabase SQL Editor, using the person's email):

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "official"}'::jsonb
where email = 'official@example.com';
```

The user must log out and log in again for the new role to appear in their session.

---

## 5. Project map

Where each part of the app sits in the folders. Files marked *(Part X)* belong to that part's pull request.

```
it109_ckem1/
├── README.md                     # setup steps + "Who did what" table (Part A)
├── .env.example                  # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (Part B)
├── .gitignore                    # keeps .env out of Git
├── package.json                  # React, React Router, supabase-js, Vite (Part A)
├── vite.config.js
├── eslint.config.js
├── index.html                    # Vite entry page
├── docs/
│   └── architecture.md           # this file (Part E)
├── supabase/
│   └── migrations/
│       └── 001_init.sql          # `reports` table (Part C)
├── public/                       # favicon and static icons
└── src/
    ├── main.jsx                  # mounts the app inside <BrowserRouter> (Part A)
    ├── App.jsx                   # routes and navigation (Parts A and D)
    ├── index.css, App.css        # styles
    ├── lib/
    │   └── supabase.js           # Supabase client + roleOf() (Part B)
    └── pages/
        ├── Login.jsx             # log in / sign up (Part B)
        ├── Dashboard.jsx         # placeholder: summary screen (Part D)
        ├── Reports.jsx           # placeholder: reports list (Part D)
        └── NewReport.jsx         # placeholder: report form (Part D)
```

Screens (modules) and their routes

| Screen | Route | Who sees it | Status in skeleton |
|---|---|---|---|
| Login / Sign up | `/login` | Everyone (logged out) | Working (Part B) |
| Dashboard | `/` | Logged-in users | Placeholder (Part D) |
| Reports list | `/reports` | Logged-in users | Placeholder (Part D) |
| New report | `/reports/new` | Residents | Placeholder (Part D) |
| Log out | button in the navigation | Logged-in users | Working (Part B) |

Features such as filing real reports, photo upload and status updates come after this checkpoint.
