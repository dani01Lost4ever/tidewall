import { describe, expect, it } from 'vitest';
import { World } from '../World';
import { Habitat } from '../types';
import type { EnemyDef, ScenarioContent } from '../content';

/**
 * Headless coverage for the LAWNMOWER breach rewire in runEnemies: a crab that
 * reaches the lighthouse (x<=0) consumes a row's mower and wipes that lane
 * (no bounty, status stays 'playing') while a mower remains; only a breach of a
 * mower-less row loses. Pure + deterministic: integer mower state, no clock/rng.
 *
 * Mirrors the World.test.ts harness — a local calm-dry makeScenario (tide
 * low==high==9 keeps every column Dry) + a fixed-step run() helper.
 */

const crab: EnemyDef = {
  id: 'crab',
  name: 'Crab',
  maxHp: 100,
  speed: 1,
  attackDamage: 10,
  attackIntervalMs: 500,
  bounty: 15,
};

// A dummy land producer so the scenario carries a defender list (placement is
// never exercised here; the tests only march crabs into the lighthouse).
const oyster = {
  id: 'oyster',
  name: 'Oyster',
  cost: 50,
  maxHp: 100,
  habitat: Habitat.Land,
  role: 'producer' as const,
  produceIntervalMs: 1000,
  pearlValue: 25,
};

function makeScenario(over: Partial<ScenarioContent> = {}): ScenarioContent {
  return {
    grid: { rows: 1, cols: 9 },
    tide: { lowTideCol: 9, highTideCol: 9, periodMs: 8000, phaseMs: 0, waveform: 'sine' },
    startingPearls: 1000,
    pearlLifetimeMs: 8000,
    defenders: [oyster],
    enemies: [crab],
    wave: { id: 'test', spawns: [] },
    ...over,
  };
}

function run(world: World, ms: number, stepMs = 16): void {
  for (let t = 0; t < ms; t += stepMs) {
    world.step(stepMs);
  }
}

describe('enemySystem — lawnmower breach', () => {
  it('A: a breach WITH a mower wipes the lane (no bounty), mower spent, keeps playing', () => {
    // Default 1 mower/row. A lone crab marches the full lane from the sea edge.
    // A far-future second spawn keeps the wave unfinished so checkWin can't win
    // the run out from under us once the lane is wiped (enemies.size hits 0).
    const world = new World(
      makeScenario({
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0 },
            { atMs: 600_000, enemyId: 'crab', row: 0 },
          ],
        },
      }),
    );
    expect(world.mowersPerRow[0]).toBe(1);
    const pearlsBefore = world.economy.pearls;

    run(world, 20000); // ample time for the crab to walk ~9 cols into the lighthouse

    // The lane was wiped by the mower — no enemy left, no loss.
    expect(world.enemies.size).toBe(0);
    expect(world.status).toBe('playing');
    // The row's single mower was consumed.
    expect(world.mowersPerRow[0]).toBe(0);
    // NO bounty: a mower wipe is not a kill (contrast killEnemy, which credits
    // bounty). The economy is untouched by the wipe.
    expect(world.economy.pearls).toBe(pearlsBefore);

    // A view-only mowerTriggered{row:0} fired, and NO enemyDied (not a kill).
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'mowerTriggered' && e.row === 0)).toBe(true);
    expect(events.some((e) => e.type === 'enemyDied')).toBe(false);
  });

  it('B: a SECOND breach of the now-mower-less row loses with gameOver{won:false}', () => {
    // Two crabs spaced so the first breach spends the row's only mower; the
    // second crab then reaches a mower-less lighthouse and ends the game.
    const world = new World(
      makeScenario({
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0 },
            { atMs: 12_000, enemyId: 'crab', row: 0 },
          ],
        },
      }),
    );

    run(world, 40000);

    expect(world.mowersPerRow[0]).toBe(0); // the single mower was spent on breach #1
    expect(world.status).toBe('lost');
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'mowerTriggered' && e.row === 0)).toBe(true);
    expect(events.some((e) => e.type === 'gameOver' && !e.won)).toBe(true);
  });

  it('B2: a row built with mowersPerRow:0 loses on the first breach', () => {
    // The complementary path to A: explicitly seed zero mowers so the very first
    // breach loses (no wipe). Proves the `left > 0` gate, not just the timing.
    const world = new World(
      makeScenario({
        mowersPerRow: 0,
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0 }] },
      }),
    );
    expect(world.mowersPerRow[0]).toBe(0);

    run(world, 20000);

    expect(world.status).toBe('lost');
    expect(world.enemies.size).toBe(1); // loseGame does NOT recycle the breaching enemy
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'mowerTriggered')).toBe(false); // no mower to fire
    expect(events.some((e) => e.type === 'gameOver' && !e.won)).toBe(true);
  });

  it('C: no-bounty invariant — economy.pearls is identical before and after a wipe', () => {
    // Two crabs in the same lane both get wiped by one mower (a mower clears the
    // WHOLE lane at once). Asserted explicitly against killEnemy, which WOULD add
    // 2 * bounty. A far-future third spawn keeps the wave open post-wipe.
    const world = new World(
      makeScenario({
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0 },
            { atMs: 100, enemyId: 'crab', row: 0 },
            { atMs: 600_000, enemyId: 'crab', row: 0 },
          ],
        },
      }),
    );
    const pearlsBefore = world.economy.pearls;

    run(world, 20000);

    // Both lane crabs were wiped in a single mower fire (no second breach needed).
    expect(world.enemies.size).toBe(0);
    expect(world.status).toBe('playing');
    expect(world.mowersPerRow[0]).toBe(0);
    // The invariant: NOT a single pearl of bounty was credited by the wipe.
    expect(world.economy.pearls).toBe(pearlsBefore);
  });

  it('D: mowers are per-row independent — wiping row 0 leaves row 1 armed', () => {
    // 2-row board, default 1 mower each. A crab in row 0 breaches first, then a
    // crab in row 1 breaches; each lane consumes only its OWN mower and wipes.
    const world = new World(
      makeScenario({
        grid: { rows: 2, cols: 9 },
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0 },
            { atMs: 12_000, enemyId: 'crab', row: 1 },
            { atMs: 600_000, enemyId: 'crab', row: 0 }, // keeps the wave open
          ],
        },
      }),
    );
    expect(world.mowersPerRow).toEqual([1, 1]);

    // First breach: row 0 only. Run long enough for crab #1 to breach but not
    // crab #2 (spawns at 12s, ~9 cols at 1 col/sec => breaches ~21s).
    run(world, 11000);
    expect(world.mowersPerRow).toEqual([0, 1]); // only row 0's mower spent
    expect(world.status).toBe('playing');

    // Now let crab #2 (row 1) march in: its lane is still armed, so it wipes too —
    // and the game keeps playing (proves row 1's mower fired, not a shared pool).
    run(world, 20000);
    expect(world.mowersPerRow).toEqual([0, 0]);
    expect(world.status).toBe('playing');
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'mowerTriggered' && e.row === 0)).toBe(true);
    expect(events.some((e) => e.type === 'mowerTriggered' && e.row === 1)).toBe(true);
  });

  it('E: determinism — two identical mower runs reach a byte-identical end state', () => {
    // The lawnmower is integer state with no clock/rng, so identical inputs must
    // produce identical mower counts, status, economy, and clock.
    const build = (): World =>
      new World(
        makeScenario({
          grid: { rows: 2, cols: 9 },
          wave: {
            id: 'w',
            spawns: [
              { atMs: 0, enemyId: 'crab', row: 0 },
              { atMs: 3_000, enemyId: 'crab', row: 1 },
              { atMs: 12_000, enemyId: 'crab', row: 0 },
            ],
          },
        }),
      );

    const a = build();
    const b = build();
    run(a, 40000);
    run(b, 40000);

    expect(b.status).toBe(a.status);
    expect(b.mowersPerRow).toEqual(a.mowersPerRow);
    expect(b.economy.pearls).toBe(a.economy.pearls);
    expect(b.clockMs).toBe(a.clockMs);
  });
});
