import 'dotenv/config';
import mongoose from 'mongoose';
import { connectToDatabase } from '../db/connect.js';
import { Job } from '../models/Job.js';
import { Profile } from '../models/Profile.js';
import { BlockedCompany } from '../models/BlockedCompany.js';
import { syncAllSources } from '../services/syncService.js';
import {
  getConfiguredModel,
  isGeminiConfigured,
  scoreJobsBatch,
} from '../services/geminiService.js';
import { isEmailConfigured, sendSummaryEmail } from '../services/emailService.js';

/**
 * Daily automated pipeline (GitHub Actions at 8:00 AM IST or manual workflow_dispatch):
 * 1. Fetch & upsert all sources into MongoDB Atlas (fails run if ALL sources fail).
 * 2. Score ALL unscored (or stale-hash) eligible, unblocked jobs — NEWEST FIRST.
 * 3. Find eligible, unblocked jobs with emailedAt === null (includes manual Fetch additions).
 * 4. If > 0, send ONE short summary email (no job list). Mark emailedAt ONLY after send succeeds.
 * 5. Fail the run (exit code 1) if all sources fail OR email sending fails.
 */
async function runDailyPipeline() {
  const db = await connectToDatabase();
  if (!db.connected) {
    throw new Error(`Could not connect to MongoDB Atlas: ${db.error}`);
  }

  console.log('1/4 Syncing all job sources...');
  // Always run full sync in the daily job (ignore interactive UI cooldown).
  const syncResult = await syncAllSources({ force: true, ignoreCooldown: true });
  const stats = syncResult.summary?.stats || {};
  console.log('Sync complete:', {
    inserted: stats.insertedCount,
    updated: stats.updatedCount,
    hiddenDisappeared: stats.hiddenDisappearedCount,
    activeTotal: stats.activeTotalCount,
    warnings: syncResult.summary?.warnings?.length || 0,
  });

  if (syncResult.summary?.warnings?.length) {
    console.warn('Partial source warnings:', syncResult.summary.warnings);
  }

  const blockedDocs = await BlockedCompany.find({}, { companyKey: 1 }).lean();
  const blockedKeys = blockedDocs.map((d) => d.companyKey);

  const eligibleBaseQuery = {
    isActive: true,
    isPreferredLevel: true,
    isSeniorTitle: false,
    ...(blockedKeys.length > 0 ? { companyKey: { $nin: blockedKeys } } : {}),
  };

  console.log('2/4 Checking profile & scoring unscored eligible jobs (newest first)...');
  const profile = await Profile.findOne({ key: 'default' }).lean();
  const sanitizedResume = profile?.sanitizedResumeText || '';
  const skills = profile?.skills || [];
  const profileHash = profile?.profileHash || null;

  if (!isGeminiConfigured()) {
    console.warn('GEMINI_API_KEY not set — skipping scoring step.');
  } else if (!sanitizedResume && skills.length === 0) {
    console.warn('No redacted resume or skills saved in Atlas — skipping scoring step.');
  } else {
    // Score ALL unscored (or stale-hash) eligible unblocked jobs, NEWEST FIRST.
    const unscoredJobs = await Job.find({
      ...eligibleBaseQuery,
      $or: [
        { matchScore: null },
        ...(profileHash ? [{ scoredProfileHash: { $ne: profileHash } }] : []),
      ],
    })
      .sort({ effectiveDate: -1, priorityRank: 1 })
      .lean();

    if (unscoredJobs.length === 0) {
      console.log('All eligible jobs are already scored.');
    } else {
      console.log(
        `Scoring ${unscoredJobs.length} unscored eligible jobs (newest first) with ${getConfiguredModel()}...`
      );
      const scoreResult = await scoreJobsBatch({
        jobs: unscoredJobs,
        sanitizedResume,
        skills,
        onScored: async (job, outcome) => {
          await Job.updateOne(
            { dedupeKey: job.dedupeKey },
            {
              $set: {
                matchScore: outcome.score,
                matchReason: outcome.reason,
                scoredProfileHash: profileHash,
                scoredAt: new Date(),
              },
            }
          );
        },
      });
      console.log('Scoring complete:', {
        scored: scoreResult.scored,
        failed: scoreResult.failed,
        remaining: scoreResult.remaining,
        rateLimitHit: scoreResult.rateLimitHit,
      });
    }
  }

  console.log('3/4 Checking unemailed eligible, unblocked jobs...');
  const unemailedJobs = await Job.find({
    ...eligibleBaseQuery,
    emailedAt: null,
  })
    .select('_id matchScore scoredProfileHash')
    .lean();

  const newCount = unemailedJobs.length;
  if (newCount === 0) {
    console.log('4/4 No new unemailed eligible jobs — skipping email.');
    return;
  }

  const highScoreCount = unemailedJobs.filter(
    (j) => typeof j.matchScore === 'number' && j.matchScore >= 80
  ).length;
  const unscoredCount = unemailedJobs.filter(
    (j) =>
      typeof j.matchScore !== 'number' ||
      (profileHash && j.scoredProfileHash !== profileHash)
  ).length;

  console.log('4/4 Sending summary email...', {
    newCount,
    highScoreCount,
    unscoredCount,
  });

  if (!isEmailConfigured()) {
    throw new Error(
      'Cannot send summary email: GMAIL_USER or GMAIL_APP_PASSWORD is missing.'
    );
  }

  // Only mark jobs as emailed AFTER sendSummaryEmail() succeeds.
  const mailResult = await sendSummaryEmail({
    newCount,
    highScoreCount,
    unscoredCount,
    dashboardUrl: process.env.DASHBOARD_URL?.trim() || '',
  });

  const idsToMark = unemailedJobs.map((j) => j._id);
  await Job.updateMany(
    { _id: { $in: idsToMark } },
    { $set: { emailedAt: new Date() } }
  );

  console.log(`Email sent (${mailResult.subject}) and marked ${idsToMark.length} jobs as emailed.`);
}

runDailyPipeline()
  .catch((err) => {
    console.error('Daily job agent failed:', err.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
