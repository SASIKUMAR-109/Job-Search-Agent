import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { getDbStatus } from './db/connect.js';
import { Job } from './models/Job.js';
import { FetchRun } from './models/FetchRun.js';
import { Profile } from './models/Profile.js';
import { BlockedCompany } from './models/BlockedCompany.js';
import { COMPANIES } from './config/companies.js';
import { buildCompanyKey } from './utils/jobNormalizer.js';
import {
  computeProfileHash,
  extractTextFromPdfBuffer,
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
import {
  handleAuthStatus,
  handleLogin,
  handleLogout,
  requireAuth,
} from './middleware/auth.js';

const NEW_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours
let scoringInProgress = false;

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(cookieParser());
// Allow up to 10MB JSON payloads for PDF resume uploads.
app.use(express.json({ limit: '10mb' }));

// Discourage search engine indexing on API responses.
app.use((_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

function ensureDbConnected(_req, res, next) {
  const db = getDbStatus();
  if (!db.connected) {
    return res.status(503).json({
      error: db.configured
        ? `Could not connect to MongoDB Atlas: ${db.error}`
        : 'MongoDB Atlas is not configured yet. Add your MONGODB_URI to environment variables.',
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

/**
 * Loads profile metadata + ONLY the redacted resume text from MongoDB Atlas.
 * Locally (when not running on Vercel), migrates an existing server/data/resume.* file
 * into Atlas's sanitizedResumeText once so online runs can read it.
 */
export async function getHydratedProfile() {
  const doc = await Profile.findOneAndUpdate(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        skills: [],
        fullNameToRedact: '',
        sanitizedResumeText: '',
      },
    },
    { upsert: true, new: true }
  ).lean();

  let sanitizedResume = doc.sanitizedResumeText || '';
  let resumeFileName = doc.resumeFileName || null;
  let resumeUpdatedAt = doc.resumeUpdatedAt || null;

  // On local laptop only, read server/data/ if Atlas doesn't have redacted text yet.
  if (!process.env.VERCEL && !sanitizedResume) {
    try {
      const localResume = await loadLocalResume();
      if (localResume.exists && localResume.rawText) {
        sanitizedResume = sanitizeResumeText(localResume.rawText, {
          fullName: doc.fullNameToRedact || '',
        });
        resumeFileName = localResume.fileName;
        resumeUpdatedAt = localResume.updatedAt;
      }
    } catch {
      // Ignore local file errors; Atlas remains source of truth.
    }
  }

  const profileHash =
    sanitizedResume || (doc.skills || []).length > 0
      ? computeProfileHash(sanitizedResume, doc.skills || [])
      : null;

  if (
    doc.profileHash !== profileHash ||
    doc.sanitizedResumeText !== sanitizedResume ||
    doc.resumeFileName !== resumeFileName
  ) {
    await Profile.updateOne(
      { key: 'default' },
      {
        $set: {
          profileHash,
          sanitizedResumeText: sanitizedResume,
          resumeFileName,
          resumeUpdatedAt,
        },
      }
    );
  }

  return {
    skills: doc.skills || [],
    fullNameToRedact: doc.fullNameToRedact || '',
    hasResume: Boolean(sanitizedResume),
    resumeFileName,
    resumeUpdatedAt,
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
  const onlyNew =
    params.onlyNew === 'true' || params.onlyNew === true;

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

  if (onlyNew) {
    query.firstSeenAt = { $gte: new Date(Date.now() - NEW_WINDOW_MS) };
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

// --- Public minimal health & auth endpoints ---

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/status', handleAuthStatus);
app.post('/api/auth/login', handleLogin);
app.post('/api/auth/logout', handleLogout);

// --- Everything below requires password authentication when APP_PASSWORD is set (and always on Vercel) ---
app.use('/api', requireAuth);

app.get('/api/companies', (_req, res) => {
  res.json({ companies: COMPANIES });
});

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

    const existing = await Profile.findOne({ key: 'default' }).lean();
    // If local resume file exists (on laptop), re-sanitize with the updated name.
    let sanitizedResumeText = existing?.sanitizedResumeText || '';
    if (!process.env.VERCEL) {
      try {
        const localResume = await loadLocalResume();
        if (localResume.exists && localResume.rawText) {
          sanitizedResumeText = sanitizeResumeText(localResume.rawText, {
            fullName: fullNameToRedact,
          });
        } else if (sanitizedResumeText && fullNameToRedact) {
          sanitizedResumeText = sanitizeResumeText(sanitizedResumeText, {
            fullName: fullNameToRedact,
          });
        }
      } catch {
        if (sanitizedResumeText && fullNameToRedact) {
          sanitizedResumeText = sanitizeResumeText(sanitizedResumeText, {
            fullName: fullNameToRedact,
          });
        }
      }
    } else if (sanitizedResumeText && fullNameToRedact) {
      sanitizedResumeText = sanitizeResumeText(sanitizedResumeText, {
        fullName: fullNameToRedact,
      });
    }

    const profileHash =
      sanitizedResumeText || skills.length > 0
        ? computeProfileHash(sanitizedResumeText, skills)
        : null;

    await Profile.findOneAndUpdate(
      { key: 'default' },
      {
        $set: {
          skills,
          fullNameToRedact,
          sanitizedResumeText,
          profileHash,
        },
      },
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

    const existing = await Profile.findOne({ key: 'default' }).lean();
    const fullNameToRedact = existing?.fullNameToRedact || '';

    // Extract text in memory, redact ALL PII, and save ONLY the redacted text to MongoDB Atlas.
    const rawText = isBase64
      ? await extractTextFromPdfBuffer(Buffer.from(content, 'base64'))
      : content;

    const sanitizedResumeText = sanitizeResumeText(rawText, {
      fullName: fullNameToRedact,
    });

    // Save raw file locally only when running on laptop (Vercel filesystem is read-only).
    let storedFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'resume.txt';
    if (!process.env.VERCEL) {
      try {
        const saved = await saveLocalResume({ fileName, content, isBase64 });
        storedFileName = saved.fileName;
      } catch {
        // Continue — sanitizedResumeText in Atlas is authoritative.
      }
    }

    const skills = existing?.skills || [];
    const profileHash = computeProfileHash(sanitizedResumeText, skills);

    await Profile.findOneAndUpdate(
      { key: 'default' },
      {
        $set: {
          sanitizedResumeText,
          resumeFileName: storedFileName,
          resumeUpdatedAt: new Date(),
          profileHash,
        },
      },
      { upsert: true, new: true }
    );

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

// --- Gemini Match Scoring ---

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
          'GEMINI_API_KEY is not configured yet. Add it to your environment variables.',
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
    const newCutoffMs = Date.now() - NEW_WINDOW_MS;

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
      const firstSeenMs = job.firstSeenAt ? new Date(job.firstSeenAt).getTime() : 0;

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
        isNew: firstSeenMs >= newCutoffMs,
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
        return 0;
      });
    }

    const unscoredFilteredCount = shapedJobs.filter(
      (j) => j.matchScore === null || j.scoreIsStale
    ).length;

    const newCount = shapedJobs.filter((j) => j.isNew).length;

    res.json({
      fetchedAt: lastRun?.finishedAt || null,
      hasEverFetched: Boolean(lastRun),
      cooldownRemainingSeconds,
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      warnings: lastRun?.warnings || [],
      sourceStatuses: lastRun?.sourceStatuses || [],
      blockedCount: blockedKeys.length,
      unscoredFilteredCount,
      newCount,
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

export default app;
