import {
  hasPastYearInTitle,
  isEligibleForIndia,
  isExpired,
  isSoftwareRole,
  normalizeJob,
  requiresTwoPlusYearsExperience,
  stripHtml,
  compareJobs,
} from '../utils/jobNormalizer.js';

const HIMALAYAS_SEARCH_URL = 'https://himalayas.app/jobs/api/search';
const REQUEST_TIMEOUT_MS = 12000;
const BATCH_CONCURRENCY = 2;
const BATCH_DELAY_MS = 200;

const CACHE_TTL_MS = Math.max(
  60,
  Number.parseInt(process.env.CACHE_TTL_SECONDS || '900', 10) || 900
) * 1000;

const REFRESH_COOLDOWN_MS = Math.max(
  15,
  Number.parseInt(process.env.REFRESH_COOLDOWN_SECONDS || '60', 10) || 60
) * 1000;

// Keep the upstream request count small and targeted for India-eligible
// software internships, fresher roles, and entry-level roles.
const SEARCH_PLANS = [
  {
    id: 'react-entry',
    label: 'React (entry-level)',
    roleTag: 'react',
    params: { q: 'react', country: 'IN', seniority: 'Entry-level', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'node-entry',
    label: 'Node (entry-level)',
    roleTag: 'node',
    params: { q: 'node', country: 'IN', seniority: 'Entry-level', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'mern',
    label: 'MERN',
    roleTag: 'mern',
    params: { q: 'mern', country: 'IN', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'fullstack-entry',
    label: 'Full-stack (entry-level)',
    roleTag: 'full stack',
    params: { q: 'full stack', country: 'IN', seniority: 'Entry-level', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'frontend-entry',
    label: 'Frontend (entry-level)',
    roleTag: 'frontend',
    params: { q: 'frontend', country: 'IN', seniority: 'Entry-level', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'backend-entry',
    label: 'Backend (entry-level)',
    roleTag: 'backend',
    params: { q: 'backend', country: 'IN', seniority: 'Entry-level', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'fresher',
    label: 'Fresher',
    roleTag: null,
    params: { q: 'fresher', country: 'IN', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'graduate-entry',
    label: 'Graduate (entry-level)',
    roleTag: null,
    params: { q: 'graduate', country: 'IN', seniority: 'Entry-level', ai_training: 'hide', sort: 'recent' },
  },
  {
    id: 'internships',
    label: 'Internships',
    roleTag: null,
    params: { country: 'IN', employment_type: 'Intern', ai_training: 'hide', sort: 'recent' },
  },
];

let cache = null;
let inFlightFetch = null;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSearchUrl(params) {
  const url = new URL(HIMALAYAS_SEARCH_URL);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function fetchSingleSearch(plan) {
  const url = buildSearchUrl(plan.params);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const headers = {
    Accept: 'application/json',
    'User-Agent': 'PersonalJobSearchAgent/1.0 (local laptop phase 1)',
  };

  const apiKey = process.env.HIMALAYAS_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      const retryAfter = response.headers.get('retry-after');
      if (response.status === 429) {
        const err = new Error(
          retryAfter
            ? `Himalayas API rate limit reached. Try again in ${retryAfter}s.`
            : 'Himalayas API rate limit reached. Please wait a minute and try again.'
        );
        err.statusCode = 429;
        throw err;
      }
      if (response.status === 503) {
        const err = new Error('Himalayas search is temporarily unavailable (503).');
        err.statusCode = 503;
        throw err;
      }
      const err = new Error(`Himalayas API returned HTTP ${response.status}.`);
      err.statusCode = response.status;
      throw err;
    }

    const data = await response.json();
    const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
    return { plan, jobs, error: null };
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Request to Himalayas timed out.');
      timeoutErr.statusCode = 504;
      return { plan, jobs: [], error: timeoutErr };
    }
    return { plan, jobs: [], error: err };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function runSearchPlans() {
  const results = [];
  for (let i = 0; i < SEARCH_PLANS.length; i += BATCH_CONCURRENCY) {
    const batch = SEARCH_PLANS.slice(i, i + BATCH_CONCURRENCY);
    const batchResults = await Promise.all(batch.map((plan) => fetchSingleSearch(plan)));
    results.push(...batchResults);

    // Pause briefly between batches to stay gentle on the public API.
    if (i + BATCH_CONCURRENCY < SEARCH_PLANS.length) {
      await delay(BATCH_DELAY_MS);
    }
  }
  return results;
}

function getCooldownRemainingSeconds() {
  if (!cache?.fetchedAt) return 0;
  const elapsedMs = Date.now() - cache.fetchedAt;
  if (elapsedMs >= REFRESH_COOLDOWN_MS) return 0;
  return Math.ceil((REFRESH_COOLDOWN_MS - elapsedMs) / 1000);
}

async function refreshCacheFromHimalayas() {
  const searchResults = await runSearchPlans();
  const warnings = [];
  const deduped = new Map();
  let fetchedRawCount = 0;
  let duplicatesRemoved = 0;
  let expiredRemoved = 0;
  let outdatedTitleRemoved = 0;
  let locationExcludedCount = 0;
  let nonSoftwareRemoved = 0;
  let experienceExcludedCount = 0;
  let missingLinkRemoved = 0;

  let succeededCount = 0;
  let sawRateLimit = false;

  for (const result of searchResults) {
    if (result.error) {
      if (result.error.statusCode === 429) sawRateLimit = true;
      warnings.push(`${result.plan.label}: ${result.error.message}`);
      continue;
    }

    succeededCount += 1;
    for (const rawJob of result.jobs) {
      fetchedRawCount += 1;
      const dedupeKey = rawJob?.guid || rawJob?.applicationLink;
      if (!dedupeKey) continue;

      if (deduped.has(dedupeKey)) {
        duplicatesRemoved += 1;
        const entry = deduped.get(dedupeKey);
        if (result.plan.roleTag) {
          entry.queryTags.add(result.plan.roleTag);
        }
        continue;
      }

      const queryTags = new Set();
      if (result.plan.roleTag) {
        queryTags.add(result.plan.roleTag);
      }
      deduped.set(dedupeKey, { rawJob, queryTags });
    }
  }

  // If every single upstream search failed, surface a clear error to the client.
  if (succeededCount === 0) {
    const error = new Error(
      sawRateLimit
        ? 'Himalayas API rate limit reached. Please wait a minute before trying again.'
        : 'Could not reach the Himalayas API right now. Please check your internet connection and retry.'
    );
    error.statusCode = sawRateLimit ? 429 : 502;
    error.details = warnings;
    throw error;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const normalizedJobs = [];

  for (const { rawJob, queryTags } of deduped.values()) {
    if (!rawJob.applicationLink) {
      missingLinkRemoved += 1;
      continue;
    }

    if (isExpired(rawJob, nowSeconds)) {
      expiredRemoved += 1;
      continue;
    }

    if (hasPastYearInTitle(rawJob.title)) {
      outdatedTitleRemoved += 1;
      continue;
    }

    if (!isEligibleForIndia(rawJob.locationRestrictions)) {
      locationExcludedCount += 1;
      continue;
    }

    if (!isSoftwareRole(rawJob)) {
      nonSoftwareRemoved += 1;
      continue;
    }

    const plainText = stripHtml(
      `${rawJob.excerpt || ''} ${rawJob.description || ''}`
    );
    if (requiresTwoPlusYearsExperience(plainText)) {
      experienceExcludedCount += 1;
      continue;
    }

    normalizedJobs.push(normalizeJob(rawJob, [...queryTags]));
  }

  normalizedJobs.sort(compareJobs);

  const fetchedAt = Date.now();
  cache = {
    fetchedAt,
    fetchedAtIso: new Date(fetchedAt).toISOString(),
    jobs: normalizedJobs,
    warnings,
    stats: {
      requestsMade: SEARCH_PLANS.length,
      succeededRequests: succeededCount,
      fetchedRawCount,
      uniqueFetchedCount: deduped.size,
      duplicatesRemoved,
      expiredRemoved,
      outdatedTitleRemoved,
      locationExcludedCount,
      nonSoftwareRemoved,
      experienceExcludedCount,
      missingLinkRemoved,
      finalCount: normalizedJobs.length,
    },
  };

  return cache;
}

export async function getJobs({ forceRefresh = false } = {}) {
  const now = Date.now();
  const hasFreshCache = cache && now - cache.fetchedAt < CACHE_TTL_MS;
  const cooldownRemainingSeconds = getCooldownRemainingSeconds();

  if (!forceRefresh && hasFreshCache) {
    return {
      ...cache,
      fromCache: true,
      cooldownRemainingSeconds,
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      cooldownActive: false,
    };
  }

  // Respect the short cooldown on manual Refresh so repeated clicks don't spam Himalayas.
  if (forceRefresh && cache && cooldownRemainingSeconds > 0) {
    return {
      ...cache,
      fromCache: true,
      cooldownRemainingSeconds,
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      cooldownActive: true,
    };
  }

  // Share an in-flight upstream fetch if two requests arrive simultaneously.
  if (!inFlightFetch) {
    inFlightFetch = refreshCacheFromHimalayas().finally(() => {
      inFlightFetch = null;
    });
  }

  try {
    const fresh = await inFlightFetch;
    return {
      ...fresh,
      fromCache: false,
      cooldownRemainingSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      refreshCooldownSeconds: Math.round(REFRESH_COOLDOWN_MS / 1000),
      cooldownActive: false,
    };
  } catch (err) {
    // If we have stale cached jobs and a manual refresh failed, surface the error clearly.
    throw err;
  }
}

export { SEARCH_PLANS };
