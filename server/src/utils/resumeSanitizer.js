import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// All local resume files live inside gitignored server/data/
export const DATA_DIR = path.resolve(__dirname, '../../data');
const ALLOWED_RESUME_FILES = ['resume.txt', 'resume.md', 'resume.pdf'];

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

// Matches Indian (+91 / 10-digit mobile) and international phone formats without stripping years or tech versions.
const PHONE_REGEX =
  /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?)?(?:\d{3,5}[\s.-]\d{3,5}(?:[\s.-]\d{2,4})?|\b[6-9]\d{9}\b|\b\d{10}\b)/g;

const LINKEDIN_REGEX =
  /(?:https?:\/\/)?(?:www\.)?(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s,;)]+/gi;

const GITHUB_REGEX =
  /(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s,;)]+/gi;

// General URLs & common portfolio domains (careful not to match Node.js, React.js, Next.js, Express.js, Socket.io).
const PORTFOLIO_URL_REGEX =
  /(?:https?:\/\/|www\.)[^\s,;)]+/gi;

const PORTFOLIO_DOMAIN_REGEX =
  /\b(?!(?:node|next|react|vue|express|nuxt|nest|alpine|three|chart|socket|d3|p5)\.(?:js|io)\b)[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:vercel\.app|netlify\.app|github\.io|pages\.dev|web\.app|herokuapp\.com|onrender\.com|surge\.sh|me|portfolio|site|website|dev|tech|xyz|online|in|co|com|org|io)(?:\/[^\s,;)]*)?\b/gi;

const PIN_ZIP_REGEX = /\b(?:pin\s*(?:code)?\s*[:\-]?\s*)?\d{6}\b|\b\d{5}(?:-\d{4})?\b/gi;

const ADDRESS_LABEL_LINE_REGEX =
  /^\s*(?:address|home\s+address|current\s+address|permanent\s+address|location|residing\s+at|city)\s*[:\-].*$/i;

const ADDRESS_KEYWORD_LINE_REGEX =
  /\b(?:door\s*no|d\.?\s*no|flat\s*no|flat|apt\.?|apartment|plot\s*no|house\s*no|h\.?\s*no|street|st\.?|road|rd\.?|lane|ln\.?|avenue|ave\.?|boulevard|blvd\.?|nagar|colony|layout|sector|phase\s+\d|taluk|mandal|district|dist\.?|near\s+|opp(?:osite)?\s+|pincode|pin\s*code|zip\s*code|postal\s*code)\b/i;

function escapeRegex(value = '') {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripPhoneMatches(text) {
  return text.replace(PHONE_REGEX, (match) => {
    const digitsOnly = match.replace(/\D/g, '');
    // Ignore short numeric patterns (e.g. years like "2024 - 2026" or "2022").
    if (digitsOnly.length < 10 || digitsOnly.length > 13) {
      return match;
    }
    return '[PHONE REMOVED]';
  });
}

function stripAddressLines(text) {
  const lines = text.split(/\r?\n/);
  const cleaned = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    // Never wipe obvious education/experience/project lines just because they contain "Phase 1" or "St".
    const looksLikeProjectOrEdu =
      /\b(?:university|college|institute|b\.?tech|b\.?e\.?|m\.?tech|b\.?sc|bca|mca|cgpa|gpa|built|developed|implemented|engineered|intern|experience|projects?|skills?|summary|education)\b/i.test(
        trimmed
      );

    if (ADDRESS_LABEL_LINE_REGEX.test(trimmed)) {
      return '[ADDRESS REMOVED]';
    }

    if (!looksLikeProjectOrEdu && ADDRESS_KEYWORD_LINE_REGEX.test(trimmed)) {
      // Check if it looks like a short contact/address line rather than a paragraph describing work.
      if (trimmed.length <= 120) {
        return '[ADDRESS REMOVED]';
      }
    }

    return line;
  });

  return cleaned.join('\n').replace(PIN_ZIP_REGEX, (match) => {
    // Only strip 6-digit Indian PIN codes or explicit ZIP codes, not short numbers like salary.
    if (/pin|^\d{6}$|^\d{5}-\d{4}$/i.test(match)) {
      return '[ADDRESS REMOVED]';
    }
    return match;
  });
}

function stripName(text, fullName = '') {
  const cleanName = String(fullName || '').trim();
  let output = text;

  // Strip explicit "Name: ..." label lines.
  output = output.replace(/^\s*(?:full\s+)?name\s*[:\-].*$/gim, '[NAME REMOVED]');

  if (cleanName) {
    const fullRegex = new RegExp(`\\b${escapeRegex(cleanName)}\\b`, 'gi');
    output = output.replace(fullRegex, '[NAME REMOVED]');

    // Also strip individual name parts >= 3 chars if the user entered a multi-word full name.
    const parts = cleanName
      .split(/\s+/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 3);
    if (parts.length >= 2) {
      for (const part of parts) {
        const partRegex = new RegExp(`\\b${escapeRegex(part)}\\b`, 'gi');
        output = output.replace(partRegex, '[NAME REMOVED]');
      }
    }
  } else {
    // Heuristic fallback: if the very first non-empty line is just 2-4 capitalized words
    // and looks like a standalone header name (not a section heading), redact it.
    const lines = output.split(/\r?\n/);
    const firstIdx = lines.findIndex((l) => l.trim().length > 0);
    if (firstIdx !== -1 && firstIdx <= 1) {
      const candidate = lines[firstIdx].trim();
      const isHeading =
        /\b(?:resume|curriculum|vitae|summary|objective|skills?|experience|education|projects?|developer|engineer|intern|software|full[\s-]?stack)\b/i.test(
          candidate
        );
      if (
        !isHeading &&
        /^[A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*){1,3}$/.test(candidate) &&
        candidate.length <= 45
      ) {
        lines[firstIdx] = '[NAME REMOVED]';
        output = lines.join('\n');
      }
    }
  }

  return output;
}

/**
 * Strips PII before sending resume text to Gemini:
 * name, email, phone, address/PIN, LinkedIn, GitHub, and portfolio/website links.
 */
export function sanitizeResumeText(rawText = '', { fullName = '' } = {}) {
  if (!rawText || typeof rawText !== 'string') return '';

  let sanitized = rawText;

  // Strip labeled social/portfolio lines first.
  sanitized = sanitized.replace(/^\s*(?:linkedin|github|portfolio|website|blog)\s*[:\-]\s*\S+.*$/gim, (line) => {
    if (/linkedin/i.test(line)) return '[LINKEDIN REMOVED]';
    if (/github/i.test(line)) return '[GITHUB REMOVED]';
    return '[PORTFOLIO REMOVED]';
  });

  sanitized = sanitized.replace(EMAIL_REGEX, '[EMAIL REMOVED]');
  sanitized = sanitized.replace(LINKEDIN_REGEX, '[LINKEDIN REMOVED]');
  sanitized = sanitized.replace(GITHUB_REGEX, '[GITHUB REMOVED]');
  sanitized = sanitized.replace(PORTFOLIO_URL_REGEX, '[PORTFOLIO REMOVED]');
  sanitized = sanitized.replace(PORTFOLIO_DOMAIN_REGEX, '[PORTFOLIO REMOVED]');
  sanitized = stripPhoneMatches(sanitized);
  sanitized = stripAddressLines(sanitized);
  sanitized = stripName(sanitized, fullName);

  // Clean up repeated blank lines and collapse consecutive duplicate placeholders nicely.
  sanitized = sanitized
    .replace(/(?:\[ADDRESS REMOVED\]\s*){2,}/g, '[ADDRESS REMOVED] ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return sanitized;
}

export function computeProfileHash(sanitizedResume = '', skills = []) {
  const normalizedSkills = [...new Set(skills.map((s) => String(s).trim().toLowerCase()).filter(Boolean))]
    .sort()
    .join(',');
  const payload = `${String(sanitizedResume || '').trim()}\n::SKILLS::\n${normalizedSkills}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function extractTextFromPdfBuffer(buffer) {
  const mod = await import('pdf-parse');
  // Support both pdf-parse v1 (default function) and v2 (PDFParse class).
  if (typeof mod.default === 'function') {
    const parsed = await mod.default(buffer);
    return parsed?.text || '';
  }
  if (typeof mod.PDFParse === 'function') {
    const parser = new mod.PDFParse({ data: buffer });
    const result = await parser.getText();
    await parser.destroy?.();
    return result?.text || '';
  }
  throw new Error('Unsupported pdf-parse version.');
}

export async function saveLocalResume({ fileName, content, isBase64 = false }) {
  await ensureDataDir();
  const ext = path.extname(fileName || 'resume.txt').toLowerCase();
  const safeName =
    ext === '.pdf' ? 'resume.pdf' : ext === '.md' ? 'resume.md' : 'resume.txt';

  // Remove older resume variants so only the latest file is active.
  for (const existing of ALLOWED_RESUME_FILES) {
    if (existing !== safeName) {
      await fs.unlink(path.join(DATA_DIR, existing)).catch(() => {});
    }
  }

  const targetPath = path.join(DATA_DIR, safeName);
  if (isBase64) {
    const buffer = Buffer.from(content, 'base64');
    await fs.writeFile(targetPath, buffer);
  } else {
    await fs.writeFile(targetPath, String(content || ''), 'utf8');
  }

  return { fileName: safeName, targetPath };
}

export async function loadLocalResume() {
  await ensureDataDir();
  for (const candidate of ALLOWED_RESUME_FILES) {
    const filePath = path.join(DATA_DIR, candidate);
    try {
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) continue;

      if (candidate.endsWith('.pdf')) {
        const buffer = await fs.readFile(filePath);
        const text = await extractTextFromPdfBuffer(buffer);
        return {
          exists: true,
          fileName: candidate,
          updatedAt: stat.mtime,
          rawText: text,
        };
      }

      const text = await fs.readFile(filePath, 'utf8');
      return {
        exists: true,
        fileName: candidate,
        updatedAt: stat.mtime,
        rawText: text,
      };
    } catch (err) {
      if (err.code === 'ENOENT') continue;
      throw err;
    }
  }

  return {
    exists: false,
    fileName: null,
    updatedAt: null,
    rawText: '',
  };
}
