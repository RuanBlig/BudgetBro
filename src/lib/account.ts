/**
 * Sign-up, sign-in, password change and reset with zero-knowledge keys.
 * The password never leaves the browser; only a derived auth key does.
 */
import { api } from './api';
import { deriveKeys, newDataKey, newKdf, rememberDataKey, unwrapDataKey, wrapDataKey, type KdfParams, type Sealed } from './crypto';
import type { PublicUser } from './types';

interface Session { token: string; user: PublicUser; wrappedKey: Sealed; kdf: KdfParams }

/** Fresh keys for a new account or a reset (a reset starts with an empty vault). */
async function freshKeys(password: string) {
  const kdf = newKdf();
  const { authKey, kek } = await deriveKeys(password, kdf);
  const dataKey = await newDataKey();
  return { kdf, authKey, dataKey, wrappedKey: await wrapDataKey(dataKey, kek) };
}

export async function register(input: { firstName: string; lastName: string; email: string; password: string }) {
  const k = await freshKeys(input.password);
  const s = await api<Session>('/api/auth/register', { body: { firstName: input.firstName, lastName: input.lastName, email: input.email, authKey: k.authKey, kdf: k.kdf, wrappedKey: k.wrappedKey } });
  await rememberDataKey(k.dataKey);
  return s;
}

export async function login(email: string, password: string) {
  const { kdf } = await api<{ kdf: KdfParams }>('/api/auth/prelogin', { body: { email } });
  const { authKey, kek } = await deriveKeys(password, kdf);
  const s = await api<Session>('/api/auth/login', { body: { email, authKey } });
  let key: CryptoKey;
  try { key = await unwrapDataKey(s.wrappedKey, kek); } catch { throw new Error('Could not unlock your data. Please try signing in again.'); }
  await rememberDataKey(key);
  return s;
}

export async function resetPassword(input: { email: string; token?: string; code?: string; password: string }) {
  const k = await freshKeys(input.password);
  const s = await api<Session>('/api/auth/reset-password', { body: { email: input.email, token: input.token, code: input.code, authKey: k.authKey, kdf: k.kdf, wrappedKey: k.wrappedKey } });
  await rememberDataKey(k.dataKey);
  return s;
}

/** Re-encrypts the same data key under the new password: budgets are kept. Returns a new token. */
export async function changePassword(currentPassword: string, newPassword: string, profile: Record<string, unknown>) {
  const me = await api<{ kdf: KdfParams; wrappedKey: Sealed }>('/api/auth/me');
  const current = await deriveKeys(currentPassword, me.kdf);
  let key: CryptoKey;
  try { key = await unwrapDataKey(me.wrappedKey, current.kek); } catch { throw new Error('Your current password is incorrect.'); }
  const kdf = newKdf();
  const next = await deriveKeys(newPassword, kdf);
  const wrappedKey = await wrapDataKey(key, next.kek);
  return api<{ user: PublicUser; token?: string }>('/api/auth/profile', { method: 'PUT', body: { ...profile, currentAuthKey: current.authKey, newAuthKey: next.authKey, kdf, wrappedKey } });
}

export async function deleteAccount(password: string) {
  const me = await api<{ kdf: KdfParams }>('/api/auth/me');
  const { authKey } = await deriveKeys(password, me.kdf);
  await api('/api/auth/account', { method: 'DELETE', body: { authKey } });
}
