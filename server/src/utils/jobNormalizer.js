const SENIOR_TITLE_REGEX =
  /(?:\b(?:senior|lead|staff|principal|head|manager|director|cto|vp|vice\s+president|chief\s+technology\s+officer|architect|founding\s+engineer|mid[\s-]?level)\b|\bsr\.(?!\w)|\bsr\b|\b(?:sde|swe|mts|software\s+engineer|software\s+developer|engineer|developer|programmer|analyst)\s*[-–—]?\s*(?:[2-9]|ii|iii|iv|v)\b|\blevel\s*(?:[2-9]|ii|iii|iv|v)\b|\b(?:l[3-9]|e[4-9]|ic[3-9]|t[5-9])\b)/i;

// Separate case-sensitive check for standalone Roman numeral seniority suffixes like "Backend Engineer III" or "SDE-II".
const ROMAN_LEVEL_SUFFIX_REGEX =
  /(?:^|[\s\-–—(/])(?:II|III|IV|V)(?:$|[\s,)\-/])/;

// Whole-word match so words like "internal" or "international" do not count.
const INTERN_REGEX = /\bintern(?:ship|s)?\b/i;

const FRESHER_PHRASE_REGEX =
  /\b(?:freshers?|new\s+grad(?:uate)?s?|graduate\s+trainees?|trainees?|0\s*(?:-|–|—|to)\s*1\s*(?:years?|yrs?)|no\s+(?:prior\s+)?experience\s+(?:required|needed))\b/i;

const ENTRY_TITLE_REGEX =
  /(?:\b(?:entry[\s-]?level|junior|graduate|grad)\b|\bjr\.(?!\w)|\bjr\b|\b(?:sde|swe|mts|software\s+engineer|software\s+developer|engineer|developer)\s*[-–—]?\s*(?:1|i)\b)/i;

const NON_SOFTWARE_TITLE_REGEX =
  /\b(?:sales|account\s+executive|account\s+manager|business\s+development|bdr|sdr|marketing|seo|social\s+media|content\s+writer|copywriter|copy\s+editor|recruiter|recruiting|talent\s+acquisition|human\s+resources|hr\b|payroll|finance|financial|accountant|accounting|collections|tax|audit|legal|counsel|paralegal|compliance|customer\s+(?:support|success|service)|client\s+service|virtual\s+assistant|executive\s+assistant|administrative|office\s+manager|data\s+entry|graphic\s+design(?:er)?|video\s+editor|animator|motion\s+design(?:er)?|illustrator|photographer|supply\s+chain|logistics|procurement|warehouse|operations?\s+(?:intern|associate|specialist|coordinator|analyst|executive)|product\s+manager|project\s+manager|program\s+manager|scrum\s+master|business\s+analyst|tutor|annotat(?:or|ion)|rlhf|labeler|translator|interpreter|teacher|instructor|nurse|doctor|pharmacist|clinical|biotech|chemist|chemical|civil\s+engineer|mechanical\s+engineer|electrical\s+engineer|structural\s+engineer|hardware\s+engineer|manufacturing|automotive|driver|chef|retail|store\s+manager|solutions?\s+consultant|pre[\s-]?sales|community\s+manager|public\s+relations|events?\s+coordinator|growth\s+hacker|risk\s+analyst|fraud\s+analyst|credit\s+analyst|underwriter|merchant\s+onboarding|field\s+executive)\b/i;

// Strong software/web/dev role keywords checked against the job title.
const SOFTWARE_TITLE_REGEX =
  /\b(?:software|developer|programmer|coder|sde|swe|react(?:js|\.js)?|next\.?js|node(?:\.?js)?|mern|mean|express(?:\.?js)?|mongodb|full[\s-]?stack|front[\s-]?end|back[\s-]?end|web\s+(?:engineer|dev|developer|application|app)|ui\s+(?:engineer|developer)|ux\s+engineer|javascript|typescript|java\b|python|golang|go\s+developer|php|ruby|rails|django|flask|spring\s+boot|\.net|c#|c\+\+|rust\s+(?:engineer|developer)|kotlin|swift|flutter|react\s+native|android|ios|mobile\s+(?:app\s+)?(?:engineer|developer)|qa\s+(?:engineer|intern|analyst|automation)|sdet|test\s+automation|automation\s+engineer|devops|site\s+reliability|sre\b|cloud\s+(?:engineer|developer)|platform\s+engineer|application\s+engineer|api\s+developer|graphql|vue(?:\.?js)?|angular|sql\s+developer|data\s+engineer|ml\s+engineer|ai\s+engineer|software\s+engineering|engineering\s+intern|computer\s+science|tech\s+intern|it\s+intern|coding|wordpress\s+developer|shopify\s+developer|salesforce\s+developer)\b/i;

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

const INDIA_LOCATION_REGEX =
  /\b(?:india|bengaluru|bangalore|hyderabad|pune|mumbai|navi\s+mumbai|thane|delhi|new\s+delhi|ncr|gurgaon|gurugram|noida|chennai|kolkata|jaipur|ahmedabad|kochi|cochin|indore|chandigarh|mohali|thiruvananthapuram|trivandrum|coimbatore|nagpur|lucknow|surat|vadodara|bhubaneswar|mysuru|mysore|visakhapatnam|vizag|karnataka|maharashtra|telangana|tamil\s+nadu|uttar\s+pradesh|haryana|kerala|gujarat|west\s+bengal)\b/i;

const WORLDWIDE_LOCATION_REGEX =
  /\b(?:worldwide|global|globally|anywhere|work\s+from\s+anywhere|all\s+locations|any\s+location|distributed|apac|asia[\s-]?pacific|asia)\b/i;

// Common foreign country/region/city names that restrict a remote listing outside India.
const FOREIGN_LOCATION_REGEX =
  /\b(?:us|usa|u\.s\.a?\.?|united\s+states|north\s+america|latin\s+america|latam|americas|south\s+america|canada|toronto|vancouver|montreal|ottawa|uk|u\.k\.?|united\s+kingdom|britain|england|scotland|ireland|dublin|europe|european\s+union|eu|eea|emea|germany|berlin|munich|hamburg|france|paris|netherlands|amsterdam|spain|madrid|barcelona|portugal|lisbon|italy|milan|rome|poland|warsaw|krakow|sweden|stockholm|norway|oslo|denmark|copenhagen|finland|helsinki|switzerland|zurich|austria|vienna|belgium|brussels|czech|prague|romania|ukraine|israel|tel\s+aviv|uae|dubai|abu\s+dhabi|saudi\s+arabia|australia|sydney|melbourne|brisbane|new\s+zealand|auckland|singapore|japan|tokyo|korea|seoul|china|beijing|shanghai|hong\s+kong|taiwan|taipei|philippines|manila|vietnam|indonesia|malaysia|thailand|mexico|brazil|sao\s+paulo|argentina|buenos\s+aires|colombia|chile|south\s+africa|nigeria|kenya|egypt|san\s+francisco|sf\b|bay\s+area|new\s+york|nyc|seattle|austin|boston|chicago|los\s+angeles|la\b|denver|miami|atlanta|dallas|houston|washington\s*d\.?c\.?|california|texas|colorado|florida|illinois|massachusetts|virginia|georgia|north\s+carolina|mountain\s+view|menlo\s+park|palo\s+alto|sunnyvale|bellevue|san\s+jose|san\s+diego|portland|philadelphia|phoenix|est|edt|pst|pdt|cst|cdt|mst|mdt|cet|cest)\b/i;

// Catches foreign-only restrictions embedded directly in job titles, e.g. "(Remote - US)", "[EU Only]".
const FOREIGN_TITLE_RESTRICTION_REGEX =
  /(?:\(|\[|[-–—|/,]\s*)(?:remote\s*[-–—:,]?\s*)?(?:us|usa|u\.s\.|united\s+states|north\s+america|canada|uk|united\s+kingdom|eu|europe|emea|latam|australia|singapore|germany|france|ireland|brazil|mexico|japan)(?:\s+only|\s+remote|\s+based)?\s*(?:\)|\]|$)/i;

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

function decodeEntities(input = '') {
  return input
    .replace(
      /&(?:nbsp|amp|lt|gt|quot|#39|apos|ndash|mdash|#x2013|#x2014|#8211|#8212);/gi,
      (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] || ' '
    )
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number.parseInt(code, 10);
      return n >= 32 && n <= 126 ? String.fromCharCode(n) : ' ';
    });
}

export function stripHtml(input = '') {
  if (!input || typeof input !== 'string') return '';
  // Decode first so entity-escaped HTML (e.g., Greenhouse `content`) is stripped cleanly.
  const decoded = decodeEntities(input);
  const withoutTags = decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/?(?:br|p|li|ul|ol|div|h[1-6]|tr|td)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  return decodeEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

export function isSeniorTitle(title = '') {
  if (!title) return false;
  if (SENIOR_TITLE_REGEX.test(title)) return true;
  // Avoid matching "Part II" only when unrelated; for tech titles, II/III/IV/V indicates non-entry.
  if (ROMAN_LEVEL_SUFFIX_REGEX.test(title)) return true;
  return false;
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
  const tags = Array.isArray(job.tags) ? job.tags.join(' ') : '';

  if (NON_SOFTWARE_TITLE_REGEX.test(title) && !EXPLICIT_DEV_OVERRIDE_REGEX.test(title)) {
    return false;
  }

  if (SOFTWARE_TITLE_REGEX.test(title)) {
    return true;
  }

  if (
    /\b(?:engineer|trainee|apprentice|intern(?:ship)?|graduate|new\s+grad|fresher|associate|specialist)\b/i.test(
      title
    ) &&
    SOFTWARE_CATEGORY_REGEX.test(`${categories} ${parentCategories} ${tags}`) &&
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

export function requiresTwoPlusYearsExperience(text = '') {
  if (!text) return false;

  for (const regex of EXPERIENCE_PATTERNS) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const matchedPhrase = match[0];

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

      const surrounding = text.slice(
        Math.max(0, match.index - 12),
        Math.min(text.length, match.index + matchedPhrase.length + 12)
      );
      if (
        /\b(?:ago|next|past|last|future|coming)\b/i.test(surrounding) &&
        !/\b(?:experience|exp|minimum|at\s+least)\b/i.test(matchedPhrase)
      ) {
        continue;
      }

      return true;
    }
  }

  return false;
}

function normalizeCountryList(locationRestrictions) {
  if (!Array.isArray(locationRestrictions)) return [];
  return [...new Set(locationRestrictions.map((l) => String(l || '').trim()).filter(Boolean))];
}

function isEntryIndia(entry) {
  const trimmed = String(entry || '').trim();
  if (!trimmed) return false;
  if (/^in$/i.test(trimmed)) return true;
  return INDIA_LOCATION_REGEX.test(trimmed);
}

/**
 * Checks whether a job is eligible for someone in India.
 * Excludes remote roles restricted to other countries (e.g., "Remote - US", "US Only", "Europe").
 */
export function isEligibleForIndia(locationRestrictions, title = '') {
  const list = normalizeCountryList(locationRestrictions);
  const combined = list.join(', ');
  const hasExplicitIndiaInLocation = list.some((entry) => isEntryIndia(entry));
  const hasExplicitIndiaInTitle = INDIA_LOCATION_REGEX.test(title);

  // If the title explicitly locks the job to another country/region (e.g. "Remote - US"), exclude it.
  if (
    !hasExplicitIndiaInLocation &&
    !hasExplicitIndiaInTitle &&
    FOREIGN_TITLE_RESTRICTION_REGEX.test(title)
  ) {
    return false;
  }

  // Empty restrictions (Himalayas worldwide feed / Remote OK blank location) mean globally open.
  if (list.length === 0) {
    return true;
  }

  // Explicit India or Indian city in any listed location allows it.
  if (hasExplicitIndiaInLocation) {
    return true;
  }

  // Allow explicitly worldwide / APAC / Asia listings unless accompanied by a country-only restriction.
  const hasWorldwide = WORLDWIDE_LOCATION_REGEX.test(combined);
  const hasForeign = FOREIGN_LOCATION_REGEX.test(combined);

  if (hasWorldwide) {
    // e.g. "Remote - Worldwide" -> allow; "Worldwide (US/EU only)" -> reject.
    if (/\bonly\b/i.test(combined) && hasForeign) {
      return false;
    }
    return true;
  }

  // Pure "Remote" with no foreign country restriction is allowed.
  if (/^\s*remote\s*$/i.test(combined) || /^\s*fully\s+remote\s*$/i.test(combined)) {
    return true;
  }

  // Foreign location without India or Worldwide (e.g. "Remote - US", "US Only", "United Kingdom") -> exclude.
  if (hasForeign) {
    return false;
  }

  // Unknown non-empty location string (e.g. "multiple" for an India company) -> allow only if not foreign;
  // safer to treat unknown ambiguous strings as non-India unless explicitly India or remote/worldwide.
  if (/\bmultiple\b/i.test(combined)) {
    return false;
  }

  return false;
}

export function isIndiaSpecific(locationRestrictions) {
  const list = normalizeCountryList(locationRestrictions);
  return list.length > 0 && list.some((entry) => isEntryIndia(entry));
}

export function formatLocation(locationRestrictions, isRemote = false) {
  const unique = normalizeCountryList(locationRestrictions);
  if (unique.length === 0) {
    return 'Worldwide (open to India)';
  }
  if (unique.length === 1) {
    const only = unique[0];
    if (WORLDWIDE_LOCATION_REGEX.test(only)) {
      return isRemote ? `${only} (Remote)` : only;
    }
    if (/^remote$/i.test(only)) {
      return 'Worldwide (Remote)';
    }
    if (isEntryIndia(only) && !/\bindia\b/i.test(only)) {
      return isRemote ? `${only}, India (Remote)` : `${only}, India`;
    }
    return isRemote && !/remote/i.test(only) ? `${only} (Remote)` : only;
  }
  const indiaEntries = unique.filter((l) => isEntryIndia(l));
  if (indiaEntries.length > 0) {
    const othersCount = unique.length - indiaEntries.length;
    const base = indiaEntries.length === 1 ? indiaEntries[0] : 'India';
    const label = /\bindia\b/i.test(base) ? base : `${base}, India`;
    return othersCount > 0
      ? `${label} + ${othersCount} other${othersCount === 1 ? '' : 's'}`
      : `${label}${isRemote && !/remote/i.test(label) ? ' (Remote)' : ''}`;
  }
  if (unique.length <= 2) {
    return unique.join(', ');
  }
  return `${unique.slice(0, 2).join(', ')} + ${unique.length - 2} more`;
}

export function detectMatchedRoles(job, queryTags = []) {
  const tags = new Set(
    queryTags.filter((tag) => ROLE_MATCHERS.some((matcher) => matcher.key === tag))
  );

  const haystack = [
    job.title || '',
    ...(Array.isArray(job.categories) ? job.categories : []),
    ...(Array.isArray(job.tags) ? job.tags : []),
  ].join(' ');

  for (const matcher of ROLE_MATCHERS) {
    if (matcher.regex.test(haystack)) {
      tags.add(matcher.key);
    }
  }

  return [...tags];
}

/**
 * Classifies a job by seniority/level.
 * Important:
 * - Never treats Senior/Lead/Staff/Principal/Head/Manager/Director/CTO/SDE 2/II/III titles as entry-level.
 * - Never assumes a job is fresher/entry-level just because no experience is mentioned.
 */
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

  if (seniorTitle) {
    return {
      tier: 'senior',
      priorityRank: 6,
      levelLabel: 'Senior / Lead / Mid+',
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

  // No positive intern, fresher, or entry-level signal -> NOT treated as fresher/entry.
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

export function buildCompanyKey(companyName = '') {
  return String(companyName || '')
    .toLowerCase()
    .replace(/\b(?:pvt\.?|private|limited|ltd\.?|inc\.?|incorporated|llc|llp|corp\.?|corporation|co\.?)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildTitleKey(title = '') {
  return String(title || '')
    .toLowerCase()
    .replace(/\(\s*remote[^)]*\)/g, ' ')
    .replace(/\[\s*remote[^\]]*\]/g, ' ')
    .replace(/\bremote\s+position\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildLocationKey(locationRestrictions = []) {
  const list = normalizeCountryList(locationRestrictions);
  if (list.length === 0) return 'worldwide';

  const tokens = list
    .map((loc) =>
      loc
        .toLowerCase()
        .replace(/\bbangalore\b/g, 'bengaluru')
        .replace(/\bgurgaon\b/g, 'gurugram')
        .replace(/\bcochin\b/g, 'kochi')
        .replace(/\btrivandrum\b/g, 'thiruvananthapuram')
        .replace(/\bmysore\b/g, 'mysuru')
        .replace(/\(\s*remote\s*\)/g, '')
        .replace(/\bremote\b/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
    )
    .filter(Boolean);

  if (tokens.length === 0) return 'worldwide';
  return [...new Set(tokens)].sort().join('|');
}

export function buildCrossDedupeKey(companyName, title, locationKey) {
  return `${buildCompanyKey(companyName)}::${buildTitleKey(title)}::${locationKey || 'worldwide'}`;
}

export function normalizeUrl(rawUrl = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl);
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.toLowerCase().startsWith('utm_') || key.toLowerCase() === 'ref') {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hostname = parsed.hostname.toLowerCase();
    parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, '');
  }
}

export function toValidDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const REQUIREMENTS_SECTION_REGEX =
  /\b(?:requirements?|qualifications?|who\s+you\s+are|what\s+you(?:'ll|\s+will)?\s+bring|what\s+we(?:'re|\s+are)\s+looking\s+for|must[\s-]?haves?|minimum\s+qualifications?|preferred\s+qualifications?|required\s+skills?|technical\s+skills?|skills?\s+required|eligibility|education|graduation|batch|experience\s+required|you\s+should\s+have|ideal\s+candidate|about\s+you|tech\s+stack)\b/i;

/**
 * Extracts a compact description for Gemini scoring while preserving the
 * requirements/qualifications/eligibility sections of long job posts.
 */
export function extractRelevantDescription(plainText = '', maxChars = 4500) {
  const clean = String(plainText || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length <= maxChars) {
    return clean;
  }

  const openingChars = 1200;
  const opening = clean.slice(0, openingChars).trim();
  const remainder = clean.slice(openingChars);

  const match = REQUIREMENTS_SECTION_REGEX.exec(remainder);
  if (!match) {
    // No clear requirements heading found; keep both opening and tail (where requirements often sit).
    const tailBudget = Math.max(0, maxChars - opening.length - 10);
    const tail = remainder.slice(Math.max(0, remainder.length - tailBudget)).trim();
    return `${opening} ... ${tail}`.slice(0, maxChars);
  }

  // Start slightly before the matched heading for context and keep as much of requirements as fits.
  const start = Math.max(0, match.index - 80);
  const sectionBudget = Math.max(0, maxChars - opening.length - 10);
  const requirementsChunk = remainder.slice(start, start + sectionBudget).trim();
  return `${opening} ... ${requirementsChunk}`.slice(0, maxChars);
}

/**
 * Shared normalizer for raw job records produced by any source adapter
 * (Himalayas, Remote OK, Greenhouse, Lever, Ashby).
 */
export function evaluateAndNormalizeCandidate(candidate, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!candidate?.applyUrl || !candidate?.sourceKey || !candidate?.sourceJobId) {
    return { kept: false, reason: 'missing_link' };
  }

  if (isExpired({ expiryDate: candidate.expiryDateSeconds }, nowSeconds)) {
    return { kept: false, reason: 'expired' };
  }

  if (hasPastYearInTitle(candidate.title)) {
    return { kept: false, reason: 'outdated_title' };
  }

  if (!isEligibleForIndia(candidate.locationRestrictions, candidate.title)) {
    return { kept: false, reason: 'location' };
  }

  if (!isSoftwareRole(candidate)) {
    return { kept: false, reason: 'non_software' };
  }

  const plainDescription = stripHtml(`${candidate.excerpt || ''} ${candidate.description || ''}`);
  if (requiresTwoPlusYearsExperience(plainDescription)) {
    return { kept: false, reason: 'experience' };
  }

  const fullText = stripHtml(
    `${candidate.title || ''} ${candidate.excerpt || ''} ${candidate.description || ''}`
  );
  const classification = classifyJob(candidate, fullText);
  const cautionReasons = getCautionReasons(fullText);
  const locationRestrictions = normalizeCountryList(candidate.locationRestrictions);
  const locationKey = buildLocationKey(locationRestrictions);
  const companyKey = buildCompanyKey(candidate.companyName);
  const crossDedupeKey = buildCrossDedupeKey(
    candidate.companyName,
    candidate.title,
    locationKey
  );
  const descriptionSnippet = extractRelevantDescription(plainDescription, 4500);

  const publishedAt = toValidDate(candidate.publishedAt);
  const expiryDate =
    typeof candidate.expiryDateSeconds === 'number' && !Number.isNaN(candidate.expiryDateSeconds)
      ? new Date(candidate.expiryDateSeconds * 1000)
      : toValidDate(candidate.expiryDate);

  return {
    kept: true,
    job: {
      sourceKey: candidate.sourceKey,
      provider: candidate.provider,
      sourceLabel: candidate.sourceLabel,
      sourceJobId: String(candidate.sourceJobId),
      jobUrl: candidate.jobUrl || candidate.applyUrl,
      applyUrl: candidate.applyUrl,
      normalizedJobUrl: normalizeUrl(candidate.jobUrl || candidate.applyUrl),

      crossDedupeKey,
      title: candidate.title || 'Untitled Role',
      companyName: candidate.companyName || 'Unknown Company',
      companyKey,
      companyLogo: candidate.companyLogo || null,
      locationLabel: formatLocation(locationRestrictions, Boolean(candidate.isRemote)),
      locationKey,
      locationRestrictions,
      isIndiaSpecific: isIndiaSpecific(locationRestrictions),
      employmentType: candidate.employmentType || null,
      seniority: Array.isArray(candidate.seniority) ? candidate.seniority : [],
      matchedRoles: detectMatchedRoles(candidate, candidate.queryTags || []),
      descriptionSnippet,

      // Original publish date ONLY (null if the source doesn't provide one).
      publishedAt,
      expiryDate,

      checkBeforeApplying: cautionReasons.length > 0,
      cautionReasons,
      ...classification,
    },
  };
}

export function compareJobs(a, b) {
  if (a.priorityRank !== b.priorityRank) {
    return a.priorityRank - b.priorityRank;
  }
  const timeA = a.effectiveDate ? new Date(a.effectiveDate).getTime() : 0;
  const timeB = b.effectiveDate ? new Date(b.effectiveDate).getTime() : 0;
  return timeB - timeA;
}

export { ROLE_MATCHERS };
