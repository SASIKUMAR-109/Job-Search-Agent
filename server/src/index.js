import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getJobs } from './services/himalayasService.js';

const app = express();
const PORT = Number.parseInt(process.env.PORT || '5000', 10) || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'job-search-agent-server',
    source: 'https://himalayas.app',
  });
});

app.get('/api/jobs', async (req, res, next) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim().toLowerCase() : 'all';
    const levelFilter = typeof req.query.level === 'string' ? req.query.level.trim().toLowerCase() : 'preferred';
    const locationFilter = typeof req.query.location === 'string' ? req.query.location.trim().toLowerCase() : 'all';

    const result = await getJobs({ forceRefresh });
    let filteredJobs = result.jobs;

    if (roleFilter && roleFilter !== 'all') {
      filteredJobs = filteredJobs.filter((job) =>
        job.matchedRoles.some((role) => role.toLowerCase() === roleFilter)
      );
    }

    if (levelFilter === 'intern-entry' || levelFilter === 'preferred-only') {
      filteredJobs = filteredJobs.filter((job) => job.isPreferredLevel && !job.isSeniorTitle);
    }

    if (locationFilter === 'india') {
      filteredJobs = filteredJobs.filter((job) => job.isIndiaSpecific);
    }

    res.json({
      source: {
        name: 'Himalayas',
        url: 'https://himalayas.app',
      },
      fetchedAt: result.fetchedAtIso,
      fromCache: result.fromCache,
      cooldownActive: result.cooldownActive,
      cooldownRemainingSeconds: result.cooldownRemainingSeconds,
      refreshCooldownSeconds: result.refreshCooldownSeconds,
      warnings: result.warnings,
      stats: {
        ...result.stats,
        returnedCount: filteredJobs.length,
      },
      jobs: filteredJobs,
    });
  } catch (err) {
    next(err);
  }
});

app.use((err, _req, res, _next) => {
  const statusCode = Number.isInteger(err.statusCode) ? err.statusCode : 500;
  res.status(statusCode).json({
    error: err.message || 'An unexpected error occurred while fetching jobs.',
    details: err.details || undefined,
    source: {
      name: 'Himalayas',
      url: 'https://himalayas.app',
    },
  });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Job Search Agent backend running at http://localhost:${PORT}`);
});
