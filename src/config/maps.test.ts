import { describe, it, expect } from 'vitest';
import { MAPS, LEVELS_PER_MAP, CAMPAIGN_LEVELS, resolveLevel, mapUnlocked } from './maps';

describe('maps', () => {
  it('is 5 maps × 20 = 100 levels', () => {
    expect(MAPS.length).toBe(5);
    expect(LEVELS_PER_MAP).toBe(20);
    expect(CAMPAIGN_LEVELS).toBe(100);
  });

  it('all 5 maps are built, in theme/mechanic order, none comingSoon', () => {
    expect(MAPS.map((m) => m.theme)).toEqual(['coastal', 'tidepools', 'storm', 'cliffs', 'deep']);
    expect(MAPS.map((m) => m.mechanic)).toEqual(['tide', 'lilypad', 'flying', 'jumping', 'capstone']);
    for (const m of MAPS) {
      expect(m.comingSoon).toBeUndefined();
    }
    expect(MAPS[1]?.waterRows).toEqual([1, 3]);
    expect(MAPS[4]?.waterRows).toEqual([2]);
    expect(MAPS[4]?.bosses[20]?.bossEnemyId).toBe('leviathan');
  });

  it('every map declares a boss at local 10 and 20', () => {
    for (const map of MAPS) {
      expect(map.bosses[10]).toBeDefined();
      expect(map.bosses[20]).toBeDefined();
    }
  });

  it('mapUnlocked: map 0 always open; each later map gates on clearing the previous map', () => {
    expect(mapUnlocked(0, 0)).toBe(true);
    expect(mapUnlocked(0, 999)).toBe(true);
    // Map N (index i) opens once highestCleared >= i*20 (the previous map's finale).
    expect(mapUnlocked(1, 19)).toBe(false);
    expect(mapUnlocked(1, 20)).toBe(true);
    expect(mapUnlocked(3, 59)).toBe(false);
    expect(mapUnlocked(3, 60)).toBe(true);
    expect(mapUnlocked(4, 79)).toBe(false);
    expect(mapUnlocked(4, 80)).toBe(true);
    expect(mapUnlocked(9, 100)).toBe(false); // out of range
  });

  it('resolveLevel round-trips global ↔ (map, local)', () => {
    for (let g = 1; g <= CAMPAIGN_LEVELS; g += 1) {
      const { mapIndex, localLevel } = resolveLevel(g);
      expect(mapIndex * LEVELS_PER_MAP + localLevel).toBe(g);
    }
  });
});
