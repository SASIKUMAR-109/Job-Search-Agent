import crypto from 'node:crypto';

const COOKIE_NAME = 'jsa_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const FAILED_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_BEFORE_LOCK = 5;

const failedAttempts = new Map();

function getAppPassword() {
  return process.env.APP_PASSWORD || '';
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET?.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  // Fallback derived from APP_PASSWORD when SESSION_SECRET isn't explicitly set.
  const pw = getAppPassword();
  return pw
    ? crypto.createHash('sha256').update(`jsa-session-secret:${pw}`).digest('hex')
    : '';
}

export function isAuthEnabled() {
  return Boolean(getAppPassword());
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeEqual(a = '', b = '') {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signPayload(payloadB64) {
  const secret = getSessionSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken() {
  const payload = JSON.stringify({
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  });
  const payloadB64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (!safeEqual(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    return typeof parsed?.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function getFailureRecord(ip) {
  const now = Date.now();
  const existing = failedAttempts.get(ip);
  if (!existing || now - existing.firstAttemptAt > FAILED_WINDOW_MS) {
    return { count: 0, firstAttemptAt: now, lockedUntil: 0 };
  }
  return existing;
}

export function setSessionCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

export function isRequestAuthenticated(req) {
  if (!isAuthEnabled()) return true;
  const token = req.cookies?.[COOKIE_NAME];
  return verifySessionToken(token);
}

export function requireAuth(req, res, next) {
  if (!isAuthEnabled()) {
    // Fail closed on Vercel if APP_PASSWORD was forgotten in production environment variables.
    if (process.env.VERCEL) {
      return res.status(503).json({
        error: 'APP_PASSWORD is not configured on this deployment.',
      });
    }
    return next();
  }

  if (isRequestAuthenticated(req)) {
    return next();
  }

  return res.status(401).json({
    error: 'Authentication required. Please sign in with your password.',
    authRequired: true,
  });
}

export async function handleLogin(req, res) {
  if (!isAuthEnabled()) {
    if (process.env.VERCEL) {
      return res.status(503).json({
        error: 'APP_PASSWORD is not configured on this deployment.',
      });
    }
    return res.json({ ok: true, authEnabled: false });
  }

  const ip = getClientIp(req);
  const record = getFailureRecord(ip);
  const now = Date.now();

  if (record.lockedUntil > now) {
    const waitSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    res.set('Retry-After', String(waitSeconds));
    return res.status(429).json({
      error: `Too many wrong password attempts. Please wait ${waitSeconds}s before trying again.`,
    });
  }

  const submitted = String(req.body?.password || '');
  const expected = getAppPassword();

  if (!safeEqual(submitted, expected)) {
    const nextCount = record.count + 1;
    const delayMs =
      nextCount <= 2 ? 500 : nextCount <= 4 ? 1500 : 3000;
    const lockedUntil =
      nextCount >= MAX_FAILED_BEFORE_LOCK ? now + FAILED_WINDOW_MS : 0;

    failedAttempts.set(ip, {
      count: nextCount,
      firstAttemptAt: record.firstAttemptAt,
      lockedUntil,
    });

    await delay(delayMs);

    if (lockedUntil > 0) {
      const waitSeconds = Math.ceil(FAILED_WINDOW_MS / 1000);
      res.set('Retry-After', String(waitSeconds));
      return res.status(429).json({
        error: `Too many wrong password attempts. Locked for ${Math.ceil(waitSeconds / 60)} minutes.`,
      });
    }

    return res.status(401).json({
      error: 'Incorrect password. Please try again.',
    });
  }

  failedAttempts.delete(ip);
  const token = createSessionToken();
  setSessionCookie(res, token);
  return res.json({ ok: true, authEnabled: true });
}

export function handleLogout(_req, res) {
  clearSessionCookie(res);
  return res.json({ ok: true });
}

export function handleAuthStatus(req, res) {
  const authEnabled = isAuthEnabled();
  const authenticated = authEnabled ? isRequestAuthenticated(req) : !process.env.VERCEL;
  return res.json({
    authEnabled,
    authenticated,
  });
}

export { COOKIE_NAME, failedAttempts };
