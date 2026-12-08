/**
 * Data layer (zero-knowledge): budgets and goals are stored as encrypted blobs that only the
 * user's browser can decrypt. The server never sees budget contents or the user's password.
 *
 * An in-memory store that is always written to data/db.json (local cache)
 * and, when FIREBASE_SERVICE_ACCOUNT is set, mirrored to Cloud Firestore.
 *
 * On startup: if Firestore is configured and holds data, Firestore wins and refreshes
 * the local cache. If Firestore is empty, the local cache is pushed up to it.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

/** AES-GCM ciphertext produced in the browser. */
export interface Sealed { iv: string; ct: string }

/** Settings the browser needs to re-derive the user's keys from their password. */
export interface KdfParams { salt: string; iterations: number }

export interface UserRecord {
  id: string;
  email: string;
  /** salted scrypt of the auth key the browser derives from the password (never the password itself) */
  passwordHash: string;
  kdf: KdfParams;
  /** the user's data key, encrypted with a key only their password can produce */
  wrappedKey: Sealed;
  /** bumped on password change/reset so older logins stop working */
  sessionVersion?: number;
  firstName: string;
  lastName: string;
  displayName: string;
  city: string;
  mobile: string;
  isBusinessOwner: boolean;
  envestproOptIn: boolean;
  onboarded: boolean;
  createdAt: string;
  reset?: { tokenHash: string; codeHash: string; expires: number; attempts: number } | null;
}

export interface Lead {
  id: string;
  userId: string;
  kind: 'finfix-debt' | 'envestpro' | 'envestpro-onboarding';
  name: string;
  email: string;
  phone: string;
  message: string;
  budgetId?: string;
  createdAt: string;
}

export interface ParseCredit {
  id: string;
  userId: string;
  amount: number;
  method: string;
  purpose: 'bank-statement' | 'old-budget';
  status: 'paid' | 'consumed';
  provider: string;
  createdAt: string;
  consumedAt?: string;
}

/** A budget or goal: the server only knows who owns it and when it changed. */
export interface VaultRecord extends Sealed {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface DB {
  users: UserRecord[];
  budgets: VaultRecord[];
  goals: VaultRecord[];
  leads: Lead[];
  payments: ParseCredit[];
}

export type CollectionName = keyof DB;
const COLLECTIONS: CollectionName[] = ['users', 'budgets', 'goals', 'leads', 'payments'];

/**
 * Where the local data file lives. It must be OUTSIDE the app folder: hosts like Hostinger
 * replace the app folder on every deploy, which would wipe all accounts and budgets.
 * Order: DATA_DIR env var, then ~/budgetbro-data, then ./data as a last resort.
 */
const LEGACY_FILE = path.resolve(process.cwd(), 'data', 'db.json');
function pickDataFile(): string {
  const candidates = [process.env.DATA_DIR, path.join(os.homedir(), 'budgetbro-data'), path.resolve(process.cwd(), 'data')].filter(Boolean) as string[];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return path.join(dir, 'db.json');
    } catch { /* try next */ }
  }
  return LEGACY_FILE;
}
const DATA_FILE = pickDataFile();
let lastSaveError = '';
let db: DB = { users: [], budgets: [], goals: [], leads: [], payments: [] };

// ---------- Firestore (optional) ----------
type Firestore = import('firebase-admin/firestore').Firestore;
let firestore: Firestore | null = null;

async function initFirestore() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return;
  try {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    const creds = JSON.parse(raw);
    initializeApp({ credential: cert(creds) });
    firestore = getFirestore();
    console.log('[db] Cloud Firestore connected');
  } catch (err) {
    console.error('[db] Firestore init failed, using local JSON only:', (err as Error).message);
    firestore = null;
  }
}

async function pullFromFirestore(): Promise<boolean> {
  if (!firestore) return false;
  const next: DB = { users: [], budgets: [], goals: [], leads: [], payments: [] };
  let total = 0;
  for (const c of COLLECTIONS) {
    const snap = await firestore.collection(c).get();
    (next[c] as unknown[]) = snap.docs.map((d) => d.data());
    total += snap.size;
  }
  if (total === 0) return false;
  db = next;
  return true;
}

async function pushAllToFirestore() {
  if (!firestore) return;
  for (const c of COLLECTIONS) {
    const rows = db[c] as { id: string }[];
    for (let i = 0; i < rows.length; i += 400) {
      const batch = firestore.batch();
      for (const r of rows.slice(i, i + 400)) batch.set(firestore.collection(c).doc(r.id), r);
      await batch.commit();
    }
  }
}

function mirrorSet(c: CollectionName, doc: { id: string }) {
  if (!firestore) return;
  firestore.collection(c).doc(doc.id).set(JSON.parse(JSON.stringify(doc))).catch((e) => console.error('[db] Firestore write failed', c, e.message));
}
function mirrorDelete(c: CollectionName, id: string) {
  if (!firestore) return;
  firestore.collection(c).doc(id).delete().catch((e) => console.error('[db] Firestore delete failed', c, e.message));
}

// ---------- Local JSON cache ----------
let saveTimer: NodeJS.Timeout | null = null;
function saveNow() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DATA_FILE);
    lastSaveError = '';
  } catch (err) {
    // Never crash the server over a failed save: that would lose everything in memory.
    lastSaveError = (err as Error).message;
    console.error('[db] could not write', DATA_FILE, '-', lastSaveError);
  }
}

/** Write any pending changes before the process stops (e.g. during a redeploy). */
function flushOnExit() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; saveNow(); }
}
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => { flushOnExit(); process.exit(0); });
process.once('beforeExit', flushOnExit);

export function storageInfo() {
  return { mode: firestore ? 'firestore' : 'file', saving: !lastSaveError };
}
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow();
  }, 150);
}

export async function initDb() {
  // One-time move from the old location inside the app folder
  if (!fs.existsSync(DATA_FILE) && DATA_FILE !== LEGACY_FILE && fs.existsSync(LEGACY_FILE)) {
    try { fs.copyFileSync(LEGACY_FILE, DATA_FILE); console.log('[db] moved data file to', DATA_FILE); } catch { /* ignore */ }
  }
  if (fs.existsSync(DATA_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      for (const c of COLLECTIONS) (db[c] as unknown[]) = Array.isArray(parsed[c]) ? parsed[c] : [];
    } catch {
      console.error('[db] data/db.json unreadable, starting fresh');
    }
  }
  removeLegacyPlaintext();
  await initFirestore();
  if (firestore) {
    const pulled = await pullFromFirestore().catch((e) => {
      console.error('[db] Firestore read failed, using local cache:', e.message);
      return false;
    });
    if (pulled) removeLegacyPlaintext();
    else await pushAllToFirestore().catch((e) => console.error('[db] Firestore seed failed:', e.message));
  }
  scheduleSave(); // rewrite the file so old unencrypted collections are dropped from disk
  console.log(`[db] ready (${firestore ? 'Firestore + local cache' : 'local file'} at ${DATA_FILE}): ${db.users.length} users, ${db.budgets.length} budgets`);
  if (!firestore) console.warn('[db] FIREBASE_SERVICE_ACCOUNT not set: data is only in the local file. Set it so data is backed up in Firestore.');
}

/**
 * Before zero-knowledge, budgets were stored readable on the server. Those accounts can't be
 * converted without the user's password, so they're removed along with all unencrypted data.
 */
function removeLegacyPlaintext() {
  const legacy = new Set(db.users.filter((u) => !u.kdf || !u.wrappedKey).map((u) => u.id));
  const before = db.users.length;
  db.users = db.users.filter((u) => !legacy.has(u.id));
  db.budgets = db.budgets.filter((b) => typeof (b as Partial<VaultRecord>).ct === 'string' && !legacy.has(b.userId));
  db.goals = db.goals.filter((g) => typeof (g as Partial<VaultRecord>).ct === 'string' && !legacy.has(g.userId));
  if (legacy.size || before !== db.users.length) {
    console.warn(`[db] removed ${legacy.size} account(s) and their unencrypted data (pre zero-knowledge)`);
    scheduleSave();
  }
}

// ---------- Generic helpers ----------
export const newId = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export function all<C extends CollectionName>(c: C): DB[C] {
  return db[c];
}

export function find<C extends CollectionName>(c: C, pred: (row: DB[C][number]) => boolean): DB[C][number] | undefined {
  return (db[c] as DB[C][number][]).find(pred);
}

export function filter<C extends CollectionName>(c: C, pred: (row: DB[C][number]) => boolean): DB[C][number][] {
  return (db[c] as DB[C][number][]).filter(pred);
}

export function upsert<C extends CollectionName>(c: C, doc: DB[C][number]): DB[C][number] {
  const rows = db[c] as { id: string }[];
  const i = rows.findIndex((r) => r.id === (doc as { id: string }).id);
  if (i >= 0) rows[i] = doc as { id: string };
  else rows.push(doc as { id: string });
  scheduleSave();
  mirrorSet(c, doc as { id: string });
  return doc;
}

export function remove(c: CollectionName, id: string) {
  const rows = db[c] as { id: string }[];
  const i = rows.findIndex((r) => r.id === id);
  if (i >= 0) {
    rows.splice(i, 1);
    scheduleSave();
    mirrorDelete(c, id);
  }
}

export function removeWhere<C extends CollectionName>(c: C, pred: (row: DB[C][number]) => boolean) {
  for (const r of filter(c, pred)) remove(c, (r as { id: string }).id);
}
