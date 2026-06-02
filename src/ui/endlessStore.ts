/**
 * Best endless-survival score (storms reached) per quick-play mode — a VIEW/account
 * cache, structural sibling of economyStore/beachStore. Reads are synchronous; the
 * cache hydrates from the backend blob on sign-in, persists best-effort on a new
 * record, and resets on sign-out. NEVER in src/core (this is ephemeral account
 * state). Persistence rides the SHARED progress blob (progressBlob.persistProgress).
 */

import type { ProgressData } from '../net/api';
import { persistProgress } from './progressBlob';

// mode id ('normal' | 'reef' | 'surge') -> best storms survived. Reassigned wholesale
// on hydrate/reset (avoids per-key delete); readers always see the live binding.
let best: Record<string, number> = {};

/** Best storms survived in `mode` (0 if never played). */
export function getEndlessBest(mode: string): number {
  return best[mode] ?? 0;
}

/** Record a finished endless run; keeps the MAX and persists only on a new best. */
export function recordEndlessBest(mode: string, storms: number): void {
  if (storms > (best[mode] ?? 0)) {
    best[mode] = storms;
    persistProgress();
  }
}

/** Load saved bests (from the fetched blob) — call after sign-in. */
export function hydrateEndless(data: ProgressData): void {
  const next: Record<string, number> = {};
  if (data.endlessBest) {
    for (const [k, v] of Object.entries(data.endlessBest)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        next[k] = Math.floor(v);
      }
    }
  }
  best = next;
}

/** Reset to a fresh slate — call on sign-out. */
export function resetEndless(): void {
  best = {};
}

/** This store's slice of the shared progress blob. */
export function readEndlessFields(): Pick<ProgressData, 'endlessBest'> {
  return { endlessBest: { ...best } };
}
