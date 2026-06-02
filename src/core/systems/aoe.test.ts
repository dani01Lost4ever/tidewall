import { describe, expect, it } from 'vitest';
import { World } from '../World';
import { applyAoeDamage, reduceByArmor } from './aoe';
import type { EnemyDef, ScenarioContent } from '../content';

// A single high-hp enemy keeps a 100-damage burst non-lethal by default, so the
// "who got hit" geometry assertions read hp deltas without enemies vanishing.
const crab: EnemyDef = {
  id: 'crab',
  name: 'Crab',
  maxHp: 1000,
  speed: 1,
  attackDamage: 10,
  attackIntervalMs: 500,
  bounty: 15,
};

// Mirrors World.test.ts: a 3-row x 9-col board with a "calm" tide (low == high
// == 9) that keeps every column dry, isolating the AoE math from the tide. An
// empty wave never wins because we never step() here — we drive the resolver
// directly and only spawn via world.spawnEnemy.
function makeScenario(over: Partial<ScenarioContent> = {}): ScenarioContent {
  return {
    grid: { rows: 3, cols: 9 },
    tide: { lowTideCol: 9, highTideCol: 9, periodMs: 8000, phaseMs: 0, waveform: 'sine' },
    startingPearls: 1000,
    pearlLifetimeMs: 8000,
    defenders: [],
    enemies: [crab],
    wave: { id: 'test', spawns: [] },
    ...over,
  };
}

/** Spawn a crab at a definite x via skyDropCol, then return the live entity. */
function spawnAt(world: World, row: number, col: number) {
  world.spawnEnemy('crab', row, col);
  // The most-recently spawned enemy is the last inserted into the Map.
  const all = [...world.enemies.values()];
  return all[all.length - 1]!;
}

describe('aoe — reduceByArmor', () => {
  it('subtracts flat armor and floors at 1 (never 0)', () => {
    expect(reduceByArmor(100, 30)).toBe(70);
    expect(reduceByArmor(20, 30)).toBe(1); // min-1 chip, no full immunity
    expect(reduceByArmor(50, 0)).toBe(50); // no armor = no reduction
  });
});

describe('aoe — applyAoeDamage geometry', () => {
  it('damages exactly the enemies inside the lane/col box and no others', () => {
    const world = new World(makeScenario());

    // Inside the box centred at (row 1, x 5) with laneRadius 1, colRadius 1:
    const r0 = spawnAt(world, 0, 5); // adjacent lane above, |x-5|=0 -> hit
    const r1 = spawnAt(world, 1, 5); // centre lane, dead-on -> hit
    const r2 = spawnAt(world, 2, 5); // adjacent lane below, |x-5|=0 -> hit
    // Outside the box:
    const farCol = spawnAt(world, 1, 8); // centre lane but |8-5|=3 > colRadius -> miss
    // row 3 is two lanes off centre (dRow=2 > laneRadius=1). The geometry test is
    // pure arithmetic on enemy.row, so a row beyond the grid still exercises the
    // laneRadius cutoff exactly as the spec intends.
    const farRow = spawnAt(world, 3, 5); // |row-1|=2 > laneRadius -> miss

    const before = new Map([...world.enemies.values()].map((e) => [e.id, e.hp] as const));

    const killed = applyAoeDamage(world, 1, 5, 1, 1, 100);

    expect(killed).toEqual([]); // high-hp crabs survive a single 100 burst
    expect(r0.hp).toBe(before.get(r0.id)! - 100);
    expect(r1.hp).toBe(before.get(r1.id)! - 100);
    expect(r2.hp).toBe(before.get(r2.id)! - 100);
    expect(farCol.hp).toBe(before.get(farCol.id)!); // untouched: out of colRadius
    expect(farRow.hp).toBe(before.get(farRow.id)!); // untouched: out of laneRadius
  });

  it('respects laneRadius 0 (single lane only)', () => {
    const world = new World(makeScenario());
    const onLane = spawnAt(world, 1, 5);
    const offLane = spawnAt(world, 0, 5); // adjacent lane, same col

    applyAoeDamage(world, 1, 5, 0, 1, 100); // laneRadius 0

    expect(onLane.hp).toBe(900);
    expect(offLane.hp).toBe(1000); // adjacent lane spared when laneRadius 0
  });
});

describe('aoe — kill happens after iteration (no mid-loop mutation)', () => {
  it('removes a lethal enemy via killEnemy and credits its bounty', () => {
    const world = new World(makeScenario());

    // Two enemies in the box; make ONE lethal by lowering its hp below the burst.
    const doomed = spawnAt(world, 1, 5);
    const survivor = spawnAt(world, 1, 5);
    doomed.hp = 5; // well under the 100 burst (minus zero armor)

    const pearlsBefore = world.economy.pearls;

    const killed = applyAoeDamage(world, 1, 5, 0, 1, 100);

    // killEnemy ran AFTER the loop: the doomed crab is gone, the survivor remains
    // and was still damaged in the same pass — proving no mid-iteration delete.
    expect(killed).toEqual([doomed.id]);
    expect(world.enemies.has(doomed.id)).toBe(false);
    expect(world.enemies.has(survivor.id)).toBe(true);
    expect(survivor.hp).toBe(900);
    expect(world.economy.pearls).toBe(pearlsBefore + crab.bounty);
  });
});

describe('aoe — excludeId', () => {
  it('skips exactly the excluded enemy and damages the rest', () => {
    const world = new World(makeScenario());
    const primary = spawnAt(world, 1, 5);
    const other = spawnAt(world, 1, 5);

    applyAoeDamage(world, 1, 5, 0, 1, 100, primary.id);

    expect(primary.hp).toBe(1000); // excluded: never touched by the burst
    expect(other.hp).toBe(900); // everyone else inside the box still takes the hit
  });
});
