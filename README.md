# BarangayFix

A web app where residents of a barangay report local problems (damaged roads, broken streetlights, garbage, drainage) and barangay officials update their status. Monolithic React + Vite app on Supabase. See [docs/architecture.md](docs/architecture.md).

## Setup (fresh clone)

Requirements: [Node.js](https://nodejs.org) 20.19+ or 22.12+ (needed by Vite 8), Git.

```bash
git clone https://github.com/Caeilanlightwood77/it109_ckem1.git
cd it109_ckem1
git checkout ckem1-barangayfix
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Already cloned? Get the latest instead (run this inside the `it109_ckem1` folder):

```bash
git switch ckem1-barangayfix
git pull
npm install
```

Open `.env` and paste the group's Supabase values (ask the Part B owner, or Supabase → Project Settings → API):

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Then run:

```bash
npm run dev
```

Open http://localhost:5173, click **Sign up**, then log in.

### Supabase setup (once per group, Part B / Part C owners)

1. Create a project at https://supabase.com.
2. SQL Editor → paste `supabase/migrations/001_init.sql` → Run.
3. Authentication → Sign In / Providers → Email is on. For quick testing you may turn off **Confirm email**; otherwise each new user must click the link in their email before logging in.
4. To make someone an official, see "Users and roles" in `docs/architecture.md`.

Never commit `.env` (it is in `.gitignore`).

## Who did what

| Member | GitHub username | Part | PR # |
|---|---|---|---|
| Anthony Adlawon | daijoubu-desuka | A – App skeleton | #3 |
| Anthony Adlawon | daijoubu-desuka | B – Supabase and login | #4 |
| Bantillo Daniel | danbantillo | C – Database | #12 |
| Bantillo Daniel | danbantillo | D – Screens (placeholder pages + navigation) | #11 |
| Franz Jedd M. Abejay | FranzJedd-Abejay | E – Architecture docs | #1 |
