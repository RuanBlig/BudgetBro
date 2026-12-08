const TOKEN_KEY = 'budgetbro_token';

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t: string) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* ignore */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
};

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
  let res: Response;
  try {
    res = await fetch(path, { method: opts.method || (body ? 'POST' : 'GET'), headers, body });
  } catch {
    throw new ApiError('Could not reach BudgetBro. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new ApiError((data as { error?: string }).error || `Request failed (${res.status})`, res.status);
  }
  // Long AI jobs answer 202 { jobId }; wait for the result here so callers don't need to know.
  if (res.status === 202 && (data as { jobId?: string }).jobId) return waitForJob<T>((data as { jobId: string }).jobId);
  return data as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForJob<T>(jobId: string): Promise<T> {
  const started = Date.now();
  let misses = 0;
  while (Date.now() - started < 10 * 60 * 1000) {
    await sleep(2500);
    let r: { state: string; result?: T };
    try {
      r = await api<{ state: string; result?: T }>(`/api/jobs/${jobId}`);
      misses = 0;
    } catch (e) {
      // A dropped poll (bad signal, proxy hiccup) shouldn't kill the upload; give up only after several in a row.
      if (e instanceof ApiError && e.status !== 0 && e.status < 500) throw e;
      if (++misses >= 5) throw e;
      continue;
    }
    if (r.state === 'done') return r.result as T;
  }
  throw new ApiError('This is taking much longer than usual. Please try again.', 504);
}
