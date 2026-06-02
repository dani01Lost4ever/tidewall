import { describe, it, expect } from 'vitest';
import { generateLevels, generateLevel, CAMPAIGN_LEVELS, unlockedEnemies, unlockedDefenders } from './levels';
import { resolveLevel, MAPS, LEVELS_PER_MAP } from './maps';
import { BOARD_ROWS, BOARD_COLS } from './game';
import { CellModifier } from '../core/types';
import { defenderDefs } from './defenders';
import { enemyDefs } from './enemies';
import { buildScenario } from './scenario';
import { World } from '../core/World';

describe('campaign generator (map-driven)', () => {
  it('is deterministic: two full generations are deep-equal', () => {
    expect(generateLevels()).toEqual(generateLevels());
  });

  it('is deterministic per level', () => {
    expect(generateLevel(17)).toEqual(generateLevel(17));
  });

  it('produces exactly CAMPAIGN_LEVELS (100) bundles', () => {
    expect(CAMPAIGN_LEVELS).toBe(MAPS.length * LEVELS_PER_MAP);
    expect(generateLevels().length).toBe(CAMPAIGN_LEVELS);
  });

  it('every level satisfies tide / wave / modifier / economy bounds', () => {
    const enemyIds = new Set(enemyDefs.map((e) => e.id));
    generateLevels().forEach((bundle) => {
      // --- Tide (across all maps: coastal 5-6/50-60s, tide-pools dips to 4/46s) ---
      expect(bundle.tide.lowTideCol).toBe(9);
      expect(bundle.tide.highTideCol).toBeGreaterThanOrEqual(4);
      expect(bundle.tide.highTideCol).toBeLessThanOrEqual(6);
      expect(bundle.tide.highTideCol).toBeLessThan(bundle.tide.lowTideCol);
      expect(bundle.tide.periodMs).toBeGreaterThanOrEqual(46_000);
      expect(bundle.tide.periodMs).toBeLessThanOrEqual(60_000);
      expect(bundle.tide.waveform).toBe('sine');
      expect(bundle.tide.phaseMs).toBe(0);

      // --- Wave: every spawn references a real enemy id in a valid lane ---
      expect(bundle.wave.spawns.length).toBeGreaterThanOrEqual(1);
      for (const s of bundle.wave.spawns) {
        expect(s.row).toBeGreaterThanOrEqual(0);
        expect(s.row).toBeLessThan(BOARD_ROWS);
        expect(enemyIds.has(s.enemyId)).toBe(true);
      }

      // --- Economy (150 .. 150*1.25 rounded across maps) ---
      expect(bundle.startingPearls).toBeGreaterThanOrEqual(150);
      expect(bundle.startingPearls).toBeLessThanOrEqual(188);

      // --- Modifiers: distinct in-bounds cells; rocks stay on the dry left half
      // (pools may span a whole water ROW in Tide Pools, so no pool col-constraint). ---
      if (bundle.modifiers) {
        const keys = bundle.modifiers.map((m) => m.row * BOARD_COLS + m.col);
        expect(new Set(keys).size).toBe(bundle.modifiers.length);
        for (const m of bundle.modifiers) {
          expect(m.row).toBeGreaterThanOrEqual(0);
          expect(m.row).toBeLessThan(BOARD_ROWS);
          expect(m.col).toBeGreaterThanOrEqual(0);
          expect(m.col).toBeLessThan(BOARD_COLS);
          if (m.modifier === CellModifier.Rock) {
            expect(m.col).toBeLessThanOrEqual(4);
          }
        }
      }
    });
  });

  it('places a boss encounter at every 10th LOCAL level', () => {
    // Map 1 local 10 = swarm (dense rush, no single boss); local 20 = giant boss.
    const swarm = generateLevel(10);
    expect(swarm.wave.id).toContain('swarm');
    expect(swarm.wave.spawns.length).toBeGreaterThan(generateLevel(9).wave.spawns.length);

    const giant = generateLevel(20);
    expect(giant.wave.id).toContain('giant');
    expect(giant.wave.spawns.some((s) => s.enemyId === 'boss')).toBe(true);

    // Every map exposes a boss at local 10 and 20.
    for (const map of MAPS) {
      expect(map.bosses[10]).toBeDefined();
      expect(map.bosses[20]).toBeDefined();
    }
  });

  it('resolveLevel maps global → (map, local) at the boundaries', () => {
    expect(resolveLevel(1)).toMatchObject({ mapIndex: 0, localLevel: 1 });
    expect(resolveLevel(20)).toMatchObject({ mapIndex: 0, localLevel: 20 });
    expect(resolveLevel(21)).toMatchObject({ mapIndex: 1, localLevel: 1 });
    expect(resolveLevel(100)).toMatchObject({ mapIndex: 4, localLevel: 20 });
    // Clamps out-of-range without throwing.
    expect(resolveLevel(0)).toMatchObject({ mapIndex: 0, localLevel: 1 });
    expect(resolveLevel(999)).toMatchObject({ mapIndex: 4, localLevel: 20 });
  });

  it('unlock invariants hold for Map 1 (coastal)', () => {
    expect(unlockedEnemies(1)).toEqual(['crab']);
    expect(unlockedEnemies(2)).toEqual(['crab']); // scuttler not until local 3
    expect(unlockedEnemies(3)).toContain('scuttler');
    expect(unlockedDefenders(1)).toEqual(expect.arrayContaining(['oyster', 'slinger']));
    expect(unlockedDefenders(1)).not.toContain('harpooner'); // local 2
    expect(unlockedDefenders(2)).toContain('harpooner');

    // Defenders accumulate; by the end of Map 1 the toolkit is broad.
    const d20 = unlockedDefenders(20);
    expect(d20).toEqual(expect.arrayContaining(['oyster', 'slinger', 'harpooner', 'netter', 'bulwark', 'reefguardian', 'fortress']));

    // Early-leak guard + data integrity.
    expect(unlockedEnemies(8)).not.toContain('tortoise'); // tortoise unlocks at local 9
    const defenderIds = new Set(defenderDefs.map((d) => d.id));
    for (const id of unlockedDefenders(100)) expect(defenderIds.has(id)).toBe(true);
    const enemyIds = new Set(enemyDefs.map((e) => e.id));
    for (const id of unlockedEnemies(20)) expect(enemyIds.has(id)).toBe(true);
  });

  it('non-boss Map 1 waves never leak an un-unlocked enemy', () => {
    for (const level of [1, 2, 5, 9, 13, 19]) {
      const allowed = new Set(unlockedEnemies(level));
      for (const s of generateLevel(level).wave.spawns) {
        expect(allowed.has(s.enemyId)).toBe(true);
      }
    }
  });
});

describe('campaign drives a real World (end-to-end smoke test)', () => {
  // Build a generated bundle through buildScenario and step a real World — proves
  // the funnel accepts numbers (incl. both boss levels) and that waveTotal accounts
  // for every spawn (a missing enemy id would silently drop a spawn).
  for (const level of [1, 10, 20]) {
    it(`level ${String(level)} builds and steps without throwing`, () => {
      const world = new World(buildScenario(level));
      expect(world.status).toBe('playing');
      expect(() => {
        for (let t = 0; t < 2000; t += 16) world.step(16);
      }).not.toThrow();
      expect(world.waveTotal).toBe(generateLevel(level).wave.spawns.length);
    });
  }
});
