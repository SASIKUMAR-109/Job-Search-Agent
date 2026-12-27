const SENIOR_TITLE_REGEX =
  /(?:\b(?:senior|lead|staff|principal|head|manager|director|cto|vp|chief\s+technology\s+officer)\b|\bsr\.(?!\w)|\bsr\b)/i;

// Whole-word match so words like "internal" or "international" do not count.
const INTERN_REGEX = /\bintern(?:ship|s)?\b/i;

const FRESHER_PHRASE_REGEX =
  /\b(?:freshers?|new\s+grad(?:uate)?s?|graduate\s+trainees?|trainees?|0\s*(?:-|–|—|to)\s*1\s*(?:years?|yrs?)|no\s+(?:prior\s+)?experience\s+(?:required|needed))\b/i;

const ENTRY_TITLE_REGEX =
  /(?:\b(?:entry[\s-]?level|junior|graduate|grad)\b|\bjr\.(?!\w)|\bjr\b)/i;

const NON_SOFTWARE_TITLE_REGEX =
  /\b(?:sales|account\s+executive|business\s+development|bdr|sdr|marketing|seo|social\s+media|content\s+writer|copywriter|copy\s+editor|recruiter|recruiting|talent\s+acquisition|human\s+resources|hr\b|payroll|finance|financial|accountant|accounting|tax|audit|legal|counsel|paralegal|compliance|customer\s+(?:support|success|service)|client\s+service|virtual\s+assistant|executive\s+assistant|administrative|office\s+manager|data\s+entry|graphic\s+design(?:er)?|video\s+editor|animator|motion\s+design(?:er)?|illustrator|photographer|supply\s+chain|logistics|procurement|warehouse|operations?\s+(?:intern|associate|specialist|coordinator|analyst)|product\s+manager|project\s+manager|program\s+manager|scrum\s+master|business\s+analyst|tutor|annotat(?:or|ion)|rlhf|labeler|translator|interpreter|teacher|instructor|nurse|doctor|pharmacist|clinical|biotech|chemist|chemical|civil\s+engineer|mechanical\s+engineer|electrical\s+engineer|structural\s+engineer|hardware\s+engineer|manufacturing|automotive|driver|chef|retail|store\s+manager|solutions?\s+consultant|pre[\s-]?sales|community\s+manager|public\s+relations|events?\s+coordinator|growth\s+hacker)\b/i;

// Strong software/web/dev role keywords checked against the job title.
const SOFTWARE_TITLE_REGEX =
  /\b(?:software|developer|programmer|coder|sde|swe|react(?:js|\.js)?|next\.?js|node(?:\.?js)?|mern|mean|express(?:\.?js)?|mongodb|full[\s-]?stack|front[\s-]?end|back[\s-]?end|web\s+(?:engineer|dev|developer|application|app)|ui\s+(?:engineer|developer)|ux\s+engineer|javascript|typescript|java\b|python|golang|go\s+developer|php|ruby|rails|django|flask|spring\s+boot|\.net|c#|c\+\+|rust\s+developer|kotlin|swift|flutter|react\s+native|android|ios|mobile\s+(?:app\s+)?(?:engineer|developer)|qa\s+(?:engineer|intern|analyst|automation)|sdet|test\s+automation|automation\s+engineer|devops|site\s+reliability|sre\b|cloud\s+(?:engineer|developer)|platform\s+engineer|application\s+engineer|api\s+developer|graphql|vue(?:\.?js)?|angular|sql\s+developer|data\s+engineer|ml\s+engineer|ai\s+engineer|software\s+engineering|engineering\s+intern|computer\s+science|tech\s+intern|it\s+intern|coding|wordpress\s+developer|shopify\s+developer|salesforce\s+developer)\b/i;

const SOFTWARE_CATEGORY_REGEX =
  /\b(?:software|engineering|developer|programming|web\s+development|front[\s-]?end|back[\s-]?end|full[\s-]?stack|mobile\s+development|devops|qa|testing|cloud)\b/i;

const EXPLICIT_DEV_OVERRIDE_REGEX =
  /\b(?:software\s+engineer|software\s+developer|web\s+developer|front[\s-]?end\s+(?:developer|engineer)|back[\s-]?end\s+(?:developer|engineer)|full[\s-]?stack\s+(?:developer|engineer)|mern|react\s*(?:js|\.js)?\s*(?:developer|engineer|intern)|node\s*(?:\.?js)?\s*(?:developer|engineer|intern)|sde|swe)\b/i;

const HIGHER_SENIORITY_LABELS = new Set([
  'Mid-level',
  'Senior',
  'Manager',
  'Director',
  'Executive',
]);

const ROLE_MATCHERS = [
  { key: 'react', label: 'React', regex: /\breact(?:js|\.js)?\b|\bnext\.?js\b/i },
  { key: 'node', label: 'Node', regex: /\bnode(?:\.?js)?\b|\bexpress(?:\.?js)?\b/i },
  { key: 'mern', label: 'MERN', regex: /\bmern\b/i },
  { key: 'full stack', label: 'Full-stack', regex: /\bfull[\s-]?stack\b/i },
  { key: 'frontend', label: 'Frontend', regex: /\bfront[\s-]?end\b/i },
  { key: 'backend', label: 'Backend', regex: /\bback[\s-]?end\b/i },
];

const HTML_ENTITY_MAP = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&ndash;': '-',
  '&mdash;': '-',
  '&#x2013;': '-',
  '&#x2014;': '-',
  '&#8211;': '-',
  '&#8212;': '-',
};

export function stripHtml(input = '') {
  if (!input || typeof input !== 'string') return '';
  const withoutTags = input
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/?(?:br|p|li|ul|ol|div|h[1-6]|tr|td)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  return withoutTags
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39|apos|ndash|mdash|#x2013|#x2014|#8211|#8212);/gi, (entity) => {
      return HTML_ENTITY_MAP[entity.toLowerCase()] || ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSeniorTitle(title = '') {
  return SENIOR_TITLE_REGEX.test(title);
}

export function isInternRole(title = '', employmentType = '') {
  if (typeof employmentType === 'string' && employmentType.toLowerCase() === 'intern') {
    return true;
  }
  return INTERN_REGEX.test(title);
}

export function isFresherText(text = '') {
  return FRESHER_PHRASE_REGEX.test(text);
}

export function isSoftwareRole(job) {
  const title = job.title || '';
  const categories = Array.isArray(job.categories) ? job.categories.join(' ') : '';
  const parentCategories = Array.isArray(job.parentCategories)
    ? job.parentCategories.join(' ')
    : '';

  // Clearly non-software titles are excluded unless they explicitly name a dev/engineering role.
  if (NON_SOFTWARE_TITLE_REGEX.test(title) && !EXPLICIT_DEV_OVERRIDE_REGEX.test(title)) {
    return false;
  }

  if (SOFTWARE_TITLE_REGEX.test(title)) {
    return true;
  }

  // Fallback for generic titles like "Engineer I" or "Graduate Trainee" when category is software engineering.
  if (
    /\b(?:engineer|trainee|apprentice|intern(?:ship)?|graduate|new\s+grad|fresher|associate|specialist)\b/i.test(
      title
    ) &&
    SOFTWARE_CATEGORY_REGEX.test(`${categories} ${parentCategories}`) &&
    !NON_SOFTWARE_TITLE_REGEX.test(title)
  ) {
    return true;
  }

  return false;
}

const EXPERIENCE_NUMBER_WORD_PATTERN =
  '(?:two|three|four|five|six|seven|eight|nine|ten)';

const COMPANY_AGE_PREFIX_REGEX =
  /\b(?:we(?:'ve\s+been|\s+have\s+(?:over|more\s+than|\d)|'re\s+a\s+team\s+with)|our\s+(?:company|team|firm|founders?|mission|clients?)\s+(?:has|have|brings?)|founded\s+in|serving\s+clients|trusted\s+for|in\s+business\s+for|celebrating)\b/i;

const EXPERIENCE_PATTERNS = [
  // "minimum 2 years", "at least 3 yrs", "min. 2 years"
  /\b(?:minimum(?:\s+of)?|at\s+least|min\.?)\s+([2-9]|\d{2})\s*\+?\s*(?:years?|yrs?)\b/gi,
  // "2-4 years", "2 to 5 years", "3–5 yrs" (allows "0-2 years" and "1-2 years")
  /(?<![\d\-–—])([2-9]|\d{2})\s*(?:-|–|—|to)\s*([2-9]|\d{2})\s*\+?\s*(?:years?|yrs?)\b/gi,
  // "2+ years of experience", "3+ years professional software experience", "2+ years working with React"
  /(?<![\d\-–—])([2-9]|\d{2})\s*\+\s*(?:years?|yrs?)\b(?:\s+(?:of|in|with|as|building|developing|working|hands[\s-]?on|professional|industry|relevant|commercial|production|software|web|frontend|backend|full[\s-]?stack|react|node|javascript|typescript|engineering|development|coding|programming|exp(?:erience)?)){0,4}/gi,
  // "2 years of experience", "3 or more years experience", "4 yrs relevant experience"
  // Negative lookbehind avoids matching the upper bound of "0-2 years", "1-2 years", or "0 to 2 years".
  /(?<![\d\-–—])(?<!\bto\s)([2-9]|\d{2})\s+(?:or\s+more\s+)?(?:years?|yrs?)(?:\s+of)?(?:\s+\w+){0,3}\s+(?:experience|exp\b)\b/gi,
  // "two+ years of experience", "three or more years of experience"
  new RegExp(
    `(?<!\\bto\\s)\\b${EXPERIENCE_NUMBER_WORD_PATTERN}\\s*(?:\\+|or\\s+more)?\\s*(?:years?|yrs?)(?:\\s+of)?(?:\\s+\\w+){0,2}\\s+experience\\b`,
    'gi'
  ),
];

function isCompanyAgeContext(text, matchIndex) {
  const start = Math.max(0, matchIndex - 55);
  const window = text.slice(start, matchIndex);
  return COMPANY_AGE_PREFIX_REGEX.test(window);
}

/**
 * Returns true if the posting appears to require 2 or more years of experience.
 * Allows "0-1 years", "0-2 years", "1+ year", and ignores common company-history blurbs.
 */
export function requiresTwoPlusYearsExperience(text = '') {
  if (!text) return false;

  for (const regex of EXPERIENCE_PATTERNS) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const matchedPhrase = match[0];

      // For bare "X+ years" matches without an experience/tech keyword nearby, require
      // at least a faint hint of a requirement or no company-age phrasing.
      if (regex === EXPERIENCE_PATTERNS[2]) {
        const afterEnd = text.slice(match.index, Math.min(text.length, match.index + 65));
        const hasTechOrExpHint =
          /\b(?:exp(?:erience)?|hands[\s-]?on|working|building|developing|software|web|react|node|javascript|typescript|frontend|backend|full[\s-]?stack|engineering|development|coding|programming|professional|industry|relevant|commercial|production|required|preferred|must|proven)\b/i.test(
            afterEnd
          );
        if (!hasTechOrExpHint) continue;
      }

      if (isCompanyAgeContext(text, match.index)) {
        continue;
      }

      // Guard against "more than 2 years ago" or "next 5 years".
      const surrounding = text.slice(
        Math.max(0, match.index - 12),
        Math.min(text.length, match.index + matchedPhrase.length + 12)
      );
      if (/\b(?:ago|next|past|last|future|coming)\b/i.test(surrounding) && !/\b(?:experience|exp|minimum|at\s+least)\b/i.test(matchedPhrase)) {
        continue;
      }

      return true;
    }
  }

  return false;
}

export function isEligibleForIndia(locationRestrictions) {
  if (!Array.isArray(locationRestrictions) || locationRestrictions.length === 0) {
    return true;
  }
  return locationRestrictions.some((loc) => {
    const normalized = String(loc || '').trim().toLowerCase();
    return normalized === 'india' || normalized === 'in' || normalized.includes('india');
  });
}

export function isIndiaSpecific(locationRestrictions) {
  return Array.isArray(locationRestrictions) && locationRestrictions.length > 0 && isEligibleForIndia(locationRestrictions);
}

export function formatLocation(locationRestrictions) {
  if (!Array.isArray(locationRestrictions) || locationRestrictions.length === 0) {
    return 'Worldwide (open to India)';
  }
  const unique = [...new Set(locationRestrictions.map((l) => String(l).trim()).filter(Boolean))];
  if (unique.length === 1) {
    return unique[0];
  }
  const hasIndia = unique.some((l) => l.toLowerCase().includes('india'));
  if (hasIndia) {
    return `India + ${unique.length - 1} other${unique.length - 1 === 1 ? '' : 's'}`;
  }
  if (unique.length <= 2) {
    return unique.join(', ');
  }
  return `${unique.slice(0, 2).join(', ')} + ${unique.length - 2} more`;
}

export function detectMatchedRoles(job, queryTags = []) {
  const tags = new Set(
    queryTags.filter((tag) =>
      ROLE_MATCHERS.some((matcher) => matcher.key === tag)
    )
  );

  const titleAndCats = [
    job.title || '',
    ...(Array.isArray(job.categories) ? job.categories : []),
  ].join(' ');

  for (const matcher of ROLE_MATCHERS) {
    if (matcher.regex.test(titleAndCats)) {
      tags.add(matcher.key);
    }
  }

  return [...tags];
}

export function classifyJob(job, plainDescription) {
  const title = job.title || '';
  const seniorTitle = isSeniorTitle(title);
  const seniorityList = Array.isArray(job.seniority) ? job.seniority : [];
  const hasEntryTag = seniorityList.includes('Entry-level');
  const hasHigherTag = seniorityList.some((level) => HIGHER_SENIORITY_LABELS.has(level));

  const internRole = !seniorTitle && isInternRole(title, job.employmentType);
  const fresherRole =
    !seniorTitle && (isFresherText(title) || isFresherText(plainDescription));
  const entryTitleRole = !seniorTitle && ENTRY_TITLE_REGEX.test(title);

  // Never treat Senior/Lead/Staff/Principal/Head/Manager/Director/CTO titles as entry-level,
  // regardless of what seniority tags the API attached.
  if (seniorTitle) {
    return {
      tier: 'senior',
      priorityRank: 6,
      levelLabel: 'Senior / Lead',
      isPreferredLevel: false,
      isSeniorTitle: true,
      isIntern: false,
      isFresher: false,
    };
  }

  if (internRole) {
    return {
      tier: 'intern',
      priorityRank: 1,
      levelLabel: 'Internship',
      isPreferredLevel: true,
      isSeniorTitle: false,
      isIntern: true,
      isFresher: fresherRole,
    };
  }

  if (fresherRole) {
    return {
      tier: 'fresher',
      priorityRank: 2,
      levelLabel: 'Fresher / Entry',
      isPreferredLevel: true,
      isSeniorTitle: false,
      isIntern: false,
      isFresher: true,
    };
  }

  if ((hasEntryTag && !hasHigherTag) || entryTitleRole) {
    return {
      tier: 'entry',
      priorityRank: 3,
      levelLabel: 'Entry-level',
      isPreferredLevel: true,
      isSeniorTitle: false,
      isIntern: false,
      isFresher: false,
    };
  }

  if (hasEntryTag && hasHigherTag) {
    return {
      tier: 'mixed-entry',
      priorityRank: 4,
      levelLabel: 'Entry / Mid',
      isPreferredLevel: true,
      isSeniorTitle: false,
      isIntern: false,
      isFresher: false,
    };
  }

  return {
    tier: 'other',
    priorityRank: 5,
    levelLabel: seniorityList[0] || job.employmentType || 'Unspecified',
    isPreferredLevel: false,
    isSeniorTitle: false,
    isIntern: false,
    isFresher: false,
  };
}

export function isExpired(job, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof job.expiryDate !== 'number' || Number.isNaN(job.expiryDate)) {
    return false;
  }
  return job.expiryDate <= nowSeconds;
}

const PAST_YEAR_REGEX = /(?<!(?:id|req|job|ref|code)[\s\-_#:]|#)\b(199\d|20\d{2})\b/gi;

/**
 * Returns true if the job title contains a calendar year earlier than currentYear (default: 2026 / current year).
 */
export function hasPastYearInTitle(title = '', currentYear = new Date().getFullYear()) {
  if (!title || typeof title !== 'string') return false;
  PAST_YEAR_REGEX.lastIndex = 0;
  let match;
  while ((match = PAST_YEAR_REGEX.exec(title)) !== null) {
    const year = Number.parseInt(match[1], 10);
    if (year >= 1990 && year < currentYear) {
      return true;
    }
  }
  return false;
}

const UNPAID_BENEFIT_REGEX =
  /\bunpaid\s+(?:leave|time\s+off|pto|vacation|sick|parental|family|medical|sabbatical|holidays?)\b/gi;

const CAUTION_RULES = [
  {
    label: 'Mentions unpaid',
    regex: /\bunpaid\b/i,
    preprocess: (text) => text.replace(UNPAID_BENEFIT_REGEX, ' '),
  },
  {
    label: 'Mentions "free internship"',
    regex: /\bfree\s+internships?\b/i,
  },
  {
    label: 'Mentions registration fee',
    regex:
      /(?<!\b(?:no|zero|without(?:\s+any)?)\s+)\b(?:registration\s+fees?|fees?\s+for\s+registration)\b/i,
  },
  {
    label: 'Mentions training fee',
    regex:
      /(?<!\b(?:no|zero|without(?:\s+any)?)\s+)\b(?:training\s+fees?|fees?\s+for\s+training)\b/i,
  },
];

export function getCautionReasons(text = '') {
  if (!text || typeof text !== 'string') return [];
  const reasons = [];
  for (const rule of CAUTION_RULES) {
    const haystack = rule.preprocess ? rule.preprocess(text) : text;
    if (rule.regex.test(haystack)) {
      reasons.push(rule.label);
    }
  }
  return reasons;
}

export function normalizeJob(job, queryTags = []) {
  const plainText = stripHtml(`${job.title || ''} ${job.excerpt || ''} ${job.description || ''}`);
  const classification = classifyJob(job, plainText);
  const cautionReasons = getCautionReasons(plainText);
  const locationRestrictions = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions
    : [];

  const himalayasUrl =
    typeof job.guid === 'string' && job.guid.startsWith('https://himalayas.app/')
      ? job.guid
      : 'https://himalayas.app';

  return {
    id: job.guid || job.applicationLink,
    guid: job.guid || null,
    title: job.title || 'Untitled Role',
    companyName: job.companyName || 'Unknown Company',
    companyLogo: job.companyLogo || null,
    locationLabel: formatLocation(locationRestrictions),
    locationRestrictions,
    isIndiaSpecific: isIndiaSpecific(locationRestrictions),
    employmentType: job.employmentType || null,
    seniority: Array.isArray(job.seniority) ? job.seniority : [],
    pubDate: typeof job.pubDate === 'number' ? job.pubDate : null,
    expiryDate: typeof job.expiryDate === 'number' ? job.expiryDate : null,
    // Keep the Himalayas applicationLink completely unchanged per API terms.
    applicationLink: job.applicationLink,
    himalayasUrl,
    matchedRoles: detectMatchedRoles(job, queryTags),
    checkBeforeApplying: cautionReasons.length > 0,
    cautionReasons,
    ...classification,
  };
}

export function compareJobs(a, b) {
  if (a.priorityRank !== b.priorityRank) {
    return a.priorityRank - b.priorityRank;
  }
  const pubA = a.pubDate || 0;
  const pubB = b.pubDate || 0;
  return pubB - pubA;
}

export { ROLE_MATCHERS };
