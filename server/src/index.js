import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectToDatabase, getDbStatus } from './db/connect.js';
import { Job } from './models/Job.js';
import { FetchRun } from './models/FetchRun.js';
import { Profile } from './models/Profile.js';
import { BlockedCompany } from './models/BlockedCompany.js';
import { COMPANIES } from './config/companies.js';
import { buildCompanyKey } from './utils/jobNormalizer.js';
import {
  computeProfileHash,
  loadLocalResume,
  sanitizeResumeText,
  saveLocalResume,
} from './utils/resumeSanitizer.js';
import {
  getConfiguredModel,
  isGeminiConfigured,
  scoreJobsBatch,
} from './services/geminiService.js';
import {
  FETCH_RUN_KEY,
  REFRESH_COOLDOWN_MS,
  getCooldownRemainingSeconds,
  syncAllSources,
} from './services/syncService.js';

const app = express();
const PORT = Number.parseInt(process.env.PORT || '5000', 10) || 5000;
let scoringInProgress = false;

app.use(cors());
// Allow up to 10MB JSON payloads for local PDF resume uploads.
app.use(express.json({ limit: '10mb' }));

function ensureDbConnected(_req, res, next) {
  const db = getDbStatus();
  if (!db.connected) {
    return res.status(503).json({
      error: db.configured
        ? `Could not connect to MongoDB Atlas: ${db.error}`
        : 'MongoDB Atlas is not configured yet. Add your MONGODB_URI to server/.env and restart the backend.',
      dbConfigured: db.configured,
      dbConnected: false,
    });
  }
  return next();
}

function getDateCutoff(dateFilter) {
  const now = new Date();
  if (dateFilter === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (dateFilter === 'week') {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (dateFilter === 'month') {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return null;
}

function normalizeSkillsInput(skillsInput) {
  const list = Array.isArray(skillsInput)
    ? skillsInput
    : String(skillsInput || '').split(/[,;\n]+/);
  return [...new Set(list.map((s) => String(s || '').trim()).filter(Boolean))];
}

async function getHydratedProfile() {
  const doc = await Profile.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default', skills: [], fullNameToRedact: '' } },
    { upsert: true, new: true }
  ).lean();

  const resume = await loadLocalResume();
  const sanitizedResume = resume.exists
    ? sanitizeResumeText(resume.rawText, { fullName: doc.fullNameToRedact || '' })
    : '';
  const profileHash =
    resume.exists || (doc.skills || []).length > 0
      ? computeProfileHash(sanitizedResume, doc.skills || [])
      : null;

  if (
    doc.profileHash !== profileHash ||
    doc.resumeFileName !== resume.fileName ||
    String(doc.resumeUpdatedAt || '') !== String(resume.updatedAt || '')
  ) {
    await Profile.updateOne(
      { key: 'default' },
      {
        $set: {
          profileHash,
          resumeFileName: resume.fileName,
          resumeUpdatedAt: resume.updatedAt,
        },
      }
    );
  }

  return {
    skills: doc.skills || [],
    fullNameToRedact: doc.fullNameToRedact || '',
    hasResume: resume.exists,
    resumeFileName: resume.fileName,
    resumeUpdatedAt: resume.updatedAt,
    profileHash,
    sanitizedPreview: sanitizedResume,
    geminiConfigured: isGeminiConfigured(),
    geminiModel: getConfiguredModel(),
  };
}

function buildJobFilterQuery(params = {}, blockedKeys = []) {
  const roleFilter =
    typeof params.role === 'string' ? params.role.trim().toLowerCase() : 'all';
  const levelFilter =
    typeof params.level === 'string'
      ? params.level.trim().toLowerCase()
      : 'intern-entry';
  const locationFilter =
    typeof params.location === 'string'
      ? params.location.trim().toLowerCase()
      : 'all';
  const dateFilter =
    typeof params.date === 'string' ? params.date.trim().toLowerCase() : 'all';
  const sourceFilter =
    typeof params.source === 'string' ? params.source.trim().toLowerCase() : 'all';

  const query = { isActive: true };

  if (blockedKeys.length > 0) {
    query.companyKey = { $nin: blockedKeys };
  }

  if (roleFilter && roleFilter !== 'all') {
    query.matchedRoles = roleFilter;
  }

  if (levelFilter === 'intern-entry' || levelFilter === 'preferred-only') {
    query.isPreferredLevel = true;
    query.isSeniorTitle = false;
  }

  if (locationFilter === 'india') {
    query.isIndiaSpecific = true;
  }

  const cutoff = getDateCutoff(dateFilter);
  if (cutoff) {
    query.effectiveDate = { $gte: cutoff };
  }

  if (sourceFilter && sourceFilter !== 'all') {
    query.sources = {
      $elemMatch: {
        provider: sourceFilter,
        active: true,
      },
    };
  }

  return query;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'job-search-agent-server',
    db: getDbStatus(),
    geminiConfigured: isGeminiConfigured(),
    geminiModel: getConfiguredModel(),
  });
});

app.get('/api/companies', (_req, res) => {
  res.json({ companies: COMPANIES });
});

// --- Profile & Local Resume (PII-sanitized before Gemini) ---

app.get('/api/profile', ensureDbConnected, async (_req, res, next) => {
  try {
    const profile = await getHydratedProfile();
    res.json(profile);
  } catch (err) {
    next(err);
  }
});

app.put('/api/profile', ensureDbConnected, async (req, res, next) => {
  try {
    const skills = normalizeSkillsInput(req.body?.skills);
    const fullNameToRedact =
      typeof req.body?.fullNameToRedact === 'string'
        ? req.body.fullNameToRedact.trim()
        : '';

    await Profile.findOneAndUpdate(
      { key: 'default' },
      { $set: { skills, fullNameToRedact } },
      { upsert: true, new: true }
    );

    const profile = await getHydratedProfile();
    res.json(profile);
  } catch (err) {
    next(err);
  }
});

app.post('/api/profile/resume', ensureDbConnected, async (req, res, next) => {
  try {
    const fileName =
      typeof req.body?.fileName === 'string' ? req.body.fileName : 'resume.txt';
    const content = req.body?.content;
    const isBase64 = Boolean(req.body?.isBase64);

    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Resume content is required.' });
    }

    await saveLocalResume({ fileName, content, isBase64 });
    const profile = await getHydratedProfile();
    res.json(profile);
  } catch (err) {
    next(err);
  }
});

// --- Blocked Companies ---

app.get('/api/blocked-companies', ensureDbConnected, async (_req, res, next) => {
  try {
    const blocked = await BlockedCompany.find({}).sort({ blockedAt: -1 }).lean();
    res.json({ blockedCompanies: blocked });
  } catch (err) {
    next(err);
  }
});

app.post('/api/blocked-companies', ensureDbConnected, async (req, res, next) => {
  try {
    const companyName = String(req.body?.companyName || '').trim();
    const reason = String(req.body?.reason || '').trim();

    if (!companyName) {
      return res.status(400).json({ error: 'Company name is required.' });
    }
    if (!reason) {
      return res.status(400).json({ error: 'Please provide a reason for blocking.' });
    }

    const companyKey = buildCompanyKey(companyName);
    if (!companyKey) {
      return res.status(400).json({ error: 'Invalid company name.' });
    }

    const doc = await BlockedCompany.findOneAndUpdate(
      { companyKey },
      {
        $set: {
          companyKey,
          companyName,
          reason,
          blockedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    ).lean();

    res.status(201).json({ blockedCompany: doc });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/blocked-companies/:companyKey', ensureDbConnected, async (req, res, next) => {
  try {
    const companyKey = decodeURIComponent(req.params.companyKey || '').trim();
    await BlockedCompany.deleteOne({ companyKey });
    res.json({ ok: true, companyKey });
  } catch (err) {
    next(err);
  }
});

// --- Multi-source Fetch ---

app.post('/api/fetch', ensureDbConnected, async (_req, res, next) => {
  try {
    const result = await syncAllSources({ force: true });
    res.json({
      skipped: result.skipped,
      cooldownActive: result.cooldownActive,
      cooldownRemainingSeconds: result.cooldownRemainingSeconds,
      refreshCooldownSeconds: result.refreshCooldownSeconds,
      fetchedAt: result.summary?.finishedAt || null,
      warnings: result.summary?.warnings || [],
      sourceStatuses: result.summary?.sourceStatuses || [],
      stats: result.summary?.stats || null,
    });
  } catch (err) {
    next(err);
  }
});

// --- Gemini Match Scoring (filtered, unblocked, once per profileHash, intern/fresher first) ---

app.post('/api/score', ensureDbConnected, async (req, res, next) => {
  if (scoringInProgress) {
    return res.status(409).json({
      error: 'Scoring is already running. Please wait for the current batch to finish.',
    });
  }

  scoringInProgress = true;
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured yet. Add it to server/.env and restart the backend.',
      });
    }

    const profile = await getHydratedProfile();
    if (!profile.hasResume && profile.skills.length === 0) {
      return res.status(400).json({
        error: 'Upload/paste your resume or add skills in Resume & Skills before scoring.',
      });
    }

    const blockedDocs = await BlockedCompany.find({}, { companyKey: 1 }).lean();
    const blockedKeys = blockedDocs.map((d) => d.companyKey);
    const query = buildJobFilterQuery(req.body || {}, blockedKeys);

    // Spend free-tier quota on internships and fresher jobs first.
    const matchingJobs = await Job.find(query)
      .sort({ priorityRank: 1, effectiveDate: -1 })
      .lean();

    const queue = matchingJobs.filter(
      (job) => job.matchScore === null || job.scoredProfileHash !== profile.profileHash
    );

    if (queue.length === 0) {
      return res.json({
        model: getConfiguredModel(),
        totalQueued: 0,
        scored: 0,
        failed: 0,
        remaining: 0,
        alreadyUpToDate: matchingJobs.length,
        rateLimitHit: false,
        message: 'All filtered jobs are already scored for your current resume and skills.',
        results: [],
      });
    }

    const batchResult = await scoreJobsBatch({
      jobs: queue,
      sanitizedResume: profile.sanitizedPreview,
      skills: profile.skills,
      onScored: async (job, outcome) => {
        await Job.updateOne(
          { dedupeKey: job.dedupeKey },
          {
            $set: {
              matchScore: outcome.score,
              matchReason: outcome.reason,
              scoredProfileHash: profile.profileHash,
              scoredAt: new Date(),
            },
          }
        );
      },
    });

    res.json({
      ...batchResult,
      alreadyUpToDate: matchingJobs.length - queue.length,
    });
  } catch (err) {
    next(err);
  } finally {
    scoringInProgress = false;
  }
});

// --- Read Jobs ---

app.get('/api/jobs', ensureDbConnected, async (req, res, next) => {
  try {
    const sortMode =
      typeof req.query.sort === 'string' ? req.query.sort.trim().toLowerCase() : 'priority';

    const [blockedDocs, profile, lastRun, cooldownRemainingSeconds] = await Promise.all([
      BlockedCompany.find({}, { companyKey: 1 }).lean(),
      getHydratedProfile(),
      FetchRun.findOne({ key: FETCH_RUN_KEY }).lean(),
      getCooldownRemainingSeconds(),
    ]);

    const blockedKeys = blockedDocs.map((d) => d.companyKey);
    const query = buildJobFilterQuery(req.query, blockedKeys);

    const jobs = await Job.find(query)
      .sort({ priorityRank: 1, effectiveDate: -1 })
      .lean();

    const shapedJobs = jobs.map((job) => {
      const hasScore = typeof job.matchScore === 'number';
      const scoreIsStale =
        hasScore && Boolean(profile.profileHash) && job.scoredProfileHash !== profile.profileHash;

      return {
        id: job.dedupeKey,
        title: job.title,
        companyName: job.companyName,
        companyKey: job.companyKey || buildCompanyKey(job.companyName),
        companyLogo: job.companyLogo,
        locationLabel: job.locationLabel,
        locationRestrictions: job.locationRestrictions,
        isIndiaSpecific: job.isIndiaSpecific,
        employmentType: job.employmentType,
        seniority: job.seniority,
        matchedRoles: job.matchedRoles,
        hasDescription: Boolean(job.descriptionSnippet),
        publishedAt: job.publishedAt,
        firstSeenAt: job.firstSeenAt,
        effectiveDate: job.effectiveDate,
        dateIsFirstSeen: Boolean(job.dateIsFirstSeen),
        lastSeenAt: job.lastSeenAt,
        applicationLink: job.applicationLink,
        primaryProvider: job.primaryProvider,
        sources: (job.sources || []).filter((s) => s.active !== false),
        tier: job.tier,
        levelLabel: job.levelLabel,
        isPreferredLevel: job.isPreferredLevel,
        isSeniorTitle: job.isSeniorTitle,
        checkBeforeApplying: job.checkBeforeApplying,
        cautionReasons: job.cautionReasons,
        matchScore: hasScore ? job.matchScore : null,
        matchReason: job.matchReason || null,
        scoredAt: job.scoredAt || null,
        scoreIsStale,
      };
    });

    if (sortMode === 'score') {
      shapedJobs.sort((a, b) => {
        const aScored = typeof a.matchScore === 'number';
        const bScored = typeof b.matchScore === 'number';
        if (aScored && !bScored) return -1;
        if (!aScored && bScored) return 1;
        if (aScored && bScored && b.matchScore !== a.matchScore) {
          return b.matchScore - a.matchScore;
        }
        return 0; // preserve priorityRank + effectiveDate order from MongoDB
      });
    }

    const unscoredFilteredCount = shapedJobs.filter(
      (j) => j.matchScore === null || j.scoreIsStale
    ).length;

    res.json({
      fetchedAt: lastRun?.finishedAt || null,
      hasEverFetched: Boolean(lastRun),
      cooldownRemainingSeconds,
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      warnings: lastRun?.warnings || [],
      sourceStatuses: lastRun?.sourceStatuses || [],
      blockedCount: blockedKeys.length,
      unscoredFilteredCount,
      geminiConfigured: profile.geminiConfigured,
      geminiModel: profile.geminiModel,
      stats: {
        ...(lastRun?.stats || {}),
        returnedCount: shapedJobs.length,
      },
      jobs: shapedJobs,
    });
  } catch (err) {
    next(err);
  }
});

app.use((err, _req, res, _next) => {
  const statusCode = Number.isInteger(err.statusCode) ? err.statusCode : 500;
  res.status(statusCode).json({
    error: err.message || 'An unexpected error occurred.',
    details: err.details || undefined,
  });
});

async function start() {
  await connectToDatabase();
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Job Search Agent backend running at http://localhost:${PORT}`);
  });
}

start();
