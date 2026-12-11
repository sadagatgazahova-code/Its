import crypto from 'node:crypto';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  sub: string;
  email: string;
  exp: number;
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

export function signSessionToken(
  userId: string,
  email: string,
  ttlSeconds: number = 60 * 60 * 24 * 7,
  secretOverride?: string,
): string {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadObj: SessionPayload = {
    sub: userId,
    email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payload = toBase64Url(JSON.stringify(payloadObj));
  const data = `${header}.${payload}`;
  const sig = crypto
    .createHmac('sha256', secretOverride ?? getSigningSecret())
    .update(data)
    .digest();
  return `${data}.${toBase64Url(sig)}`;
}

export function verifySessionToken(
  token: string,
  secretOverride?: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', secretOverride ?? getSigningSecret())
      .update(`${header}.${payload}`)
      .digest();
    const actualSig = fromBase64Url(signature);
    if (expectedSig.length !== actualSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

    const parsed = JSON.parse(fromBase64Url(payload).toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.email !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= nowSec) return null;
    return parsed;
  } catch {
    return null;
  }
}
