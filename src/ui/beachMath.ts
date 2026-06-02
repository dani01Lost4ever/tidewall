/**
 * Pure math for the I6 idle "tide garden" (beach). NO imports — no clock, no DOM,
 * no economy — so the accrual + offline-cap rules are unit-testable in isolation,
 * and beachStore (which DOES read the wall clock) stays a thin stateful shell over
 * these functions. All currency is META coins (the same wallet as the shop).
 *
 * A plot has a level: 0 = empty, 1..MAX = planted/upgraded. A planted plot earns
 * coins continuously at a per-level rate; the earnings sit as "pending" until the
 * player harvests them. Offline time is credited on the next visit but CAPPED, so a
 * plot banks at most `rate × cap` however long you're away (idle-game balance).
 */

/** Number of garden plots. */
export const BEACH_PLOTS = 4;
/** Highest plot level (0 = empty; 1..MAX = planted / upgraded). */
export const BEACH_MAX_LEVEL = 5;
/** Coins/minute a plot earns PER level (e.g. level 3 → 18 coins/min ≈ 1 coin/3.3s,
 *  lively enough to watch tick up; tune alongside the cap + upgrade costs). */
export const BEACH_RATE_PER_MIN_PER_LEVEL = 6;
/** Offline accrual is clamped to this much elapsed time, so a plot banks at most
 *  `rate × this` while you're away (idle games cap offline to stay balanced). */
export const BEACH_OFFLINE_CAP_MS = 2 * 60 * 60 * 1000; // 2 hours

/** Coins/minute for a plot at `level` (0 for an empty plot). */
export function plotRatePerMin(level: number): number {
  return level <= 0 ? 0 : level * BEACH_RATE_PER_MIN_PER_LEVEL;
}

/** Coins/ms for a plot at `level` — the per-ms rate the accrual integrates. */
export function plotRatePerMs(level: number): number {
  return plotRatePerMin(level) / 60_000;
}

/** The most coins a plot at `level` can hold pending (a full offline cap's worth). */
export function plotCapacity(level: number): number {
  return plotRatePerMs(level) * BEACH_OFFLINE_CAP_MS;
}

/**
 * Pending coins for a plot at `level` after `elapsedMs` more time, starting from
 * `pending`. Elapsed is clamped to [0, cap] and the result is clamped to the plot's
 * capacity, so however long you're away a plot never banks more than `rate × cap`.
 * Pure + monotonic: never decreases, never exceeds capacity, ignores junk inputs.
 */
export function accruedPending(level: number, pending: number, elapsedMs: number): number {
  const rate = plotRatePerMs(level);
  if (rate <= 0) {
    return 0; // empty plot earns nothing
  }
  const base = pending > 0 ? pending : 0;
  const dt = Math.min(Math.max(elapsedMs, 0), BEACH_OFFLINE_CAP_MS);
  return Math.min(plotCapacity(level), base + rate * dt);
}

/**
 * Coin cost to advance a plot from `level` to `level + 1` (level 0 = the initial
 * "plant"). Ramps with level; returns Infinity at/above the max (nothing left to buy).
 */
export function upgradeCost(level: number): number {
  if (level >= BEACH_MAX_LEVEL) {
    return Infinity;
  }
  return 60 * (level + 1); // plant 60, then 120/180/240/300 — a real coin investment
}
