# Personal Job Search Agent (Phase 1)

A local React + Node.js/Express app that fetches remote software jobs open to candidates in India from the public [Himalayas Remote Jobs API](https://himalayas.app/api).

## What It Does
- Searches Himalayas for India-eligible software roles (**React, Node, MERN, Full-stack, Frontend, Backend**), **fresher**, **graduate**, and **internship** roles.
- Excludes non-software roles and postings asking for **2 or more years** of experience.
- Never treats titles containing `Senior`, `Lead`, `Staff`, `Principal`, `Head`, `Manager`, `Director`, or `CTO` as entry-level (even if tagged otherwise).
- Matches `intern` and `internship` as whole words (so words like `Internal` or `International` do not count).
- Recognizes fresher signals (`fresher`, `new grad`, `graduate trainee`, `trainee`, `0-1 years`, `no experience required`).
- Deduplicates jobs across searches by `guid` and removes expired listings.
- Uses each job's `applicationLink` **unchanged** for the **Apply** button and credits **Himalayas** as the source.
- Caches results in memory (15 min) and applies a 60-second cooldown on manual **Refresh** to respect public rate limits.

## Not Included in Phase 1
- Database, login/authentication, AI scoring, or email notifications.

## How to Run Locally

### 1. Install dependencies (first time only)
```bash
npm run install:all
```

### 2. Optional environment variables
No API key is required. If you want to customize port, cache TTL, refresh cooldown, or add a free Himalayas API key later:
```bash
cp server/.env.example server/.env
```

### 3. Start both backend and frontend
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000` (health check: `http://localhost:5000/api/health`)

Or start them in separate terminals:
```bash
npm run dev:server
npm run dev:client
```
