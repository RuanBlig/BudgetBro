import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { initDb, storageInfo, find, filter, upsert, remove, removeWhere, newId, now, type UserRecord, type VaultRecord } from './src/server/db';
import { hashPassword, verifyPassword, signToken, toPublic, requireAuth, sha256, safeEqualHex, isAuthKey, parseKdf, parseSealed, decoyKdf, type AuthedRequest } from './src/server/auth';
import { sendMail, resetEmail } from './src/server/email';
import { AiError, AiUnavailableError, aiConfigured, aiModel, categoriseTransactions, extractTransactions, parseOldBudget } from './src/server/gemini';
import type { BudgetType, Transaction } from './src/lib/types';

const PORT = Number(process.env.PORT || 3000);
/** Parsing is free, but every parse costs us a Google AI call, so cap it per user per day. */
const PARSES_PER_DAY = 5;
const DAY = 24 * 60 * 60_000;
const MAX_BUDGETS = 500;
const MAX_GOALS = 200;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 2 } });

// ---------- helpers ----------
type Handler = (req: AuthedRequest, res: Response) => unknown | Promise<unknown>;
const authed = (h: Handler) => [requireAuth, (req: Request, res: Response, next: NextFunction) => Promise.resolve(h(req as AuthedRequest, res)).catch(next)];
const open = (h: (req: Request, res: Response) => unknown) => (req: Request, res: Response, next: NextFunction) => Promise.resolve(h(req, res)).catch(next);

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};
const isType = (t: unknown): t is BudgetType => t === 'personal' || t === 'business' || t === 'combined';
const normEmail = (e: unknown) => str(e, 254).toLowerCase();
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

/** Simple in-memory rate limit: at most `max` hits per `windowMs` for a key. */
const hits = new Map<string, number[]>();
function limited(key: string, max: number, windowMs: number): boolean {
  const t = Date.now();
  const recent = (hits.get(key) || []).filter((x) => t - x < windowMs);
  recent.push(t);
  hits.set(key, recent);
  if (hits.size > 50_000) hits.clear();
  return recent.length > max;
}

/** Uploaded statements live only in memory: overwrite the bytes as soon as the request ends. */
function wipeUploads(req: Request, res: Response, next: NextFunction) {
  res.on('close', () => {
    const all = [req.file, ...Object.values((req.files as Record<string, Express.Multer.File[]>) || {}).flat()];
    for (const f of all) f?.buffer?.fill(0);
  });
  next();
}

function session(user: UserRecord) {
  return { token: signToken(user.id, user.sessionVersion || 0), user: toPublic(user), wrappedKey: user.wrappedKey, kdf: user.kdf };
}

// ---------- health ----------
app.get('/api/health', (_req, res) => res.json({ ok: true, ai: aiConfigured(), aiModel: aiConfigured() ? aiModel() : null, storage: storageInfo(), encryption: 'zero-knowledge' }));

// ---------- auth (zero-knowledge) ----------
// The browser turns the password into (a) an auth key, sent here and hashed again with scrypt, and
// (b) an encryption key that never leaves the browser. So the server can check logins but can't read budgets.

/** Step 1 of sign-in: the salt the browser needs to derive its keys. Unknown emails get a decoy. */
app.post('/api/auth/prelogin', open((req, res) => {
  const email = normEmail(req.body.email);
  if (limited(`pre:${req.ip}`, 60, 15 * 60_000)) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
  const user = find('users', (u) => u.email === email);
  res.json({ kdf: user?.kdf || decoyKdf(email) });
}));

app.post('/api/auth/register', open((req, res) => {
  const email = normEmail(req.body.email);
  const firstName = str(req.body.firstName, 60);
  if (limited(`reg:${req.ip}`, 10, 60 * 60_000)) return res.status(429).json({ error: 'Too many sign-ups from this connection. Please try again later.' });
  if (!firstName) return res.status(400).json({ error: 'Please tell us your first name.' });
  if (!validEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const kdf = parseKdf(req.body.kdf);
  const wrappedKey = parseSealed(req.body.wrappedKey, 200);
  if (!isAuthKey(req.body.authKey) || !kdf || !wrappedKey) return res.status(400).json({ error: 'Sign-up data was incomplete. Please refresh and try again.' });
  if (find('users', (u) => u.email === email)) return res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
  const user: UserRecord = {
    id: newId(), email, passwordHash: hashPassword(req.body.authKey), kdf, wrappedKey, sessionVersion: 0,
    firstName, lastName: str(req.body.lastName, 60), displayName: firstName, city: '', mobile: '',
    isBusinessOwner: false, envestproOptIn: false, onboarded: false, createdAt: now(), reset: null,
  };
  upsert('users', user);
  res.status(201).json(session(user));
}));

app.post('/api/auth/login', open((req, res) => {
  const email = normEmail(req.body.email);
  if (limited(`login:${req.ip}:${email}`, 10, 15 * 60_000) || limited(`login-ip:${req.ip}`, 50, 15 * 60_000)) {
    return res.status(429).json({ error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });
  }
  const user = find('users', (u) => u.email === email);
  if (!user || !isAuthKey(req.body.authKey) || !verifyPassword(req.body.authKey, user.passwordHash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  res.json(session(user));
}));

app.get('/api/auth/me', ...authed((req, res) => res.json({ user: toPublic(req.user), kdf: req.user.kdf, wrappedKey: req.user.wrappedKey })));

app.put('/api/auth/profile', ...authed((req, res) => {
  const u = { ...req.user };
  if (req.body.firstName !== undefined) u.firstName = str(req.body.firstName, 60) || u.firstName;
  if (req.body.lastName !== undefined) u.lastName = str(req.body.lastName, 60);
  if (req.body.displayName !== undefined) u.displayName = str(req.body.displayName, 60) || u.firstName;
  if (req.body.city !== undefined) u.city = str(req.body.city, 80);
  if (req.body.isBusinessOwner !== undefined) u.isBusinessOwner = Boolean(req.body.isBusinessOwner);
  let newToken: string | undefined;
  if (req.body.newAuthKey) {
    // Password change: the browser re-encrypts the same data key under the new password, so nothing is lost.
    if (!isAuthKey(req.body.currentAuthKey) || !verifyPassword(req.body.currentAuthKey, u.passwordHash)) return res.status(400).json({ error: 'Your current password is incorrect.' });
    const kdf = parseKdf(req.body.kdf);
    const wrappedKey = parseSealed(req.body.wrappedKey, 200);
    if (!isAuthKey(req.body.newAuthKey) || !kdf || !wrappedKey) return res.status(400).json({ error: 'Password change data was incomplete. Please try again.' });
    Object.assign(u, { passwordHash: hashPassword(req.body.newAuthKey), kdf, wrappedKey, sessionVersion: (u.sessionVersion || 0) + 1 });
    newToken = signToken(u.id, u.sessionVersion!);
  }
  upsert('users', u);
  res.json({ user: toPublic(u), token: newToken });
}));

app.delete('/api/auth/account', ...authed((req, res) => {
  if (!isAuthKey(req.body.authKey) || !verifyPassword(req.body.authKey, req.user.passwordHash)) return res.status(400).json({ error: 'Your password is incorrect.' });
  const id = req.user.id;
  removeWhere('budgets', (b) => b.userId === id);
  removeWhere('goals', (g) => g.userId === id);
  removeWhere('payments', (p) => p.userId === id);
  remove('users', id);
  res.json({ ok: true });
}));

app.post('/api/auth/onboarding', ...authed((req, res) => {
  const mobile = str(req.body.mobile, 20).replace(/\s/g, '');
  if (!/^(\+27|0)[6-8]\d{8}$/.test(mobile)) return res.status(400).json({ error: 'Please enter a valid South African mobile number, e.g. 082 123 4567.' });
  const u: UserRecord = { ...req.user, mobile, isBusinessOwner: Boolean(req.body.isBusinessOwner), envestproOptIn: false, onboarded: true };
  upsert('users', u);
  res.json({ user: toPublic(u) });
}));

// Password reset. Responds the same way whether or not the email exists.
const resetRequests = new Map<string, number[]>();
app.post('/api/auth/forgot-password', open(async (req, res) => {
  const email = normEmail(req.body.email);
  const generic = { ok: true, message: 'If an account exists for that email, we have sent a reset link and code.' };
  if (!validEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const key = `${email}|${req.ip}`;
  const recent = (resetRequests.get(key) || []).filter((t) => Date.now() - t < 15 * 60_000);
  if (recent.length >= 3) return res.status(429).json({ error: 'Too many reset requests. Please wait 15 minutes and try again.' });
  resetRequests.set(key, [...recent, Date.now()]);

  const user = find('users', (u) => u.email === email);
  if (!user) return res.json(generic);
  const token = crypto.randomBytes(32).toString('hex');
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  upsert('users', { ...user, reset: { tokenHash: sha256(token), codeHash: sha256(`${user.id}:${code}`), expires: Date.now() + 30 * 60_000, attempts: 0 } });
  const base = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
  const link = `${base}/?resetToken=${token}&email=${encodeURIComponent(email)}`;
  try {
    await sendMail({ to: email, ...resetEmail({ name: user.firstName, link, code }) });
  } catch (err) {
    console.error('[email] reset email failed:', (err as Error).message);
    return res.status(502).json({ error: 'We could not send the email right now. Please try again in a few minutes.' });
  }
  res.json(generic);
}));

app.post('/api/auth/reset-password', open((req, res) => {
  const email = normEmail(req.body.email);
  const token = str(req.body.token, 200);
  const code = str(req.body.code, 10);
  const user = find('users', (u) => u.email === email);
  const fail = (msg = 'That reset link or code is invalid or has expired. Please request a new one.') => res.status(400).json({ error: msg });
  if (!user || !user.reset) return fail();
  const r = user.reset;
  if (Date.now() > r.expires) {
    upsert('users', { ...user, reset: null });
    return fail();
  }
  if (r.attempts >= 5) return fail('Too many incorrect attempts. Please request a new reset email.');
  const ok = token ? safeEqualHex(sha256(token), r.tokenHash) : /^\d{6}$/.test(code) && safeEqualHex(sha256(`${user.id}:${code}`), r.codeHash);
  if (!ok) {
    upsert('users', { ...user, reset: { ...r, attempts: r.attempts + 1 } });
    return fail(r.attempts + 1 >= 5 ? 'Too many incorrect attempts. Please request a new reset email.' : 'That code is incorrect. Please check your email and try again.');
  }
  const kdf = parseKdf(req.body.kdf);
  const wrappedKey = parseSealed(req.body.wrappedKey, 200);
  if (!isAuthKey(req.body.authKey) || !kdf || !wrappedKey) return res.status(400).json({ error: 'Reset data was incomplete. Please try again.' });
  // Zero-knowledge: old budgets were locked with the old password and can never be opened again, so they're removed.
  removeWhere('budgets', (b) => b.userId === user.id);
  removeWhere('goals', (g) => g.userId === user.id);
  const updated: UserRecord = { ...user, passwordHash: hashPassword(req.body.authKey), kdf, wrappedKey, sessionVersion: (user.sessionVersion || 0) + 1, reset: null };
  upsert('users', updated);
  res.json(session(updated));
}));

// ---------- encrypted budgets & goals ----------
// The server stores sealed blobs and can't read them. The browser encrypts before saving and decrypts after loading.
function vaultRoutes(collection: 'budgets' | 'goals', max: number) {
  const list = (userId: string) => filter(collection, (r) => r.userId === userId);
  app.get(`/api/${collection}`, ...authed((req, res) => {
    res.json({ records: list(req.user.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
  }));
  app.get(`/api/${collection}/:id`, ...authed((req, res) => {
    const r = find(collection, (x) => x.id === req.params.id && x.userId === req.user.id);
    if (!r) return res.status(404).json({ error: 'Not found.' });
    res.json({ record: r });
  }));
  /** Create or replace (the id is chosen by the browser). */
  app.put(`/api/${collection}/:id`, ...authed((req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ error: 'Invalid id.' });
    const sealed = parseSealed(req.body);
    if (!sealed) return res.status(400).json({ error: 'Encrypted data was missing or too large.' });
    const existing = find(collection, (x) => x.id === req.params.id);
    if (existing && existing.userId !== req.user.id) return res.status(404).json({ error: 'Not found.' });
    if (!existing && list(req.user.id).length >= max) return res.status(400).json({ error: `You've reached the limit of ${max}. Delete some old ones first.` });
    const ts = now();
    const record: VaultRecord = { id: req.params.id, userId: req.user.id, ...sealed, createdAt: existing?.createdAt || ts, updatedAt: ts };
    upsert(collection, record);
    res.json({ ok: true, updatedAt: ts });
  }));
  app.delete(`/api/${collection}/:id`, ...authed((req, res) => {
    const r = find(collection, (x) => x.id === req.params.id && x.userId === req.user.id);
    if (!r) return res.status(404).json({ error: 'Not found.' });
    remove(collection, r.id);
    res.json({ ok: true });
  }));
}
vaultRoutes('budgets', MAX_BUDGETS);
vaultRoutes('goals', MAX_GOALS);

// ---------- document parsing (free) ----------
/**
 * AI reads can take longer than the hosting proxy allows for one request (it returns 504 after ~60s).
 * So parse endpoints start the work in the background and answer 202 { jobId } straight away;
 * the browser then polls GET /api/jobs/:id until it is done.
 */
type Job = { userId: string; state: 'pending' | 'done' | 'error'; result?: unknown; error?: string; status?: number; at: number };
const jobs = new Map<string, Job>();
const JOB_TTL = 30 * 60 * 1000;
function background(res: Response, userId: string, work: () => Promise<unknown>) {
  for (const [k, j] of jobs) if (Date.now() - j.at > JOB_TTL) jobs.delete(k);
  const id = crypto.randomUUID();
  const job: Job = { userId, state: 'pending', at: Date.now() };
  jobs.set(id, job);
  work().then(
    (result) => { job.state = 'done'; job.result = result; },
    (err: Error) => {
      job.state = 'error';
      if (err instanceof AiError) { job.error = err.message; job.status = err.status; }
      else if (err instanceof AiUnavailableError) { job.error = err.message; job.status = 503; }
      else { console.error('[job]', err); job.error = 'Eish, something went wrong on our side. Please try again.'; job.status = 500; }
    },
  );
  res.status(202).json({ jobId: id });
}

app.get('/api/jobs/:id', ...authed((req, res) => {
  const job = jobs.get(String(req.params.id));
  if (!job || job.userId !== req.user.id) return res.status(404).json({ error: 'That upload has expired. Please try again.' });
  if (job.state === 'pending') return res.json({ state: 'pending' });
  if (job.state === 'error') return res.status(job.status || 500).json({ error: job.error });
  res.json({ state: 'done', result: job.result });
}));

function parseLimitHit(req: AuthedRequest, res: Response): boolean {
  if (!limited(`parse:${req.user.id}`, PARSES_PER_DAY, DAY)) return false;
  res.status(429).json({ error: `You've used your ${PARSES_PER_DAY} free document parses for today. Please try again tomorrow.` });
  return true;
}

app.post('/api/upload/extract', requireAuth, wipeUploads, upload.fields([{ name: 'personal', maxCount: 1 }, { name: 'business', maxCount: 1 }]), open(async (req, res) => {
  const r = req as AuthedRequest;
  if (!aiConfigured()) return res.status(503).json({ error: 'Document parsing is not available yet. Please try again later.' });
  if (parseLimitHit(r, res)) return;
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const personal = files?.personal?.[0];
  const business = files?.business?.[0];
  if (!personal && !business) return res.status(400).json({ error: 'Please upload at least one bank statement PDF.' });
  for (const f of [personal, business]) if (f && f.mimetype !== 'application/pdf') return res.status(400).json({ error: 'Bank statements must be PDF files.' });
  // wipeUploads zeroes the request's buffers when the response closes, so the job works on its own copies.
  const pBuf = personal && Buffer.from(personal.buffer);
  const bBuf = business && Buffer.from(business.buffer);
  background(res, r.user.id, async () => {
    try {
      // Read both statements at the same time rather than one after the other.
      const [p, b] = await Promise.all([
        pBuf ? extractTransactions(pBuf, 'personal') : [],
        bBuf ? extractTransactions(bBuf, 'business') : [],
      ]);
      return { transactions: [...p, ...b] as Transaction[] };
    } finally { pBuf?.fill(0); bBuf?.fill(0); }
  });
}));

app.post('/api/upload/categorise', ...authed(async (req, res) => {
  // Re-running with new dates is common, so this gets its own, more generous limit.
  if (limited(`categorise:${req.user.id}`, PARSES_PER_DAY * 3, DAY)) return res.status(429).json({ error: "You've sorted a lot of statements today. Please try again tomorrow." });
  if (!isType(req.body.type)) return res.status(400).json({ error: 'Please choose a budget type.' });
  const txs = (Array.isArray(req.body.transactions) ? req.body.transactions : []).slice(0, 2000) as Transaction[];
  if (!txs.length) return res.status(400).json({ error: 'No transactions in the selected date range.' });
  const type = req.body.type;
  const only = req.body.only === 'personal' || req.body.only === 'business' ? req.body.only : undefined;
  background(res, req.user.id, async () => ({ preview: await categoriseTransactions(txs.map((t) => ({ ...t, amount: Math.abs(money(t.amount)), description: str(t.description, 200) })), type, only) }));
}));

app.post('/api/upload/parse-old-budget', requireAuth, wipeUploads, upload.single('file'), open(async (req, res) => {
  const r = req as AuthedRequest;
  if (!aiConfigured()) return res.status(503).json({ error: 'Document parsing is not available yet. Please try again later.' });
  if (parseLimitHit(r, res)) return;
  const f = req.file;
  if (!f) return res.status(400).json({ error: 'Please choose a file.' });
  const ext = path.extname(f.originalname).toLowerCase();
  if (!['.pdf', '.csv', '.txt'].includes(ext)) return res.status(400).json({ error: 'Please upload a PDF, CSV or TXT file.' });
  const buf = Buffer.from(f.buffer);
  const { mimetype, originalname } = f;
  background(res, r.user.id, async () => {
    try { return { preview: await parseOldBudget(buf, mimetype, originalname) }; } finally { buf.fill(0); }
  });
}));

// ---------- partner leads ----------
function leadRoute(kind: 'finfix-debt') {
  return authed((req, res) => {
    const name = str(req.body.name, 100);
    const phone = str(req.body.phone, 20);
    const email = normEmail(req.body.email) || req.user.email;
    if (!name || !phone) return res.status(400).json({ error: 'Please add your name and phone number.' });
    if (req.body.consent !== true) return res.status(400).json({ error: 'Please tick the box to agree to be contacted.' });
    upsert('leads', { id: newId(), userId: req.user.id, kind, name, email, phone, message: str(req.body.message, 1000), budgetId: str(req.body.budgetId, 64) || undefined, createdAt: now() });
    res.status(201).json({ ok: true });
  });
}
app.post('/api/debt-consolidation-lead', ...leadRoute('finfix-debt'));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

// ---------- errors ----------
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AiUnavailableError) return res.status(503).json({ error: err.message });
  if (err instanceof AiError) return res.status(err.status).json({ error: err.message });
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That file is too big (max 15 MB).' : err.message });
  console.error('[server]', err);
  res.status(500).json({ error: 'Eish, something went wrong on our side. Please try again.' });
});

// ---------- front end ----------
async function start() {
  if (!process.env.JWT_SECRET && process.env.NODE_ENV !== 'development') {
    console.error('[config] JWT_SECRET is not set. Sign-in will fail until you add it to your environment variables.');
  }
  await initDb();
  // Built app: dist/server.js serves the React build in dist/client (next to it).
  // Dev (npm run dev): no client folder next to server.ts, so Vite serves the front end.
  const clientDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'client');
  if (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir, { index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(clientDir, 'index.html')));
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true, hmr: false }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  app.listen(PORT, '0.0.0.0', () => console.log(`BudgetBro running on http://localhost:${PORT}`));
}
start();

