/**
 * Meta-economy — a VIEW-layer module-level cache for the player's persistent COIN
 * wallet and SHOP-OWNED defender set. A structural twin of campaignProgress.ts:
 * reads are synchronous (the UI hits the in-memory cache); on sign-in the cache
 * is hydrated from the backend blob, each change is written back best-effort, and
 * it resets on sign-out so the next account starts clean.
 *
 * These coins are META currency earned across runs — DISTINCT from the in-level
 * pearls tracked by the PURE core's economy/Economy.ts. This is ephemeral
 * VIEW/account state and therefore lives in src/ui, NEVER in src/core (core stays
 * pure: no Phaser/DOM, no wall clock, no nondeterminism). Importing net/api here
 * is allowed: the core-purity ESLint guard is scoped to src/core/** only.
 *
 * Persistence goes through progressBlob.persistProgress(), the SHARED writer that
 * merges this store's {coins, owned} with campaignProgress's {highestCleared,
 * stars} into the single per-user blob — so a shop purchase never clobbers
 * campaign progress and vice-versa.
 */

import type { ProgressData } from '../net/api';
import { persistProgress } from './progressBlob';

// Persistent meta-coin balance (always >= 0).
let coins = 0;
// Shop-purchased defender ids — augments the offerable roster.
const owned = new Set<string>();
// One-use bomb consumables held (bought in the shop, spent on deploy in-level).
let bombs = 0;

/** The player's current meta-coin balance. */
export function getCoins(): number {
  return coins;
}

/** Credit `n` coins to the wallet (no-op for negative/non-finite n), then persist. */
export function addCoins(n: number): void {
  if (!(n >= 0)) {
    return;
  }
  coins += n;
  persistProgress();
}

/**
 * Attempt to spend `n` coins. Returns false (and leaves the balance untouched) if
 * the wallet can't cover it; otherwise debits and persists, returning true.
 */
export function spendCoins(n: number): boolean {
  if (n > coins) {
    return false;
  }
  coins -= n;
  persistProgress();
  return true;
}

/** Whether defender `id` has been purchased. */
export function isOwned(id: string): boolean {
  return owned.has(id);
}

/** A snapshot copy of the owned defender ids (callers can't mutate the store). */
export function getOwned(): readonly string[] {
  return [...owned];
}

/**
 * Buy defender `id` for `cost` coins. Returns false (no change) if it's already
 * owned or the wallet can't afford it; otherwise debits the cost, records the
 * purchase, persists, and returns true.
 */
export function buyDefender(id: string, cost: number): boolean {
  if (owned.has(id) || cost > coins) {
    return false;
  }
  // Record the purchase BEFORE debiting: spendCoins runs the single persistProgress()
  // here, and persistProgress reads the live `owned` set via readEconomyFields — so
  // that one PUT already carries both the new balance and the new owned member. Adding
  // to `owned` afterwards would force a second, redundant PUT per purchase.
  owned.add(id);
  spendCoins(cost);
  return true;
}

/** Bombs currently held. */
export function getBombs(): number {
  return bombs;
}

/**
 * Buy one bomb for `price` coins. Returns false (no change) if the wallet can't
 * cover it; otherwise adds the bomb, debits + persists (single PUT — the count is
 * incremented BEFORE spendCoins, which runs the persist), and returns true.
 */
export function buyBomb(price: number): boolean {
  if (price > coins) {
    return false;
  }
  bombs += 1;
  spendCoins(price);
  return true;
}

/** Consume one held bomb (on deploy). Returns false (no change) if none held. */
export function useBomb(): boolean {
  if (bombs <= 0) {
    return false;
  }
  bombs -= 1;
  persistProgress();
  return true;
}

/** Load saved economy state (from the fetched blob) into the cache — call after sign-in. */
export function hydrateEconomy(data: ProgressData): void {
  coins = typeof data.coins === 'number' && Number.isFinite(data.coins) && data.coins >= 0 ? data.coins : 0;
  bombs = typeof data.bombs === 'number' && Number.isFinite(data.bombs) && data.bombs >= 0 ? Math.floor(data.bombs) : 0;
  owned.clear();
  if (data.owned) {
    for (const id of data.owned) {
      if (typeof id === 'string') {
        owned.add(id);
      }
    }
  }
}

/** Reset to a fresh slate — call on sign-out so the next account starts clean. */
export function resetEconomy(): void {
  coins = 0;
  bombs = 0;
  owned.clear();
}

/**
 * This store's slice of the shared progress blob. The SHARED writer
 * (progressBlob.persistProgress) spreads this together with campaignProgress's
 * slice so neither group clobbers the other.
 */
export function readEconomyFields(): Pick<ProgressData, 'coins' | 'owned' | 'bombs'> {
  return { coins, owned: [...owned], bombs };
}
