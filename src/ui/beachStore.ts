/**
 * I6 idle "tide garden" (beach) — a VIEW/account-layer store, a structural sibling
 * of economyStore. It owns the per-plot levels + accrued-but-uncollected coins and
 * the wall-clock of the last accrual. THIS is the ONLY beach module that reads the
 * clock (Date.now); the accrual rules themselves are the pure functions in beachMath
 * (unit-tested without a clock). NEVER in src/core — core stays pure (no DOM, no
 * wall clock, no nondeterminism); this ephemeral account state lives in src/ui.
 *
 * Coins are META currency (the SAME wallet as economyStore): planting/upgrading
 * spends coins, harvesting credits them. Persistence rides the SHARED progress blob
 * (progressBlob.persistProgress merges this store's {beach} slice with the campaign
 * + economy slices), so a harvest and a campaign win never clobber each other.
 */

import type { ProgressData } from '../net/api';
import { addCoins, getCoins, spendCoins } from './economyStore';
import { persistProgress } from './progressBlob';
import { BEACH_MAX_LEVEL, BEACH_PLOTS, accruedPending, plotRatePerMin, upgradeCost } from './beachMath';

// Per-plot level (0 = empty) and accrued-uncollected coins (may hold a fraction).
let levels: number[] = Array.from({ length: BEACH_PLOTS }, () => 0);
let pending: number[] = Array.from({ length: BEACH_PLOTS }, () => 0);
// Epoch ms (Date.now) of the last accrual. 0 means "not yet anchored".
let lastMs = 0;

/** The ONE wall-clock read in the whole beach feature. */
function nowMs(): number {
  return Date.now();
}

/** Integrate accrual from lastMs up to `toMs` into every plot's pending, then move
 *  the clock forward. Safe when lastMs is 0 (anchors with zero elapsed, no jump). */
function applyAccrualTo(toMs: number): void {
  const elapsed = lastMs > 0 ? toMs - lastMs : 0;
  for (let i = 0; i < levels.length; i += 1) {
    pending[i] = accruedPending(levels[i] ?? 0, pending[i] ?? 0, elapsed);
  }
  lastMs = toMs;
}

/** Read + validate a per-plot number array from the saved blob (fixed length). */
function readArray(arr: unknown, clamp: (v: number) => number): number[] {
  const out = Array.from({ length: BEACH_PLOTS }, () => 0);
  if (Array.isArray(arr)) {
    for (let i = 0; i < BEACH_PLOTS; i += 1) {
      const v: unknown = arr[i];
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[i] = clamp(v);
      }
    }
  }
  return out;
}

export interface BeachPlotView {
  readonly index: number;
  readonly level: number;
  readonly pending: number; // floored, ready-to-collect coins
  readonly ratePerMin: number;
  readonly cost: number; // next plant/upgrade cost (Infinity when maxed)
}

/** Freshen accrual to now, then snapshot every plot for rendering. */
export function getBeachPlots(): BeachPlotView[] {
  applyAccrualTo(nowMs());
  return levels.map((level, i) => ({
    index: i,
    level,
    pending: Math.floor(pending[i] ?? 0),
    ratePerMin: plotRatePerMin(level),
    cost: upgradeCost(level),
  }));
}

/** Advance accrual to now — call ~once/second while the beach screen is open. */
export function tickBeach(): void {
  applyAccrualTo(nowMs());
}

/**
 * Plant (level 0→1) or upgrade (n→n+1) plot `i`, spending coins. Returns false (no
 * change) when the index is bad, the plot is maxed, or the wallet can't afford it.
 * Accrual is settled first; the level is bumped BEFORE spendCoins so the single PUT
 * spendCoins fires already carries the new level (mirrors economyStore.buyDefender).
 */
export function upgradePlot(i: number): boolean {
  if (i < 0 || i >= levels.length) {
    return false;
  }
  applyAccrualTo(nowMs());
  const level = levels[i] ?? 0;
  const cost = upgradeCost(level);
  if (!Number.isFinite(cost) || cost > getCoins()) {
    return false;
  }
  levels[i] = level + 1;
  spendCoins(cost); // debits + persistProgress() — reads the freshly-bumped beach slice
  return true;
}

/**
 * Harvest plot `i`'s pending coins into the wallet. Returns the whole-coin amount
 * banked (0 if none ready). The fractional remainder stays on the plot; addCoins
 * runs the single persist, which captures the reduced pending via readBeachFields.
 */
export function harvestPlot(i: number): number {
  if (i < 0 || i >= levels.length) {
    return 0;
  }
  applyAccrualTo(nowMs());
  const amount = Math.floor(pending[i] ?? 0);
  if (amount <= 0) {
    return 0;
  }
  pending[i] = (pending[i] ?? 0) - amount;
  addCoins(amount); // credits + persistProgress() — reads the reduced beach slice
  return amount;
}

/** Total whole coins currently sitting unharvested across all plots (for badges). */
export function totalPending(): number {
  return pending.reduce((sum, p) => sum + Math.floor(p), 0);
}

/** Load saved beach state (from the fetched blob), credit offline time, and bank
 *  the advanced clock — call after sign-in (alongside hydrateEconomy). */
export function hydrateBeach(data: ProgressData): void {
  const b = data.beach;
  levels = readArray(b?.plots, (v) => Math.max(0, Math.min(BEACH_MAX_LEVEL, Math.floor(v))));
  pending = readArray(b?.pending, (v) => (v > 0 ? v : 0));
  lastMs = typeof b?.lastMs === 'number' && Number.isFinite(b.lastMs) && b.lastMs > 0 ? b.lastMs : 0;
  // Credit offline time (clamped by the cap in accruedPending), then persist so the
  // advanced lastMs is banked and a reload without any action can't double-count.
  applyAccrualTo(nowMs());
  persistProgress();
}

/** Reset to a fresh slate — call on sign-out so the next account starts clean. */
export function resetBeach(): void {
  levels = Array.from({ length: BEACH_PLOTS }, () => 0);
  pending = Array.from({ length: BEACH_PLOTS }, () => 0);
  lastMs = 0;
}

/** Settle accrual to now and persist — call when LEAVING the beach so accrued (but
 *  unharvested) coins and the advanced clock survive even without a plant/harvest. */
export function persistBeach(): void {
  applyAccrualTo(nowMs());
  persistProgress();
}

/**
 * This store's slice of the shared progress blob. A pure reader of current memory
 * (no clock read / no accrual) — callers that mutate state settle accrual first, so
 * the slice they persist is already fresh. The SHARED writer spreads this with the
 * campaign + economy slices so none clobbers the others.
 */
export function readBeachFields(): Pick<ProgressData, 'beach'> {
  return { beach: { plots: [...levels], pending: [...pending], lastMs } };
}
