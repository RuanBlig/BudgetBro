/**
 * Zero-knowledge encryption, all in the browser (Web Crypto API).
 *
 *   password + salt --PBKDF2-SHA256 (600k rounds)--> master secret
 *   master --HKDF "auth"--> auth key   (sent to the server, which hashes it again; it can't decrypt anything)
 *   master --HKDF "kek"--->  key-encryption key (never leaves the browser)
 *   random data key (AES-256-GCM) encrypts budgets and goals; it is stored on the server
 *   only in "wrapped" form, encrypted with the key-encryption key.
 *
 * Changing the password re-wraps the same data key, so nothing is lost. Forgetting it means
 * the data key can't be unwrapped, and the old data is gone for good. That's the point.
 */

export interface Sealed { iv: string; ct: string }
export interface KdfParams { salt: string; iterations: number }

export const KDF_ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromB64 = (b64: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function newKdf(): KdfParams {
  return { salt: toB64(crypto.getRandomValues(new Uint8Array(16))), iterations: KDF_ITERATIONS };
}

/** Derives the auth key (for the server) and the key-encryption key (stays here) from the password. */
export async function deriveKeys(password: string, kdf: KdfParams): Promise<{ authKey: string; kek: CryptoKey }> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const master = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(kdf.salt), iterations: kdf.iterations }, base, 256);
  const hk = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const salt = new Uint8Array(0);
  const authBits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('budgetbro-auth-v1') }, hk, 256);
  const kek = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('budgetbro-kek-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { authKey: toHex(authBits), kek };
}

export async function newDataKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function seal(key: CryptoKey, data: BufferSource): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return { iv: toB64(iv), ct: toB64(ct) };
}
async function open(key: CryptoKey, s: Sealed): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(s.iv) }, key, fromB64(s.ct)));
}

export async function wrapDataKey(dataKey: CryptoKey, kek: CryptoKey): Promise<Sealed> {
  return seal(kek, new Uint8Array(await crypto.subtle.exportKey('raw', dataKey)));
}

/** Throws if the password (and so the kek) is wrong. */
export async function unwrapDataKey(wrapped: Sealed, kek: CryptoKey): Promise<CryptoKey> {
  const raw = await open(kek, wrapped);
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<Sealed> {
  return seal(key, enc.encode(JSON.stringify(value)));
}
export async function decryptJson<T>(key: CryptoKey, s: Sealed): Promise<T> {
  return JSON.parse(dec.decode(await open(key, s))) as T;
}

// ---- Keep the data key on this device between page loads (cleared on sign-out) ----
const KEY_STORE = 'budgetbro_key';
let current: CryptoKey | null = null;

export async function rememberDataKey(key: CryptoKey) {
  current = key;
  try { localStorage.setItem(KEY_STORE, toB64(await crypto.subtle.exportKey('raw', key))); } catch { /* storage unavailable: key stays in memory */ }
}
export async function loadDataKey(): Promise<CryptoKey | null> {
  if (current) return current;
  try {
    const raw = localStorage.getItem(KEY_STORE);
    if (!raw) return null;
    current = await crypto.subtle.importKey('raw', fromB64(raw), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
    return current;
  } catch { return null; }
}
export function forgetDataKey() {
  current = null;
  try { localStorage.removeItem(KEY_STORE); } catch { /* ignore */ }
}
export function dataKey(): CryptoKey {
  if (!current) throw new Error('Your session is locked. Please sign in again.');
  return current;
}
