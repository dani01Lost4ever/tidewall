import { describe, expect, it } from 'vitest';
import {
  BEACH_MAX_LEVEL,
  BEACH_OFFLINE_CAP_MS,
  accruedPending,
  plotCapacity,
  plotRatePerMin,
  upgradeCost,
} from './beachMath';

describe('beachMath — rates', () => {
  it('empty plot earns nothing; rate scales linearly with level', () => {
    expect(plotRatePerMin(0)).toBe(0);
    expect(plotRatePerMin(1)).toBe(6);
    expect(plotRatePerMin(3)).toBe(18);
  });
});

describe('beachMath — accruedPending', () => {
  it('an empty plot never accrues, however long the elapsed', () => {
    expect(accruedPending(0, 0, BEACH_OFFLINE_CAP_MS * 10)).toBe(0);
  });

  it('accrues rate × time for a planted plot (level 1 = 6 coins/min)', () => {
    expect(accruedPending(1, 0, 60_000)).toBeCloseTo(6, 6);
  });

  it('adds onto existing pending', () => {
    expect(accruedPending(1, 5, 60_000)).toBeCloseTo(11, 6);
  });

  it('clamps elapsed to the offline cap (away forever → exactly capacity)', () => {
    const cap = plotCapacity(1);
    expect(cap).toBeCloseTo(720, 6); // 6/min × 120 min
    expect(accruedPending(1, 0, BEACH_OFFLINE_CAP_MS)).toBeCloseTo(cap, 6);
    expect(accruedPending(1, 0, BEACH_OFFLINE_CAP_MS * 100)).toBeCloseTo(cap, 6);
  });

  it('never exceeds capacity even with prior pending at/near the cap', () => {
    const cap = plotCapacity(2);
    expect(accruedPending(2, cap, 60_000)).toBeCloseTo(cap, 6);
    expect(accruedPending(2, cap - 1, BEACH_OFFLINE_CAP_MS)).toBeCloseTo(cap, 6);
  });

  it('ignores negative elapsed and negative pending', () => {
    expect(accruedPending(1, 0, -5000)).toBe(0);
    expect(accruedPending(1, -10, 60_000)).toBeCloseTo(6, 6);
  });
});

describe('beachMath — upgradeCost', () => {
  it('ramps with level and is Infinity at the max level', () => {
    expect(upgradeCost(0)).toBe(60); // plant
    expect(upgradeCost(1)).toBe(120);
    expect(upgradeCost(4)).toBe(300);
    expect(upgradeCost(BEACH_MAX_LEVEL)).toBe(Infinity);
  });
});
