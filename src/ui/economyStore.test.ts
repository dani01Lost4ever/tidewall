import { beforeEach, describe, expect, it, vi } from 'vitest';

// The stores persist through progressBlob -> net/api.saveProgress, which calls
// fetch(). Mock the whole net/api module so (a) no real network is touched in the
// node test env and (b) we can CAPTURE the exact blob each save would PUT — the
// merged-payload (no-clobber) acceptance is asserted on those captured calls.
const saved: unknown[] = [];
vi.mock('../net/api', () => ({
  saveProgress: (data: unknown): Promise<void> => {
    saved.push(data);
    return Promise.resolve();
  },
}));

import {
  addCoins,
  buyDefender,
  getCoins,
  getOwned,
  hydrateEconomy,
  isOwned,
  resetEconomy,
  spendCoins,
} from './economyStore';
import { getHighestCleared, getStars, hydrateProgress, markCleared, resetProgress } from './campaignProgress';

const lastSaved = (): Record<string, unknown> => saved[saved.length - 1] as Record<string, unknown>;

beforeEach(() => {
  // Module-level caches are shared across tests — start every case from a clean
  // slate (mirrors the sign-out reset path) so order can't leak state.
  resetEconomy();
  resetProgress();
  saved.length = 0;
});

describe('economyStore — coins', () => {
  it('addCoins credits the wallet', () => {
    addCoins(5);
    expect(getCoins()).toBe(5);
  });

  it('addCoins ignores negative / non-finite amounts', () => {
    addCoins(10);
    addCoins(-3);
    addCoins(Number.NaN);
    expect(getCoins()).toBe(10);
  });

  it('spendCoins refuses an overdraft and leaves the balance untouched', () => {
    addCoins(5);
    expect(spendCoins(10)).toBe(false);
    expect(getCoins()).toBe(5);
  });

  it('spendCoins debits when affordable', () => {
    addCoins(5);
    expect(spendCoins(5)).toBe(true);
    expect(getCoins()).toBe(0);
  });
});

describe('economyStore — buyDefender', () => {
  it('buys a defender when affordable, then refuses a repeat purchase', () => {
    addCoins(100);
    expect(buyDefender('mortar', 100)).toBe(true);
    expect(isOwned('mortar')).toBe(true);
    expect(getCoins()).toBe(0);
    // Already owned -> false, no further charge (and balance is already 0 anyway).
    expect(buyDefender('mortar', 0)).toBe(false);
  });

  it('refuses a purchase the wallet cannot afford and records nothing', () => {
    addCoins(50);
    expect(buyDefender('mortar', 100)).toBe(false);
    expect(isOwned('mortar')).toBe(false);
    expect(getCoins()).toBe(50);
  });

  it('persists exactly once per purchase, and that single PUT carries the new balance AND owner', () => {
    addCoins(100);
    saved.length = 0; // ignore the addCoins persist; measure only the purchase.
    expect(buyDefender('mortar', 30)).toBe(true);
    // A single buy must emit ONE PUT (no redundant double-persist)...
    expect(saved).toHaveLength(1);
    // ...and that lone blob already reflects both the debit and the recorded purchase.
    expect(lastSaved().coins).toBe(70);
    expect(lastSaved().owned).toEqual(['mortar']);
  });

  it('getOwned returns a defensive copy that cannot mutate the store', () => {
    addCoins(100);
    buyDefender('mortar', 10);
    const owned = getOwned() as string[];
    owned.push('hacker');
    expect(isOwned('hacker')).toBe(false);
    expect(getOwned()).toEqual(['mortar']);
  });
});

describe('economyStore — hydrate / reset', () => {
  it('hydrateEconomy loads coins + owned from a blob', () => {
    hydrateEconomy({ coins: 7, owned: ['mortar'] });
    expect(getCoins()).toBe(7);
    expect(isOwned('mortar')).toBe(true);
  });

  it('hydrateEconomy clamps bad coin values to 0 and drops non-string ids', () => {
    hydrateEconomy({ coins: -5, owned: ['mortar', 42 as unknown as string] });
    expect(getCoins()).toBe(0);
    expect(getOwned()).toEqual(['mortar']);
  });

  it('resetEconomy zeros the wallet and clears owned', () => {
    addCoins(9);
    buyDefender('mortar', 4);
    resetEconomy();
    expect(getCoins()).toBe(0);
    expect(getOwned()).toEqual([]);
  });
});

describe('shared progress blob — a campaign win and a shop purchase never clobber each other', () => {
  it('persists BOTH {highestCleared,stars} and {coins,owned} in the same blob', () => {
    // Simulate a session that already has campaign + economy state hydrated.
    hydrateProgress({ highestCleared: 3, stars: { '3': 2 } });
    hydrateEconomy({ coins: 120, owned: [] });

    // A campaign win writes through the shared blob...
    markCleared(4, 3);
    let blob = lastSaved();
    expect(blob.highestCleared).toBe(4);
    expect(blob.stars).toEqual({ '3': 2, '4': 3 });
    // ...and crucially still carries the economy fields, not just campaign ones.
    expect(blob.coins).toBe(120);
    expect(blob.owned).toEqual([]);

    // A shop purchase in the SAME session writes through the same shared blob...
    expect(buyDefender('mortar', 100)).toBe(true);
    blob = lastSaved();
    expect(blob.coins).toBe(20);
    expect(blob.owned).toEqual(['mortar']);
    // ...and still carries the campaign progress the win advanced (no group lost).
    expect(blob.highestCleared).toBe(4);
    expect(blob.stars).toEqual({ '3': 2, '4': 3 });

    // The in-memory caches agree with what was persisted.
    expect(getHighestCleared()).toBe(4);
    expect(getStars(4)).toBe(3);
    expect(getCoins()).toBe(20);
    expect(isOwned('mortar')).toBe(true);
  });
});
