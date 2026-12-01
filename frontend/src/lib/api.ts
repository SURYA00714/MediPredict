const TOKEN_KEY = 'medipredict_token';
const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const GET_CACHE = new Map<string, { ts: number; data: unknown }>();
const CACHE_TTL_MS = 60_000;
const SS_PREFIX = 'mp_cache:';

function clearCaches() {
  GET_CACHE.clear();
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(SS_PREFIX)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  clearCaches();
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;

  if (method === 'GET') {
    const cached = GET_CACHE.get(url);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return cached.data as T;
    }
    try {
      const raw = sessionStorage.getItem(`${SS_PREFIX}${url}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { ts: number; data: T };
        if (Date.now() - parsed.ts < CACHE_TTL_MS) {
          GET_CACHE.set(url, parsed);
          return parsed.data;
        }
      }
    } catch {
      // ignore parse errors
    }
  } else {
    clearCaches();
  }

  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response | null = null;
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      res = await fetch(url, { ...init, headers });
      if (res.status !== 502 && res.status !== 503 && res.status !== 504) {
        break;
      }
    } catch (err) {
      lastErr = err;
    }
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
  }

  if (!res) {
    throw new Error(
      lastErr instanceof Error && lastErr.message !== 'Failed to fetch'
        ? lastErr.message
        : 'Server is waking up or unreachable. Please try again in a few seconds.',
    );
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      }
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  const data = (await res.json()) as T;
  if (method === 'GET') {
    const entry = { ts: Date.now(), data };
    GET_CACHE.set(url, entry);
    try {
      sessionStorage.setItem(`${SS_PREFIX}${url}`, JSON.stringify(entry));
    } catch {
      // ignore quota errors
    }
  }
  return data;
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = String(r[h] ?? '');
          return val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
        })
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
