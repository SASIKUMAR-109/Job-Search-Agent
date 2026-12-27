# Personal Job Search Agent (Phase 3)

A local React + Node.js/Express + MongoDB Atlas app that aggregates India-eligible software jobs from **Himalayas**, **Remote OK**, **Greenhouse**, **Lever**, and **Ashby**, matches them against your sanitized resume and editable skills list using **Gemini**, and lets you block companies with a reason.

## Phase 3 Features
- **Resume & Skills Matching (0–100 + one-line reason):**
  - Uses the official `@google/genai` SDK on the free tier.
  - Default model: `gemini-3.5-flash-lite` (verified stable & free tier on `ai.google.dev`; configurable via `GEMINI_MODEL`).
  - Scores **only** jobs that pass the current filters and are **not** blocked, **once each** per resume/skills SHA-256 hash.
  - Rescores only when your resume or skills change.
  - Scores **internships and fresher jobs first** to spend free-tier quota on the best roles.
  - Stops immediately on `429` / `RESOURCE_EXHAUSTED`, preserves all saved scores, and resumes with remaining unscored jobs later.
  - Treats job descriptions as **untrusted plain data** (ignores prompt instructions embedded in descriptions).
  - Keeps requirements/qualifications sections of long descriptions (`extractRelevantDescription`).
  - Checks fresher/experience/graduation-year eligibility and scores mismatches low with the reason stated.
- **Privacy & PII Removal:**
  - Removes your **name**, **email**, **phone**, **address/PIN**, **LinkedIn**, **GitHub**, and **portfolio links** before sending resume text to Gemini.
  - Preview the exact sanitized text in **Resume & Skills Profile** before scoring.
  - Raw resume files live in `server/data/` (ignored by Git).
- **Block & Unblock Companies:**
  - Block any company from a job card with a reason; its jobs are hidden and skipped during scoring.
  - Unblock anytime from the **Blocked Companies** panel.
- **Sort by Match Score:** Toggle between **Match Score** and **Priority & Date**.

## Setup

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Configure `server/.env`
Copy `server/.env.example` to `server/.env` (if you don't already have it) and add:
```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/job-search-agent?retryWrites=true&w=majority
GEMINI_API_KEY=<your-free-google-ai-studio-key>
# Optional (defaults shown):
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_DELAY_MS=5000
```
Get a free `GEMINI_API_KEY` at `https://aistudio.google.com/apikey`.

### 3. Add your resume (kept out of Git)
Either:
- Open **Resume & Skills Profile** in the UI to upload a `.pdf`/`.txt`/`.md` resume or paste text, **OR**
- Place `resume.txt`, `resume.md`, or `resume.pdf` directly inside `server/data/`.

### 4. Start the app
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
