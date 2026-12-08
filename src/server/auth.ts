import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { find, type KdfParams, type Sealed, type UserRecord } from './db';
import type { PublicUser } from '../lib/types';

const DEV_SECRET = 'dev-only-change-me';
export function jwtSecret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) {
    if (process.env.NODE_ENV !== 'development') throw new Error('JWT_SECRET must be set in production');
    return DEV_SECRET;
  }
  return s;
}

// ---- Password hashing: salted scrypt, stored as "scrypt$salt$hash" ----
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

/** For reset tokens/codes: fast SHA-256, compared in constant time. */
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function signToken(userId: string, version = 0) {
  return jwt.sign({ sub: userId, v: version }, jwtSecret(), { expiresIn: '30d' });
}

export function toPublic(u: UserRecord): PublicUser {
  const { passwordHash: _p, reset: _r, kdf: _k, wrappedKey: _w, ...rest } = u;
  return rest;
}

// ---- Zero-knowledge key material sent by the browser ----
export const KDF_ITERATIONS = 600_000;

/** The browser sends a 256-bit auth key (hex) derived from the password, never the password itself. */
export const isAuthKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

const b64 = /^[A-Za-z0-9+/]+={0,2}$/;
export function parseKdf(v: unknown): KdfParams | null {
  const o = v as KdfParams | undefined;
  if (!o || typeof o.salt !== 'string' || !b64.test(o.salt) || o.salt.length < 20 || o.salt.length > 64) return null;
  const it = Number(o.iterations);
  if (!Number.isInteger(it) || it < 100_000 || it > 5_000_000) return null;
  return { salt: o.salt, iterations: it };
}

export function parseSealed(v: unknown, maxLen = 4_000_000): Sealed | null {
  const o = v as Sealed | undefined;
  if (!o || typeof o.iv !== 'string' || typeof o.ct !== 'string') return null;
  if (!b64.test(o.iv) || o.iv.length > 32 || !b64.test(o.ct) || o.ct.length > maxLen) return null;
  return { iv: o.iv, ct: o.ct };
}

/** Same-looking salt for emails with no account, so the login step doesn't reveal who has one. */
export function decoyKdf(email: string): KdfParams {
  const salt = crypto.createHmac('sha256', jwtSecret()).update(`kdf:${email}`).digest().subarray(0, 16).toString('base64');
  return { salt, iterations: KDF_ITERATIONS };
}

export interface AuthedRequest extends Request {
  user: UserRecord;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please sign in.' });
  try {
    const payload = jwt.verify(token, jwtSecret()) as { sub: string; v?: number };
    const user = find('users', (u) => u.id === payload.sub);
    if (!user) return res.status(401).json({ error: 'Account not found. Please sign in again.' });
    // A password change or reset signs out every other device
    if ((payload.v || 0) !== (user.sessionVersion || 0)) return res.status(401).json({ error: 'Your password was changed. Please sign in again.' });
    (req as AuthedRequest).user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}
