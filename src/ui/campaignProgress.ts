/**
 * Campaign progression — a VIEW-layer module-level cache backed by the player's
 * account on the server (see src/net/api.ts). It tracks the highest cleared
 * campaign level (gating the level-select grid) and per-level star ratings.
 *
 * Reads are synchronous (the UI hits the in-memory cache); on sign-in the cache
 * is hydrated from the backend, and each win is written back best-effort. This is
 * ephemeral VIEW/account state, NEVER in src/core (core stays pure: no DOM, no
 * wall clock, no nondeterminism).
 */

import type { ProgressData } from '../net/api';
import { persistProgress } from './progressBlob';

// Highest campaign level cleared. Level 1 is always playable (see isUnlocked).
let highestCleared = 1;
// level -> best star count (0..3) earned on it.
const stars = new Map<number, number>();

/** The highest campaign level cleared so far. */
export function getHighestCleared(): number {
  return highestCleared;
}

/** Best stars earned on a level (0 if never cleared). */
export function getStars(level: number): number {
  return stars.get(level) ?? 0;
}

/**
 * Whether a numeric campaign `level` is unlocked: level 1 is always open, and any
 * later level unlocks once the immediately-preceding level has been cleared.
 */
export function isUnlocked(level: number): boolean {
  return level === 1 || highestCleared >= level - 1;
}

/** Load progress (fetched from the backend) into the cache — call after sign-in. */
export function hydrateProgress(data: ProgressData): void {
  highestCleared = typeof data.highestCleared === 'number' && data.highestCleared >= 1 ? data.highestCleared : 1;
  stars.clear();
  if (data.stars) {
    for (const [key, value] of Object.entries(data.stars)) {
      const level = Number(key);
      if (Number.isFinite(level) && typeof value === 'number') {
        stars.set(level, value);
      }
    }
  }
}

/** Reset to a fresh slate — call on sign-out so the next account starts clean. */
export function resetProgress(): void {
  highestCleared = 1;
  stars.clear();
}

/**
 * Record a campaign win: advance the monotonic high-water mark and keep the BEST
 * star count for the level, then persist to the backend (best-effort, fire-and-
 * forget — the cache is already updated for this session). Persistence goes
 * through the SHARED blob writer so the player's coins/owned defenders (owned by
 * economyStore) are NOT clobbered by this campaign save.
 */
export function markCleared(level: number, starCount = 0): void {
  if (level > highestCleared) {
    highestCleared = level;
  }
  if (starCount > (stars.get(level) ?? 0)) {
    stars.set(level, starCount);
  }
  persistProgress();
}

/**
 * This store's slice of the shared progress blob. The SHARED writer
 * (progressBlob.persistProgress) spreads this together with economyStore's slice
 * so neither group clobbers the other on a PUT.
 */
export function readCampaignFields(): Pick<ProgressData, 'highestCleared' | 'stars'> {
  const starsObj: Record<string, number> = {};
  for (const [level, count] of stars) {
    starsObj[String(level)] = count;
  }
  return { highestCleared, stars: starsObj };
}
