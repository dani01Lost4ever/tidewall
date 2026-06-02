import { describe, expect, it } from 'vitest';
import { Economy } from './Economy';

describe('Economy', () => {
  it('spends and refuses overdrafts', () => {
    const economy = new Economy(100);
    expect(economy.canAfford(50)).toBe(true);
    expect(economy.spend(50)).toBe(true);
    expect(economy.pearls).toBe(50);
    expect(economy.spend(100)).toBe(false);
    expect(economy.pearls).toBe(50);
  });

  it('credits bounty', () => {
    const economy = new Economy(0);
    economy.add(15);
    expect(economy.pearls).toBe(15);
  });
});
