const HIMALAYAS_SEARCH_URL = 'https://himalayas.app/jobs/api/search';
const REQUEST_TIMEOUT_MS = 12000;
const BATCH_CONCURRENCY = 2;
const BATCH_DELAY_MS = 200;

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
    'User-Agent': 'PersonalJobSearchAgent/2.0 (local laptop phase 2)',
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
      if (response.status === 429) {
        const retryAfter = response.headers.get('retry-after');
        throw new Error(
          retryAfter
            ? `Rate limit reached (retry in ${retryAfter}s).`
            : 'Rate limit reached.'
        );
      }
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
    return { plan, jobs, error: null };
  } catch (err) {
    const message =
      err.name === 'AbortError' ? 'Request timed out.' : err.message || 'Network error.';
    return { plan, jobs: [], error: message };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchHimalayasJobs() {
  const searchResults = [];
  for (let i = 0; i < SEARCH_PLANS.length; i += BATCH_CONCURRENCY) {
    const batch = SEARCH_PLANS.slice(i, i + BATCH_CONCURRENCY);
    const batchResults = await Promise.all(batch.map((plan) => fetchSingleSearch(plan)));
    searchResults.push(...batchResults);

    if (i + BATCH_CONCURRENCY < SEARCH_PLANS.length) {
      await delay(BATCH_DELAY_MS);
    }
  }

  const dedupedRaw = new Map();
  const warnings = [];
  let fetchedCount = 0;
  let succeededCount = 0;

  for (const result of searchResults) {
    if (result.error) {
      warnings.push(`Himalayas (${result.plan.label}): ${result.error}`);
      continue;
    }

    succeededCount += 1;
    for (const rawJob of result.jobs) {
      fetchedCount += 1;
      const id = rawJob?.guid || rawJob?.applicationLink;
      if (!id) continue;

      if (dedupedRaw.has(id)) {
        if (result.plan.roleTag) {
          dedupedRaw.get(id).queryTags.add(result.plan.roleTag);
        }
        continue;
      }

      const queryTags = new Set();
      if (result.plan.roleTag) queryTags.add(result.plan.roleTag);
      dedupedRaw.set(id, { rawJob, queryTags });
    }
  }

  const candidates = [];
  for (const [id, { rawJob, queryTags }] of dedupedRaw.entries()) {
    const himalayasUrl =
      typeof rawJob.guid === 'string' && rawJob.guid.startsWith('https://himalayas.app/')
        ? rawJob.guid
        : 'https://himalayas.app';

    candidates.push({
      sourceKey: 'himalayas',
      provider: 'himalayas',
      sourceLabel: 'Himalayas',
      sourceJobId: String(id),
      title: rawJob.title || '',
      companyName: rawJob.companyName || 'Unknown Company',
      companyLogo: rawJob.companyLogo || null,
      locationRestrictions: Array.isArray(rawJob.locationRestrictions)
        ? rawJob.locationRestrictions
        : [],
      isRemote: true,
      employmentType: rawJob.employmentType || null,
      seniority: Array.isArray(rawJob.seniority) ? rawJob.seniority : [],
      categories: Array.isArray(rawJob.categories) ? rawJob.categories : [],
      parentCategories: Array.isArray(rawJob.parentCategories)
        ? rawJob.parentCategories
        : [],
      tags: [],
      queryTags: [...queryTags],
      excerpt: rawJob.excerpt || '',
      description: rawJob.description || '',
      // Use Himalayas pubDate (Unix seconds) as the posted date.
      // Only fall back to "First seen" when a source provides no date.
      publishedAt:
        typeof rawJob.pubDate === 'number' && !Number.isNaN(rawJob.pubDate)
          ? new Date(rawJob.pubDate * 1000)
          : null,
      expiryDateSeconds:
        typeof rawJob.expiryDate === 'number' ? rawJob.expiryDate : null,
      jobUrl: himalayasUrl,
      // Keep the Himalayas applicationLink completely unchanged per API terms.
      applyUrl: rawJob.applicationLink,
    });
  }

  const allSucceeded = succeededCount === SEARCH_PLANS.length;

  return {
    sourceKey: 'himalayas',
    provider: 'himalayas',
    label: 'Himalayas',
    ok: allSucceeded,
    // Hide disappeared Himalayas jobs only when ALL 9 search plans succeeded.
    completeSuccess: allSucceeded,
    fetchedCount,
    candidates,
    warnings,
    error:
      succeededCount === 0
        ? warnings[0] || 'Could not reach Himalayas API.'
        : warnings.length > 0
          ? `${SEARCH_PLANS.length - succeededCount} of ${SEARCH_PLANS.length} searches failed.`
          : null,
  };
}

export { SEARCH_PLANS };
