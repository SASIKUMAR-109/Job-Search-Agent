# Personal Job Search Agent (Phase 2)

A local React + Node.js/Express + MongoDB Atlas app that collects India-eligible software roles from:
- [Himalayas](https://himalayas.app) Remote Jobs API
- [Remote OK](https://remoteok.com) API (follow links, text attribution only, no logo)
- Public **Greenhouse**, **Lever**, and **Ashby** company career feeds (editable in `server/src/config/companies.js`)

## Key Features
- Saves jobs in **MongoDB Atlas** with a unique `dedupeKey` index.
- Deduplicates across sources using **company + title + location**, while keeping different openings from the **same source** separate via `sourceJobId`.
- Tracks `lastSeenAt` and hides jobs that disappear — **only** when that source or company feed succeeded.
- Date filter: **All Dates**, **Today**, **This week**, **This month** using the original publish date (never an updated date). Falls back to `firstSeenAt` and labels the card **`First seen`**.
- Keeps all Phase 1 filters & warnings:
  - Whole-word `intern` / `internship` matching
  - Senior/mid+ title guard (`Senior`, `Lead`, `Staff`, `Principal`, `Head`, `Manager`, `Director`, `CTO`, `Sr.`, `SDE 2`, `SDE II`, `III`, `IV`, etc.)
  - Strict fresher classification (`fresher`, `new grad`, `graduate trainee`, `trainee`, `0-1 years`, `no experience required` — never assumes fresher just because no experience is mentioned)
  - Excludes non-software roles, `2+ years` experience, past-year titles (before 2026), and remote jobs restricted to other countries (e.g., `Remote - US`)
  - **`Check before applying`** warning for unpaid, `"free internship"`, registration fee, or training fee (not hidden)
  - 60-second cooldown on manual **Fetch Latest**

## Not Included in Phase 2
- AI scoring, email notifications, deployment, or login/authentication.

## How to Set Up and Run Locally

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Add your MongoDB Atlas connection string
Copy `server/.env.example` to `server/.env`:
```bash
cp server/.env.example server/.env
```
Open `server/.env` and set:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/job-search-agent?retryWrites=true&w=majority
```
*(In MongoDB Atlas, make sure your IP address is allowed under **Network Access**.)*

### 3. Edit companies (optional)
Add, remove, or toggle `enabled: true/false` in:
```text
server/src/config/companies.js
```

### 4. Start the app
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000` (health check: `http://localhost:5000/api/health`)

Click **Fetch Latest** in the UI to populate MongoDB Atlas from all sources.
