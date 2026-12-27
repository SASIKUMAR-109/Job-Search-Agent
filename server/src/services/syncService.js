import { Job } from '../models/Job.js';
import { FetchRun } from '../models/FetchRun.js';
import { evaluateAndNormalizeCandidate } from '../utils/jobNormalizer.js';
import { fetchHimalayasJobs } from './himalayasService.js';
import { fetchRemoteOkJobs } from './remoteOkService.js';
import { fetchAllAtsJobs } from './atsService.js';

const FETCH_RUN_KEY = 'latest';
const REFRESH_COOLDOWN_MS =
  Math.max(15, Number.parseInt(process.env.REFRESH_COOLDOWN_SECONDS || '60', 10) || 60) *
  1000;

let inFlightSync = null;

// Prefer direct ATS links when deduplicating cross-source, otherwise Himalayas/Remote OK.
const PROVIDER_PRIORITY = {
  greenhouse: 1,
  lever: 2,
  ashby: 3,
  himalayas: 4,
  remoteok: 5,
};

function mergeSourceEntries(existingSources = [], incomingEntry) {
  const map = new Map();
  for (const s of existingSources) {
    map.set(`${s.sourceKey}::${s.sourceJobId}`, { ...s });
  }
  const incomingKey = `${incomingEntry.sourceKey}::${incomingEntry.sourceJobId}`;
  map.set(incomingKey, { ...incomingEntry, active: true });
  return [...map.values()];
}

function choosePrimarySource(sources = []) {
  const active = sources.filter((s) => s.active !== false);
  const pool = active.length > 0 ? active : sources;
  return [...pool].sort(
    (a, b) => (PROVIDER_PRIORITY[a.provider] || 99) - (PROVIDER_PRIORITY[b.provider] || 99)
  )[0];
}

function choosePreferredJobFields(existing, incoming) {
  const existingRank = PROVIDER_PRIORITY[existing.primaryProvider] || 99;
  const incomingRank = PROVIDER_PRIORITY[incoming.provider] || 99;

  const preferIncoming = incomingRank < existingRank;
  const mergedRoles = [...new Set([...(existing.matchedRoles || []), ...(incoming.matchedRoles || [])])];
  const mergedCautionReasons = [
    ...new Set([...(existing.cautionReasons || []), ...(incoming.cautionReasons || [])]),
  ];

  // Keep earliest known original publish date (never overwrite a real date with null).
  let publishedAt = existing.publishedAt || null;
  if (incoming.publishedAt && (!publishedAt || incoming.publishedAt < publishedAt)) {
    publishedAt = incoming.publishedAt;
  }

  const existingDesc = existing.descriptionSnippet || '';
  const incomingDesc = incoming.descriptionSnippet || '';
  const descriptionSnippet =
    incomingDesc.length >= existingDesc.length ? incomingDesc : existingDesc;

  return {
    title: preferIncoming ? incoming.title : existing.title,
    companyName: preferIncoming ? incoming.companyName : existing.companyName,
    companyKey: existing.companyKey || incoming.companyKey,
    companyLogo: existing.companyLogo || incoming.companyLogo || null,
    locationLabel: preferIncoming ? incoming.locationLabel : existing.locationLabel,
    locationKey: existing.locationKey || incoming.locationKey,
    locationRestrictions:
      preferIncoming && incoming.locationRestrictions.length > 0
        ? incoming.locationRestrictions
        : existing.locationRestrictions.length > 0
          ? existing.locationRestrictions
          : incoming.locationRestrictions,
    isIndiaSpecific: Boolean(existing.isIndiaSpecific || incoming.isIndiaSpecific),
    employmentType: existing.employmentType || incoming.employmentType || null,
    seniority:
      (existing.seniority || []).length > 0 ? existing.seniority : incoming.seniority,
    matchedRoles: mergedRoles,
    descriptionSnippet,
    publishedAt,
    expiryDate: existing.expiryDate || incoming.expiryDate || null,
    tier:
      incoming.priorityRank < existing.priorityRank ? incoming.tier : existing.tier,
    priorityRank: Math.min(existing.priorityRank, incoming.priorityRank),
    levelLabel:
      incoming.priorityRank < existing.priorityRank
        ? incoming.levelLabel
        : existing.levelLabel,
    isPreferredLevel:
      !existing.isSeniorTitle &&
      !incoming.isSeniorTitle &&
      Boolean(existing.isPreferredLevel || incoming.isPreferredLevel),
    isSeniorTitle: Boolean(existing.isSeniorTitle || incoming.isSeniorTitle),
    isIntern: Boolean(existing.isIntern || incoming.isIntern),
    isFresher: Boolean(existing.isFresher || incoming.isFresher),
    checkBeforeApplying: mergedCautionReasons.length > 0,
    cautionReasons: mergedCautionReasons,
  };
}

/**
 * Pure in-memory deduplication & merge engine.
 * Rules:
 * - Same (sourceKey, sourceJobId) ALWAYS maps to the same document (0 duplicates on re-fetch).
 * - Different sourceJobIds from the SAME sourceKey are NEVER merged (keeps distinct openings separate).
 * - Across DIFFERENT sources, jobs merge when their company + title + locationKey match.
 */
export function deduplicateAndMergeJobs(candidates, existingDocs = [], syncTime = new Date()) {
  const byDedupeKey = new Map();
  const bySourceAndId = new Map();
  const byCrossKey = new Map();

  const records = [];

  for (const doc of existingDocs) {
    const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
    plain._isNew = false;
    plain._dirty = false;
    records.push(plain);
    byDedupeKey.set(plain.dedupeKey, plain);

    for (const s of plain.sources || []) {
      bySourceAndId.set(`${s.sourceKey}::${s.sourceJobId}`, plain);
    }

    if (plain.crossDedupeKey) {
      const bucket = byCrossKey.get(plain.crossDedupeKey) || [];
      bucket.push(plain);
      byCrossKey.set(plain.crossDedupeKey, bucket);
    }
  }

  let duplicatesMerged = 0;

  for (const item of candidates) {
    const sourceAndIdKey = `${item.sourceKey}::${item.sourceJobId}`;
    const incomingSourceEntry = {
      sourceKey: item.sourceKey,
      provider: item.provider,
      label: item.sourceLabel,
      sourceJobId: item.sourceJobId,
      jobUrl: item.jobUrl,
      applyUrl: item.applyUrl,
      lastSeenAt: syncTime,
      active: true,
    };

    // 1. Exact same opening from the same source -> always update in place.
    let target = bySourceAndId.get(sourceAndIdKey);

    // 2. Otherwise check cross-source match using company + title + location,
    //    NEVER merging with a document that already has a DIFFERENT sourceJobId from the same sourceKey.
    if (!target) {
      const bucket = byCrossKey.get(item.crossDedupeKey) || [];
      target = bucket.find((doc) => {
        const hasSameSourceDifferentId = (doc.sources || []).some(
          (s) => s.sourceKey === item.sourceKey && s.sourceJobId !== item.sourceJobId
        );
        return !hasSameSourceDifferentId;
      });
    }

    if (target) {
      duplicatesMerged += 1;
      const mergedFields = choosePreferredJobFields(target, item);
      const mergedSources = mergeSourceEntries(target.sources, incomingSourceEntry);
      const primarySource = choosePrimarySource(mergedSources);
      const effectiveDate = mergedFields.publishedAt || target.firstSeenAt;

      Object.assign(target, mergedFields, {
        sources: mergedSources,
        primaryProvider: primarySource.provider,
        applicationLink: primarySource.applyUrl,
        effectiveDate,
        dateIsFirstSeen: !mergedFields.publishedAt,
        lastSeenAt: syncTime,
        isActive: true,
        _dirty: true,
      });

      bySourceAndId.set(sourceAndIdKey, target);
      continue;
    }

    // 3. Brand-new opening -> deterministic unique dedupeKey from sourceKey + sourceJobId.
    const dedupeKey = `${item.sourceKey}:${item.sourceJobId}`;
    const firstSeenAt = syncTime;
    const effectiveDate = item.publishedAt || firstSeenAt;

    const newRecord = {
      dedupeKey,
      crossDedupeKey: item.crossDedupeKey,
      title: item.title,
      companyName: item.companyName,
      companyKey: item.companyKey,
      companyLogo: item.companyLogo || null,
      locationLabel: item.locationLabel,
      locationKey: item.locationKey,
      locationRestrictions: item.locationRestrictions,
      isIndiaSpecific: item.isIndiaSpecific,
      employmentType: item.employmentType || null,
      seniority: item.seniority || [],
      matchedRoles: item.matchedRoles || [],
      descriptionSnippet: item.descriptionSnippet || '',
      publishedAt: item.publishedAt || null,
      firstSeenAt,
      effectiveDate,
      dateIsFirstSeen: !item.publishedAt,
      lastSeenAt: syncTime,
      expiryDate: item.expiryDate || null,
      applicationLink: item.applyUrl,
      primaryProvider: item.provider,
      sources: [incomingSourceEntry],
      tier: item.tier,
      priorityRank: item.priorityRank,
      levelLabel: item.levelLabel,
      isPreferredLevel: item.isPreferredLevel,
      isSeniorTitle: item.isSeniorTitle,
      isIntern: item.isIntern,
      isFresher: item.isFresher,
      checkBeforeApplying: item.checkBeforeApplying,
      cautionReasons: item.cautionReasons,
      isActive: true,
      _isNew: true,
      _dirty: true,
    };

    records.push(newRecord);
    byDedupeKey.set(dedupeKey, newRecord);
    bySourceAndId.set(sourceAndIdKey, newRecord);

    const bucket = byCrossKey.get(item.crossDedupeKey) || [];
    bucket.push(newRecord);
    byCrossKey.set(item.crossDedupeKey, bucket);
  }

  return { records, duplicatesMerged };
}

export async function collectAllSources() {
  const startedAt = new Date();
  const [himalayasRes, remoteOkRes, atsRes] = await Promise.allSettled([
    fetchHimalayasJobs(),
    fetchRemoteOkJobs(),
    fetchAllAtsJobs(),
  ]);

  const sourceResults = [];
  if (himalayasRes.status === 'fulfilled') sourceResults.push(himalayasRes.value);
  else {
    sourceResults.push({
      sourceKey: 'himalayas',
      provider: 'himalayas',
      label: 'Himalayas',
      ok: false,
      completeSuccess: false,
      fetchedCount: 0,
      candidates: [],
      warnings: [`Himalayas: ${himalayasRes.reason?.message || 'Unexpected error'}`],
      error: himalayasRes.reason?.message || 'Unexpected error',
    });
  }

  if (remoteOkRes.status === 'fulfilled') sourceResults.push(remoteOkRes.value);
  else {
    sourceResults.push({
      sourceKey: 'remoteok',
      provider: 'remoteok',
      label: 'Remote OK',
      ok: false,
      completeSuccess: false,
      fetchedCount: 0,
      candidates: [],
      warnings: [`Remote OK: ${remoteOkRes.reason?.message || 'Unexpected error'}`],
      error: remoteOkRes.reason?.message || 'Unexpected error',
    });
  }

  if (atsRes.status === 'fulfilled' && Array.isArray(atsRes.value)) {
    sourceResults.push(...atsRes.value);
  }

  const nowSeconds = Math.floor(startedAt.getTime() / 1000);
  const warnings = [];
  const sourceStatuses = [];
  const succeededSourceKeys = new Set();
  const keptCandidates = [];

  let fetchedRawCount = 0;
  let expiredRemoved = 0;
  let outdatedTitleRemoved = 0;
  let locationExcludedCount = 0;
  let nonSoftwareRemoved = 0;
  let experienceExcludedCount = 0;

  for (const res of sourceResults) {
    if (res.warnings?.length) warnings.push(...res.warnings);
    if (res.completeSuccess) {
      succeededSourceKeys.add(res.sourceKey);
    }

    fetchedRawCount += res.fetchedCount || 0;
    let keptForSource = 0;

    for (const candidate of res.candidates || []) {
      const evaluated = evaluateAndNormalizeCandidate(candidate, nowSeconds);
      if (!evaluated.kept) {
        if (evaluated.reason === 'expired') expiredRemoved += 1;
        else if (evaluated.reason === 'outdated_title') outdatedTitleRemoved += 1;
        else if (evaluated.reason === 'location') locationExcludedCount += 1;
        else if (evaluated.reason === 'non_software') nonSoftwareRemoved += 1;
        else if (evaluated.reason === 'experience') experienceExcludedCount += 1;
        continue;
      }

      keptForSource += 1;
      keptCandidates.push(evaluated.job);
    }

    sourceStatuses.push({
      sourceKey: res.sourceKey,
      provider: res.provider,
      label: res.label,
      ok: Boolean(res.ok),
      fetchedCount: res.fetchedCount || 0,
      keptCount: keptForSource,
      error: res.error || null,
    });
  }

  return {
    startedAt,
    warnings,
    sourceStatuses,
    succeededSourceKeys,
    keptCandidates,
    counts: {
      fetchedRawCount,
      expiredRemoved,
      outdatedTitleRemoved,
      locationExcludedCount,
      nonSoftwareRemoved,
      experienceExcludedCount,
    },
  };
}

export async function getCooldownRemainingSeconds() {
  const lastRun = await FetchRun.findOne({ key: FETCH_RUN_KEY }).lean();
  if (!lastRun?.startedAt) return 0;
  const elapsedMs = Date.now() - new Date(lastRun.startedAt).getTime();
  if (elapsedMs >= REFRESH_COOLDOWN_MS) return 0;
  return Math.ceil((REFRESH_COOLDOWN_MS - elapsedMs) / 1000);
}

async function performSync() {
  const collected = await collectAllSources();
  const {
    startedAt,
    warnings,
    sourceStatuses,
    succeededSourceKeys,
    keptCandidates,
    counts,
  } = collected;

  if (succeededSourceKeys.size === 0 && keptCandidates.length === 0) {
    const err = new Error(
      'All job sources failed to respond. Please check your internet connection and retry.'
    );
    err.statusCode = 502;
    err.details = warnings;
    throw err;
  }

  const existingDocs = await Job.find({}).lean();
  const { records, duplicatesMerged } = deduplicateAndMergeJobs(
    keptCandidates,
    existingDocs,
    startedAt
  );

  // Hide disappeared jobs ONLY when the source/company feed listing them succeeded.
  let hiddenDisappearedCount = 0;
  for (const doc of records) {
    let changed = false;
    const updatedSources = (doc.sources || []).map((s) => {
      if (
        succeededSourceKeys.has(s.sourceKey) &&
        new Date(s.lastSeenAt).getTime() < startedAt.getTime()
      ) {
        if (s.active !== false) {
          changed = true;
          return { ...s, active: false };
        }
      }
      return s;
    });

    if (changed) {
      const nextActive = updatedSources.some((s) => s.active !== false);
      if (doc.isActive && !nextActive) {
        hiddenDisappearedCount += 1;
      }
      doc.sources = updatedSources;
      doc.isActive = nextActive;
      const primarySource = choosePrimarySource(updatedSources);
      if (primarySource) {
        doc.primaryProvider = primarySource.provider;
        doc.applicationLink = primarySource.applyUrl;
      }
      doc._dirty = true;
    }
  }

  const ops = [];
  let insertedCount = 0;
  let updatedCount = 0;

  for (const rec of records) {
    if (!rec._dirty) continue;
    const { _isNew, _dirty, _id, ...docData } = rec;
    if (_isNew) insertedCount += 1;
    else updatedCount += 1;

    ops.push({
      updateOne: {
        filter: { dedupeKey: docData.dedupeKey },
        update: {
          $set: {
            ...docData,
            firstSeenAt: undefined,
          },
          $setOnInsert: {
            firstSeenAt: docData.firstSeenAt,
          },
        },
        upsert: true,
      },
    });
  }

  // Remove undefined key from $set so MongoDB doesn't wipe firstSeenAt on update.
  for (const op of ops) {
    delete op.updateOne.update.$set.firstSeenAt;
  }

  if (ops.length > 0) {
    await Job.bulkWrite(ops, { ordered: false });
  }

  const activeTotalCount = await Job.countDocuments({ isActive: true });
  const finishedAt = new Date();

  const summary = {
    key: FETCH_RUN_KEY,
    startedAt,
    finishedAt,
    warnings,
    sourceStatuses,
    stats: {
      ...counts,
      uniqueJobsInBatch: keptCandidates.length,
      duplicatesMerged,
      insertedCount,
      updatedCount,
      hiddenDisappearedCount,
      activeTotalCount,
    },
  };

  await FetchRun.findOneAndUpdate(
    { key: FETCH_RUN_KEY },
    { $set: summary },
    { upsert: true, new: true }
  );

  return summary;
}

export async function syncAllSources({ force = false } = {}) {
  const cooldownRemainingSeconds = await getCooldownRemainingSeconds();
  if (!force && cooldownRemainingSeconds > 0) {
    const lastRun = await FetchRun.findOne({ key: FETCH_RUN_KEY }).lean();
    return {
      skipped: true,
      cooldownActive: true,
      cooldownRemainingSeconds,
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      summary: lastRun,
    };
  }

  if (force && cooldownRemainingSeconds > 0) {
    const lastRun = await FetchRun.findOne({ key: FETCH_RUN_KEY }).lean();
    return {
      skipped: true,
      cooldownActive: true,
      cooldownRemainingSeconds,
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      summary: lastRun,
    };
  }

  if (!inFlightSync) {
    inFlightSync = performSync().finally(() => {
      inFlightSync = null;
    });
  }

  const summary = await inFlightSync;
  return {
    skipped: false,
    cooldownActive: false,
    cooldownRemainingSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
    refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
    summary,
  };
}

export { FETCH_RUN_KEY, REFRESH_COOLDOWN_MS };
