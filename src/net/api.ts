/**
 * Thin client for the in-repo backend (see server/index.mjs). VIEW-layer only —
 * fetch + localStorage live here, never in src/core. In dev the calls go to
 * same-origin `/api/*`, which Vite proxies to the backend (see vite.config.ts).
 *
 * The JWT-ish token + username are cached in localStorage so a returning player
 * stays signed in across reloads; progress is fetched on sign-in and saved
 * best-effort on each campaign win.
 */

const TOKEN_KEY = 'tw.token';
const NAME_KEY = 'tw.username';

/** Persisted campaign progress shape (mirrors the JSON blob the server stores). */
export interface ProgressData {
  highestCleared?: number;
  stars?: Record<string, number>;
  /** META wallet — coins earned across runs, distinct from in-level pearls/Economy. */
  coins?: number;
  /** Set of shop-purchased defender ids (augments the offerable roster). */
  owned?: readonly string[];
  /** One-use bomb consumables held (bought in the shop, deployed in-level). */
  bombs?: number;
  /** Idle "tide garden" (I6): per-plot levels, accrued-uncollected coins, and the
   *  epoch ms of the last accrual (so offline time credits on next sign-in). */
  beach?: {
    plots?: number[];
    pending?: number[];
    lastMs?: number;
  };
  /** Best endless-survival score (storms reached) per quick-play mode id. */
  endlessBest?: Record<string, number>;
}

interface AuthResponse {
  token: string;
  username: string;
}

function authHeader(): Record<string, string> {
  const t = localStorage.getItem(TOKEN_KEY);
  return t === null ? {} : { Authorization: `Bearer ${t}` };
}

/** The signed-in player's name, or null if signed out. */
export function currentUsername(): string | null {
  return localStorage.getItem(NAME_KEY);
}

export function isAuthed(): boolean {
  return localStorage.getItem(TOKEN_KEY) !== null;
}

export function logout(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(NAME_KEY);
}

/** Pull a human-readable message out of an unknown error body. */
function errorFrom(body: unknown, fallback: string): string {
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const e: unknown = body.error;
    if (typeof e === 'string') {
      return e;
    }
  }
  return fallback;
}

async function authPost(path: 'signup' | 'login', username: string, password: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error('Could not reach the server. Is it running? (npm run dev:all)');
  }
  const body: unknown = await res.json().catch((): unknown => ({}));
  if (!res.ok) {
    throw new Error(errorFrom(body, 'Something went wrong'));
  }
  const { token, username: name } = body as AuthResponse;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(NAME_KEY, name);
  return name;
}

/** Create an account and sign in. Resolves to the username, rejects with a
 *  user-facing message (taken name, weak password, server unreachable, …). */
export const signup = (username: string, password: string): Promise<string> =>
  authPost('signup', username, password);

/** Sign in to an existing account. Resolves to the username or rejects. */
export const login = (username: string, password: string): Promise<string> =>
  authPost('login', username, password);

/** Fetch the signed-in player's saved progress (empty object if none / signed
 *  out / offline). A 401 clears the stale token. */
export async function fetchProgress(): Promise<ProgressData> {
  try {
    const res = await fetch('/api/progress', { headers: authHeader() });
    if (!res.ok) {
      if (res.status === 401) {
        logout();
      }
      return {};
    }
    const body: unknown = await res.json();
    return body as ProgressData;
  } catch {
    return {};
  }
}

/** Persist the player's progress. Best-effort: failures are swallowed so a flaky
 *  network never interrupts play (progress also lives in-memory for the session). */
export async function saveProgress(data: ProgressData): Promise<void> {
  try {
    await fetch('/api/progress', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: JSON.stringify(data),
    });
  } catch {
    // best-effort; ignore network/save errors
  }
}
