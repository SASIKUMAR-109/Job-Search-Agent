import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectToDatabase, getDbStatus } from './db/connect.js';
import { Job } from './models/Job.js';
import { FetchRun } from './models/FetchRun.js';
import { COMPANIES } from './config/companies.js';
import {
  FETCH_RUN_KEY,
  REFRESH_COOLDOWN_MS,
  getCooldownRemainingSeconds,
  syncAllSources,
} from './services/syncService.js';

const app = express();
const PORT = Number.parseInt(process.env.PORT || '5000', 10) || 5000;

app.use(cors());
app.use(express.json());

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
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return startOfToday;
  }
  if (dateFilter === 'week') {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (dateFilter === 'month') {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return null;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'job-search-agent-server',
    db: getDbStatus(),
  });
});

app.get('/api/companies', (_req, res) => {
  res.json({
    companies: COMPANIES,
  });
});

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

app.get('/api/jobs', ensureDbConnected, async (req, res, next) => {
  try {
    const roleFilter =
      typeof req.query.role === 'string' ? req.query.role.trim().toLowerCase() : 'all';
    const levelFilter =
      typeof req.query.level === 'string'
        ? req.query.level.trim().toLowerCase()
        : 'intern-entry';
    const locationFilter =
      typeof req.query.location === 'string'
        ? req.query.location.trim().toLowerCase()
        : 'all';
    const dateFilter =
      typeof req.query.date === 'string' ? req.query.date.trim().toLowerCase() : 'all';
    const sourceFilter =
      typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : 'all';

    const query = { isActive: true };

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

    const [jobs, lastRun, cooldownRemainingSeconds] = await Promise.all([
      Job.find(query)
        .sort({ priorityRank: 1, effectiveDate: -1 })
        .lean(),
      FetchRun.findOne({ key: FETCH_RUN_KEY }).lean(),
      getCooldownRemainingSeconds(),
    ]);

    const shapedJobs = jobs.map((job) => ({
      id: job.dedupeKey,
      title: job.title,
      companyName: job.companyName,
      companyLogo: job.companyLogo,
      locationLabel: job.locationLabel,
      locationRestrictions: job.locationRestrictions,
      isIndiaSpecific: job.isIndiaSpecific,
      employmentType: job.employmentType,
      seniority: job.seniority,
      matchedRoles: job.matchedRoles,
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
    }));

    res.json({
      fetchedAt: lastRun?.finishedAt || null,
      hasEverFetched: Boolean(lastRun),
      cooldownRemainingSeconds,
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      warnings: lastRun?.warnings || [],
      sourceStatuses: lastRun?.sourceStatuses || [],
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
