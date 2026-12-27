const REMOTE_OK_API_URL = 'https://remoteok.com/api';
const REQUEST_TIMEOUT_MS = 15000;

export async function fetchRemoteOkJobs() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(REMOTE_OK_API_URL, {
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
    if (!Array.isArray(data)) {
      throw new Error('Unexpected response format.');
    }

    // Index 0 is Remote OK's legal notice / metadata object, not a job listing.
    const rawJobs = data.slice(1).filter((item) => item && typeof item === 'object' && item.id);

    const candidates = rawJobs.map((rawJob) => {
      const loc = typeof rawJob.location === 'string' ? rawJob.location.trim() : '';
      const locationRestrictions = loc ? [loc] : [];

      let publishedAt = null;
      if (typeof rawJob.epoch === 'number' && !Number.isNaN(rawJob.epoch)) {
        publishedAt = new Date(rawJob.epoch * 1000);
      } else if (rawJob.date) {
        const parsed = new Date(rawJob.date);
        if (!Number.isNaN(parsed.getTime())) publishedAt = parsed;
      }

      const tags = Array.isArray(rawJob.tags) ? rawJob.tags : [];
      const jobUrl = rawJob.url || rawJob.apply_url;

      return {
        sourceKey: 'remoteok',
        provider: 'remoteok',
        sourceLabel: 'Remote OK',
        sourceJobId: String(rawJob.id),
        title: rawJob.position || '',
        companyName: rawJob.company || 'Unknown Company',
        companyLogo: rawJob.company_logo || rawJob.logo || null,
        locationRestrictions,
        isRemote: true,
        employmentType: null,
        seniority: [],
        categories: tags,
        parentCategories: [],
        tags,
        queryTags: [],
        excerpt: '',
        description: rawJob.description || '',
        publishedAt,
        expiryDateSeconds: null,
        // Per Remote OK API terms: link back directly to the URL on Remote OK (without nofollow).
        // Do NOT use the Remote OK logo anywhere in the UI.
        jobUrl,
        applyUrl: rawJob.apply_url || jobUrl,
      };
    });

    return {
      sourceKey: 'remoteok',
      provider: 'remoteok',
      label: 'Remote OK',
      ok: true,
      completeSuccess: true,
      fetchedCount: rawJobs.length,
      candidates,
      warnings: [],
      error: null,
    };
  } catch (err) {
    const message =
      err.name === 'AbortError' ? 'Request timed out.' : err.message || 'Network error.';
    return {
      sourceKey: 'remoteok',
      provider: 'remoteok',
      label: 'Remote OK',
      ok: false,
      completeSuccess: false,
      fetchedCount: 0,
      candidates: [],
      warnings: [`Remote OK: ${message}`],
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
