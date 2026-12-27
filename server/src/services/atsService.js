import { COMPANIES } from '../config/companies.js';

const REQUEST_TIMEOUT_MS = 12000;
const BATCH_CONCURRENCY = 4;

function buildFeedUrl(company) {
  const encodedSlug = encodeURIComponent(company.slug);
  if (company.ats === 'greenhouse') {
    return `https://boards-api.greenhouse.io/v1/boards/${encodedSlug}/jobs?content=true`;
  }
  if (company.ats === 'lever') {
    return `https://api.lever.co/v0/postings/${encodedSlug}?mode=json`;
  }
  if (company.ats === 'ashby') {
    return `https://api.ashbyhq.com/posting-api/job-board/${encodedSlug}`;
  }
  throw new Error(`Unsupported ATS type: ${company.ats}`);
}

function mapGreenhouseJobs(company, data, sourceKey) {
  const rawJobs = Array.isArray(data?.jobs) ? data.jobs : [];
  return rawJobs
    .filter((j) => j && j.id)
    .map((j) => {
      const locName = j.location?.name ? String(j.location.name).trim() : '';
      const locationRestrictions = locName ? [locName] : [];
      const isRemote = /\bremote\b/i.test(locName);
      const departments = Array.isArray(j.departments)
        ? j.departments.map((d) => d?.name).filter(Boolean)
        : [];

      // Use ONLY original first_published date — never updated_at.
      let publishedAt = null;
      if (j.first_published) {
        const parsed = new Date(j.first_published);
        if (!Number.isNaN(parsed.getTime())) publishedAt = parsed;
      }

      return {
        sourceKey,
        provider: 'greenhouse',
        sourceLabel: 'Greenhouse',
        sourceJobId: String(j.id),
        title: j.title || '',
        companyName: company.name || j.company_name,
        companyLogo: null,
        locationRestrictions,
        isRemote,
        employmentType: j.employment || null,
        seniority: [],
        categories: departments,
        parentCategories: [],
        tags: departments,
        queryTags: [],
        excerpt: '',
        description: j.content || '',
        publishedAt,
        expiryDateSeconds: null,
        jobUrl: j.absolute_url,
        applyUrl: j.absolute_url,
      };
    });
}

function mapLeverJobs(company, data, sourceKey) {
  const rawJobs = Array.isArray(data) ? data : [];
  return rawJobs
    .filter((j) => j && j.id)
    .map((j) => {
      const allLocs = Array.isArray(j.categories?.allLocations)
        ? j.categories.allLocations
        : [];
      const singleLoc = j.categories?.location ? [j.categories.location] : [];
      const combinedLocs = [...new Set([...allLocs, ...singleLoc].map((l) => String(l || '').trim()).filter(Boolean))];
      if (combinedLocs.length === 0 && j.country) {
        combinedLocs.push(String(j.country).trim());
      }

      const isRemote =
        String(j.workplaceType || '').toLowerCase() === 'remote' ||
        combinedLocs.some((l) => /\bremote\b/i.test(l));

      let publishedAt = null;
      if (typeof j.createdAt === 'number' && !Number.isNaN(j.createdAt)) {
        publishedAt = new Date(j.createdAt);
      }

      const listText = Array.isArray(j.lists)
        ? j.lists.map((item) => `${item?.text || ''} ${item?.content || ''}`).join(' ')
        : '';

      const categories = [j.categories?.team, j.categories?.department].filter(Boolean);

      return {
        sourceKey,
        provider: 'lever',
        sourceLabel: 'Lever',
        sourceJobId: String(j.id),
        title: j.text || '',
        companyName: company.name,
        companyLogo: null,
        locationRestrictions: combinedLocs,
        isRemote,
        employmentType: j.categories?.commitment || null,
        seniority: [],
        categories,
        parentCategories: [],
        tags: categories,
        queryTags: [],
        excerpt: j.openingPlain || '',
        description: `${j.descriptionPlain || j.description || ''} ${listText} ${j.additionalPlain || j.additional || ''}`,
        publishedAt,
        expiryDateSeconds: null,
        jobUrl: j.hostedUrl || j.applyUrl,
        applyUrl: j.applyUrl || j.hostedUrl,
      };
    });
}

function mapAshbyJobs(company, data, sourceKey) {
  const rawJobs = Array.isArray(data?.jobs) ? data.jobs : [];
  return rawJobs
    .filter((j) => j && j.id && j.isListed !== false)
    .map((j) => {
      const secondary = Array.isArray(j.secondaryLocations)
        ? j.secondaryLocations.map((s) => s?.location).filter(Boolean)
        : [];
      const primary = j.location ? [j.location] : [];
      const combinedLocs = [...new Set([...primary, ...secondary].map((l) => String(l || '').trim()).filter(Boolean))];

      const isRemote =
        Boolean(j.isRemote) ||
        String(j.workplaceType || '').toLowerCase() === 'remote' ||
        combinedLocs.some((l) => /\bremote\b/i.test(l));

      let publishedAt = null;
      if (j.publishedAt) {
        const parsed = new Date(j.publishedAt);
        if (!Number.isNaN(parsed.getTime())) publishedAt = parsed;
      }

      const categories = [j.department, j.team].filter(Boolean);
      const rawType = j.employmentType ? String(j.employmentType) : null;
      const employmentType =
        rawType === 'FullTime'
          ? 'Full Time'
          : rawType === 'PartTime'
            ? 'Part Time'
            : rawType;

      return {
        sourceKey,
        provider: 'ashby',
        sourceLabel: 'Ashby',
        sourceJobId: String(j.id),
        title: j.title || '',
        companyName: company.name,
        companyLogo: null,
        locationRestrictions: combinedLocs,
        isRemote,
        employmentType,
        seniority: [],
        categories,
        parentCategories: [],
        tags: categories,
        queryTags: [],
        excerpt: '',
        description: j.descriptionPlain || j.descriptionHtml || '',
        publishedAt,
        expiryDateSeconds: null,
        jobUrl: j.jobUrl || j.applyUrl,
        applyUrl: j.applyUrl || j.jobUrl,
      };
    });
}

async function fetchCompanyFeed(company) {
  const sourceKey = `${company.ats}:${company.slug}`;
  const providerLabel =
    company.ats === 'greenhouse'
      ? 'Greenhouse'
      : company.ats === 'lever'
        ? 'Lever'
        : 'Ashby';
  const label = `${company.name} (${providerLabel})`;
  const url = buildFeedUrl(company);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PersonalJobSearchAgent/2.0 (local laptop phase 2)',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    let candidates = [];
    if (company.ats === 'greenhouse') {
      candidates = mapGreenhouseJobs(company, data, sourceKey);
    } else if (company.ats === 'lever') {
      candidates = mapLeverJobs(company, data, sourceKey);
    } else if (company.ats === 'ashby') {
      candidates = mapAshbyJobs(company, data, sourceKey);
    }

    return {
      sourceKey,
      provider: company.ats,
      label,
      ok: true,
      completeSuccess: true,
      fetchedCount: candidates.length,
      candidates,
      warnings: [],
      error: null,
    };
  } catch (err) {
    const message =
      err.name === 'AbortError' ? 'Request timed out.' : err.message || 'Network error.';
    return {
      sourceKey,
      provider: company.ats,
      label,
      ok: false,
      completeSuccess: false,
      fetchedCount: 0,
      candidates: [],
      warnings: [`${label}: ${message}`],
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchAllAtsJobs() {
  const enabledCompanies = COMPANIES.filter((c) => c.enabled !== false);
  const results = [];

  for (let i = 0; i < enabledCompanies.length; i += BATCH_CONCURRENCY) {
    const batch = enabledCompanies.slice(i, i + BATCH_CONCURRENCY);
    const settled = await Promise.allSettled(
      batch.map((company) => fetchCompanyFeed(company))
    );
    for (const entry of settled) {
      if (entry.status === 'fulfilled') {
        results.push(entry.value);
      }
    }
  }

  return results;
}
