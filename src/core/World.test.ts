import { describe, expect, it } from 'vitest';
import { World } from './World';
import { CellModifier, Habitat } from './types';
import type { DefenderDef, EnemyDef, ScenarioContent } from './content';
import type { Enemy } from './entities/Enemy';
import type { Projectile } from './entities/Projectile';

const oyster: DefenderDef = {
  id: 'oyster',
  name: 'Oyster',
  cost: 50,
  maxHp: 100,
  habitat: Habitat.Land,
  role: 'producer',
  produceIntervalMs: 1000,
  pearlValue: 25,
};
const harpoon: DefenderDef = {
  id: 'harpoon',
  name: 'Harpooner',
  cost: 50,
  maxHp: 100,
  habitat: Habitat.Land,
  role: 'shooter',
  fireIntervalMs: 200,
  projectileSpeed: 6,
  projectileDamage: 100,
};
const netter: DefenderDef = {
  id: 'netter',
  name: 'Netter',
  cost: 50,
  maxHp: 100,
  habitat: Habitat.Water,
  role: 'snarer',
  tickIntervalMs: 100,
  rangeCols: 5,
  slowMultiplier: 0.4,
  slowDurationMs: 400,
};
const crab: EnemyDef = {
  id: 'crab',
  name: 'Crab',
  maxHp: 100,
  speed: 1,
  attackDamage: 10,
  attackIntervalMs: 500,
  bounty: 15,
};

// A "calm" tide (low == high == 9) keeps every column dry, isolating combat
// tests from the tide so Land defenders stay active. Tide behaviour itself is
// covered exhaustively in TideSystem.test.ts.
function makeScenario(over: Partial<ScenarioContent> = {}): ScenarioContent {
  return {
    grid: { rows: 1, cols: 9 },
    tide: { lowTideCol: 9, highTideCol: 9, periodMs: 8000, phaseMs: 0, waveform: 'sine' },
    startingPearls: 1000,
    pearlLifetimeMs: 8000,
    defenders: [oyster, harpoon, netter],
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

describe('World — placement', () => {
  it('enforces affordability, occupancy, bounds, and known defenders', () => {
    const world = new World(makeScenario({ startingPearls: 50 }));

    expect(world.tryPlaceDefender('harpoon', 0, 0).ok).toBe(true);
    expect(world.economy.pearls).toBe(0);
    expect(world.tryPlaceDefender('harpoon', 0, 0)).toEqual({ ok: false, reason: 'occupied' });
    expect(world.tryPlaceDefender('harpoon', 0, 1)).toEqual({
      ok: false,
      reason: 'insufficientPearls',
    });
    expect(world.tryPlaceDefender('harpoon', 9, 9)).toEqual({ ok: false, reason: 'outOfBounds' });
    expect(world.tryPlaceDefender('nope', 0, 2)).toEqual({ ok: false, reason: 'unknownDefender' });
  });
});

describe('World — detonateBomb (one-use bomb)', () => {
  it('clears the cluster around the cell, credits bounty, emits aoeBurst, returns true', () => {
    const world = new World(makeScenario({ grid: { rows: 3, cols: 9 } }));
    // Cluster at row 1 col 4, one in adjacent row 0 col 4 (within the 3x3 splash),
    // and a far enemy at row 2 col 8 that must survive (dx out of range).
    world.spawnEnemy('crab', 1, 4);
    world.spawnEnemy('crab', 1, 4);
    world.spawnEnemy('crab', 0, 4);
    world.spawnEnemy('crab', 2, 8);
    expect(world.enemies.size).toBe(4);
    const pearlsBefore = world.economy.pearls;
    world.events.drain(); // discard the spawn events

    const ok = world.detonateBomb(1, 4);
    expect(ok).toBe(true);
    // The 3 clustered crabs die; the far one survives.
    expect(world.enemies.size).toBe(1);
    expect([...world.enemies.values()][0]?.row).toBe(2);
    // Bounty credited for all 3 kills (crab bounty 15).
    expect(world.economy.pearls).toBe(pearlsBefore + 3 * crab.bounty);
    // A view-only aoeBurst fired at the bomb's centre (col 4 -> x 4.5).
    const burst = world.events.drain().find((e) => e.type === 'aoeBurst');
    expect(burst).toBeDefined();
    if (burst?.type === 'aoeBurst') {
      expect(burst.row).toBe(1);
      expect(burst.x).toBeCloseTo(4.5, 5);
    }
  });

  it('is a no-op once the game is over (returns false, enemies untouched)', () => {
    const world = new World(makeScenario({ grid: { rows: 3, cols: 9 } }));
    world.spawnEnemy('crab', 1, 4);
    const before = world.enemies.size;
    world.loseGame();
    expect(world.status).toBe('lost');
    expect(world.detonateBomb(1, 4)).toBe(false);
    expect(world.enemies.size).toBe(before);
  });

  it('returns false for an off-board cell', () => {
    const world = new World(makeScenario({ grid: { rows: 3, cols: 9 } }));
    expect(world.detonateBomb(99, 99)).toBe(false);
  });
});

describe('World — fusion (I3)', () => {
  // Test-local fusion results + recipes (the real roster lives in config/). Two
  // harpoons fuse into a twin; a harpoon+oyster pair fuses into a hybrid (distinct
  // a/b ids → exercises order-independent recipe matching).
  const twinharpoon: DefenderDef = {
    id: 'twinharpoon',
    name: 'Twin Harpoon',
    cost: 0,
    maxHp: 220,
    habitat: Habitat.Land,
    role: 'shooter',
    fireIntervalMs: 100,
    projectileSpeed: 8,
    projectileDamage: 120,
  };
  const hybrid: DefenderDef = {
    id: 'hybrid',
    name: 'Hybrid',
    cost: 0,
    maxHp: 200,
    habitat: Habitat.Amphibious,
    role: 'producer',
    produceIntervalMs: 1000,
    pearlValue: 40,
  };
  const fusions = [
    { a: 'harpoon', b: 'harpoon', result: 'twinharpoon' },
    { a: 'harpoon', b: 'oyster', result: 'hybrid' },
  ];
  function fusionScenario(over: Partial<ScenarioContent> = {}): ScenarioContent {
    return makeScenario({
      defenders: [oyster, harpoon, netter, twinharpoon, hybrid],
      fusions,
      ...over,
    });
  }

  it('fuses a matching pair: consumes the partner, spends the placed cost, emits defenderFused', () => {
    const world = new World(fusionScenario({ startingPearls: 1000 }));
    expect(world.tryPlaceDefender('harpoon', 0, 0).ok).toBe(true);
    expect(world.defenders.size).toBe(1);
    const pearlsBeforeFuse = world.economy.pearls;
    world.events.drain(); // discard the placement event

    const result = world.tryPlaceDefender('harpoon', 0, 0);
    expect(result.ok).toBe(true);
    // ONE defender remains — the partner was consumed, not stacked.
    expect(world.defenders.size).toBe(1);
    const fused = [...world.defenders.values()][0];
    expect(fused?.def.id).toBe('twinharpoon');
    expect(fused?.hp).toBe(220);
    // The cell now points at the NEW fused id (a fresh allocation).
    expect(world.grid.occupantAt(0, 0)).toBe(fused?.id);
    if (result.ok) {
      expect(result.id).toBe(fused?.id);
    }
    // The fuse spent the placed harpoon's cost.
    expect(world.economy.pearls).toBe(pearlsBeforeFuse - harpoon.cost);
    // Emitted defenderFused carrying both source ids + the new id/pos.
    const ev = world.events.drain().find((e) => e.type === 'defenderFused');
    expect(ev).toBeDefined();
    if (ev?.type === 'defenderFused') {
      expect(ev.fromA).toBe('harpoon');
      expect(ev.fromB).toBe('harpoon');
      expect(ev.id).toBe(fused?.id);
      expect(ev.row).toBe(0);
      expect(ev.col).toBe(0);
    }
  });

  it('rejects a non-matching pair as occupied (no spend, occupant preserved)', () => {
    const world = new World(fusionScenario({ startingPearls: 1000 }));
    world.tryPlaceDefender('harpoon', 0, 0);
    const occupantId = world.grid.occupantAt(0, 0);
    const pearls = world.economy.pearls;
    // netter has no recipe with harpoon → the cell is genuinely occupied.
    expect(world.tryPlaceDefender('netter', 0, 0)).toEqual({ ok: false, reason: 'occupied' });
    expect(world.economy.pearls).toBe(pearls);
    expect(world.defenders.size).toBe(1);
    expect(world.grid.occupantAt(0, 0)).toBe(occupantId);
  });

  it('matches recipes order-independently (harpoon→oyster and oyster→harpoon both fuse)', () => {
    // harpoon placed first, oyster dropped onto it: occupant=harpoon, placed=oyster.
    const a = new World(fusionScenario());
    a.tryPlaceDefender('harpoon', 0, 0);
    expect(a.tryPlaceDefender('oyster', 0, 0).ok).toBe(true);
    expect([...a.defenders.values()][0]?.def.id).toBe('hybrid');

    // oyster placed first, harpoon dropped onto it: occupant=oyster, placed=harpoon.
    const b = new World(fusionScenario());
    b.tryPlaceDefender('oyster', 0, 0);
    expect(b.tryPlaceDefender('harpoon', 0, 0).ok).toBe(true);
    expect([...b.defenders.values()][0]?.def.id).toBe('hybrid');
  });

  it('cannot afford the fusing defender → insufficientPearls, occupant preserved', () => {
    // Exactly enough for the first harpoon; the fuse needs another full cost.
    const world = new World(fusionScenario({ startingPearls: harpoon.cost }));
    expect(world.tryPlaceDefender('harpoon', 0, 0).ok).toBe(true);
    const occupantId = world.grid.occupantAt(0, 0);
    expect(world.tryPlaceDefender('harpoon', 0, 0)).toEqual({
      ok: false,
      reason: 'insufficientPearls',
    });
    // The original harpoon is untouched; nothing fused, nothing consumed.
    expect(world.defenders.size).toBe(1);
    expect(world.grid.occupantAt(0, 0)).toBe(occupantId);
    expect([...world.defenders.values()][0]?.def.id).toBe('harpoon');
  });
});

describe('World — isBoss resolution', () => {
  it('resolves def.isBoss onto the spawned enemy (absent => false), never branching the sim', () => {
    const bossDef: EnemyDef = {
      id: 'giant',
      name: 'Giant',
      maxHp: 500,
      speed: 0.1,
      attackDamage: 50,
      attackIntervalMs: 1000,
      bounty: 200,
      isBoss: true,
    };
    const world = new World(makeScenario({ enemies: [crab, bossDef] }));
    world.spawnEnemy('giant', 0, 5);
    world.spawnEnemy('crab', 0, 5);
    const enemies = [...world.enemies.values()];
    expect(enemies.find((e) => e.defId === 'giant')?.isBoss).toBe(true);
    expect(enemies.find((e) => e.defId === 'crab')?.isBoss).toBe(false);
  });
});

describe('World — lilypad (platform stacking)', () => {
  const lily: DefenderDef = { id: 'lily', name: 'Lily Pad', cost: 25, maxHp: 80, habitat: Habitat.Water, role: 'platform' };
  // A permanently-flooded cell at (0,2) via a Pool modifier; the rest stays dry.
  function lilyScenario(over: Partial<ScenarioContent> = {}): ScenarioContent {
    return makeScenario({
      grid: { rows: 1, cols: 9, modifiers: [{ row: 0, col: 2, modifier: CellModifier.Pool }] },
      defenders: [oyster, harpoon, netter, lily],
      ...over,
    });
  }

  it('a Land defender on a flooded cell is inert; a lilypad lets it ride ACTIVE', () => {
    // Direct placement onto water → occupant, but inactive after a step.
    const a = new World(lilyScenario());
    expect(a.tryPlaceDefender('oyster', 0, 2).ok).toBe(true);
    a.step(16);
    expect([...a.defenders.values()][0]?.active).toBe(false);

    // Lilypad first, then the oyster rides it → passenger, active despite the water.
    const b = new World(lilyScenario());
    const lp = b.tryPlaceDefender('lily', 0, 2);
    const ride = b.tryPlaceDefender('oyster', 0, 2);
    expect(lp.ok && ride.ok).toBe(true);
    expect(b.defenders.size).toBe(2); // platform + rider both live
    const cell = b.grid.get(0, 2);
    expect(cell?.occupantId).toBe(lp.ok ? lp.id : -1);
    expect(cell?.passengerId).toBe(ride.ok ? ride.id : -1);
    const rider = ride.ok ? b.defenders.get(ride.id) : undefined;
    expect(rider?.onPlatform).toBe(true);
    b.step(16);
    expect(rider?.active).toBe(true);
  });

  it('rejects a 2nd lilypad on a lilypad, and a 3rd unit once a rider is aboard', () => {
    const w = new World(lilyScenario());
    w.tryPlaceDefender('lily', 0, 2);
    expect(w.tryPlaceDefender('lily', 0, 2)).toEqual({ ok: false, reason: 'occupied' });
    expect(w.tryPlaceDefender('oyster', 0, 2).ok).toBe(true); // rider seated
    expect(w.tryPlaceDefender('harpoon', 0, 2)).toEqual({ ok: false, reason: 'occupied' });
  });

  it('an enemy eats the rider first, leaving the lilypad behind', () => {
    const w = new World(lilyScenario({ enemies: [crab] }));
    const lp = w.tryPlaceDefender('lily', 0, 2);
    const ride = w.tryPlaceDefender('oyster', 0, 2);
    w.spawnEnemy('crab', 0, 2); // sits on the cell and chews (10 dmg / 500ms)
    for (let t = 0; t < 6000; t += 16) w.step(16); // long enough to kill the 100hp rider, not the 80hp pad
    const cell = w.grid.get(0, 2);
    expect(ride.ok ? w.defenders.has(ride.id) : true).toBe(false); // rider eaten
    expect(cell?.passengerId).toBe(null);
    expect(cell?.occupantId).toBe(lp.ok ? lp.id : -1); // lilypad survives
  });
});

describe('World — flying enemies + anti-air', () => {
  const flier: EnemyDef = { id: 'flier', name: 'Flier', maxHp: 500, speed: 0.5, attackDamage: 10, attackIntervalMs: 1000, bounty: 20, flying: true };
  const airgun: DefenderDef = {
    id: 'airgun',
    name: 'Air Gun',
    cost: 50,
    maxHp: 100,
    habitat: Habitat.Land,
    role: 'shooter',
    targetMode: 'air',
    fireIntervalMs: 200,
    projectileSpeed: 6,
    projectileDamage: 100,
  };

  it('a flier flies OVER a ground defender without chewing it', () => {
    const w = new World(makeScenario({ defenders: [oyster, harpoon, netter], enemies: [crab, flier] }));
    w.tryPlaceDefender('oyster', 0, 2); // a wall mid-lane
    const wall = [...w.defenders.values()][0];
    w.spawnEnemy('flier', 0, 3);
    run(w, 3500); // marches left at 0.5/s → ~x 1.25, crossing the wall's col untouched
    const f = [...w.enemies.values()].find((e) => e.defId === 'flier');
    expect(wall?.hp).toBe(oyster.maxHp); // never chewed — the flier passed over
    expect(f?.x).toBeLessThan(2); // moved PAST the wall at col 2 (no melee stop)
  });

  it('a ground shooter cannot hit a flier; an anti-air shooter can', () => {
    // Ground harpoon vs a flier: never fires (no ground target), flier untouched.
    const a = new World(makeScenario({ defenders: [harpoon, oyster], enemies: [flier] }));
    a.tryPlaceDefender('harpoon', 0, 0);
    a.spawnEnemy('flier', 0, 5);
    run(a, 1000);
    expect([...a.enemies.values()].find((e) => e.defId === 'flier')?.hp).toBe(500);

    // Anti-air gun vs the same flier: fires + the shot connects → damage.
    const b = new World(makeScenario({ defenders: [airgun, oyster], enemies: [flier] }));
    b.tryPlaceDefender('airgun', 0, 0);
    b.spawnEnemy('flier', 0, 5);
    run(b, 1500);
    expect([...b.enemies.values()].find((e) => e.defId === 'flier')?.hp).toBeLessThan(500);
  });
});

describe('World — jumping enemies', () => {
  const vaulter: EnemyDef = { id: 'vaulter', name: 'Vaulter', maxHp: 80, speed: 0.5, attackDamage: 10, attackIntervalMs: 500, bounty: 20, jumpy: true };

  it('vaults the FIRST blocking defender once (no chew), landing past it', () => {
    const w = new World(makeScenario({ defenders: [oyster, harpoon, netter], enemies: [crab, vaulter] }));
    w.tryPlaceDefender('oyster', 0, 3); // a wall at col 3
    const wall = [...w.defenders.values()][0];
    w.spawnEnemy('vaulter', 0, 4); // spawns just seaward of the wall
    run(w, 500);
    const v = [...w.enemies.values()].find((e) => e.defId === 'vaulter');
    expect(wall?.hp).toBe(oyster.maxHp); // never chewed — it leapt over
    expect(v?.hasJumped).toBe(true);
    expect(v?.x).toBeLessThan(3); // landed a cell closer than the wall at col 3
  });
});

describe('World — endless (storm tracking)', () => {
  it('tracks currentStorm from spawned storms and never wins while spawns remain', () => {
    const wave = {
      id: 'endless',
      spawns: [
        { atMs: 0, enemyId: 'crab', row: 0, storm: 1 },
        { atMs: 1000, enemyId: 'crab', row: 0, storm: 2 },
        { atMs: 9_000_000, enemyId: 'crab', row: 0, storm: 3 }, // far future → always pending
      ],
    };
    const w = new World(makeScenario({ endless: true, wave, mowersPerRow: 9 }));
    expect(w.endless).toBe(true);
    expect(w.currentStorm).toBe(0);
    run(w, 1100); // spawn storms 1 + 2
    expect(w.currentStorm).toBe(2);
    // Storm 3 is still pending, so the gauntlet can't be "won" even if 1 & 2 clear.
    expect(w.status).toBe('playing');
  });

  it('a fixed level is not endless and never sets a storm', () => {
    const w = new World(makeScenario());
    expect(w.endless).toBe(false);
    w.spawnEnemy('crab', 0, 5);
    run(w, 100);
    expect(w.currentStorm).toBe(0);
  });
});

describe('World — deck filter', () => {
  it('A: restricts placement to deck members and never spends on a non-deck pick', () => {
    const world = new World(makeScenario({ deckDefenderIds: ['harpoon'] }));

    // The deck subset drives the palette, in config authoring order.
    expect(world.paletteDefs.map((d) => d.id)).toEqual(['harpoon']);

    // A deck member places and decrements pearls.
    expect(world.tryPlaceDefender('harpoon', 0, 0).ok).toBe(true);
    expect(world.economy.pearls).toBe(950);

    // netter is in `defenders` but not the deck: rejected, economy + board untouched.
    const pearlsBefore = world.economy.pearls;
    const defendersBefore = world.defenders.size;
    expect(world.tryPlaceDefender('netter', 0, 1)).toEqual({ ok: false, reason: 'notInDeck' });
    expect(world.economy.pearls).toBe(pearlsBefore);
    expect(world.defenders.size).toBe(defendersBefore);
  });

  it('B: an unknown id stays unknownDefender (the deck check does not shadow it)', () => {
    const world = new World(makeScenario({ deckDefenderIds: ['harpoon'] }));
    expect(world.tryPlaceDefender('nope', 0, 2)).toEqual({ ok: false, reason: 'unknownDefender' });
  });

  it('C: with no deck, the full roster places and paletteDefs returns everything', () => {
    const world = new World(makeScenario());

    expect(world.paletteDefs.map((d) => d.id)).toEqual(['oyster', 'harpoon', 'netter']);
    expect(world.tryPlaceDefender('oyster', 0, 0).ok).toBe(true);
    expect(world.tryPlaceDefender('harpoon', 0, 1).ok).toBe(true);
    expect(world.tryPlaceDefender('netter', 0, 2).ok).toBe(true);
  });
});

describe('World — economy', () => {
  it('a land producer drops collectible pearls on dry land', () => {
    // A far-future spawn keeps the wave unfinished (an empty wave wins instantly).
    const world = new World(
      makeScenario({ wave: { id: 'w', spawns: [{ atMs: 60_000, enemyId: 'crab', row: 0 }] } }),
    );
    world.tryPlaceDefender('oyster', 0, 0);
    const afterPlace = world.economy.pearls;

    run(world, 1100); // past one produce interval
    expect(world.pearlDrops.size).toBeGreaterThan(0);

    const dropId = [...world.pearlDrops.keys()][0]!;
    expect(world.collectPearl(dropId)).toBe(true);
    expect(world.economy.pearls).toBe(afterPlace + 25);
  });
});

describe('World — combat', () => {
  it('a harpooner kills a crab, credits bounty, and wins the wave', () => {
    const world = new World(
      makeScenario({ wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0 }] } }),
    );
    world.tryPlaceDefender('harpoon', 0, 0);
    const afterPlace = world.economy.pearls;

    run(world, 4000);

    expect(world.enemies.size).toBe(0);
    expect(world.status).toBe('won');
    expect(world.economy.pearls).toBe(afterPlace + crab.bounty);

    const events = world.events.drain();
    expect(events.some((e) => e.type === 'gameOver' && e.won)).toBe(true);
  });

  it('an enemy chews a blocking defender, then reaches the lighthouse', () => {
    // mowersPerRow:0 so the breach actually loses (the default 1 mower would
    // wipe the lane and keep playing — that path is covered in enemySystem.test.ts).
    const world = new World(
      makeScenario({
        mowersPerRow: 0,
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0 }] },
      }),
    );
    world.tryPlaceDefender('oyster', 0, 4); // an unarmed wall mid-lane

    run(world, 20000);

    expect(world.defenders.size).toBe(0); // the wall was eaten
    expect(world.status).toBe('lost');
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'gameOver' && !e.won)).toBe(true);
  });
});

describe('World — snare', () => {
  it('a netter slows enemies where its cell is flooded', () => {
    const world = new World(
      makeScenario({
        grid: { rows: 1, cols: 9, modifiers: [{ row: 0, col: 4, modifier: CellModifier.Pool }] },
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0 }] },
      }),
    );
    world.tryPlaceDefender('netter', 0, 4); // Water habitat, active on the Pool cell

    run(world, 1000);

    const enemy = [...world.enemies.values()][0]!;
    expect(enemy.slowMultiplier).toBeLessThan(1);
    expect(enemy.slowRemainingMs).toBeGreaterThan(0);
  });
});

describe('World — sky-drop entry', () => {
  it('places a sky-dropped enemy at its column, then it marches to the lighthouse', () => {
    const world = new World(
      makeScenario({
        // mowersPerRow:0 so the march-to-lighthouse still loses (default 1 mower
        // would wipe instead; the wipe path is covered in enemySystem.test.ts).
        mowersPerRow: 0,
        grid: { rows: 1, cols: 9 },
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0, skyDropCol: 3 }] },
      }),
    );

    // After the first step the spawn has fired (runWave is last in the tick) but
    // the enemy has not yet moved: it materialised mid-board at col 3, NOT at the
    // sea edge (9). A spawn WITHOUT skyDropCol would be at world.grid.cols here.
    world.step(16);
    const enemy = [...world.enemies.values()][0]!;
    expect(enemy.x).toBe(3);

    // From there it marches normally toward the lighthouse and triggers a loss,
    // exactly like a sea-edge crab — movement only reads enemy.x.
    run(world, 20000);
    expect(world.status).toBe('lost');
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'gameOver' && !e.won)).toBe(true);
  });
});

describe('World — armor', () => {
  // A heavily-armored, stationary sponge: speed 0 so it sits in front of the
  // harpooner and soaks hits, letting us measure per-hit damage in isolation.
  const tortoise: EnemyDef = {
    id: 'tortoise',
    name: 'Tortoise',
    maxHp: 1000,
    speed: 0,
    attackDamage: 0,
    attackIntervalMs: 1000,
    bounty: 10,
    armor: 15,
  };

  it('A: armored hits subtract (projectileDamage - armor) per hit and emit enemyHit', () => {
    // Armored target: each harpoon hit (100 dmg) lands 100 - 15 = 85.
    const world = new World(
      makeScenario({
        enemies: [crab, tortoise],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'tortoise', row: 0 }] },
      }),
    );
    world.tryPlaceDefender('harpoon', 0, 0);

    // A window long enough for several projectiles to fly from col 0 out to the
    // stationary tortoise at the sea edge, but short of killing it (1000 hp).
    run(world, 3000);

    const enemy = [...world.enemies.values()][0]!;
    const taken = 1000 - enemy.hp;
    // Damage arrived in whole 85-chunks: positive and an exact multiple of 85.
    expect(taken).toBeGreaterThan(0);
    expect(taken % 85).toBe(0);

    // An enemyHit event fired for the armored target (drives the view hit-flash).
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'enemyHit' && e.id === enemy.id)).toBe(true);

    // Control: an armor-0 sponge over the SAME window loses strictly more (100/hit).
    const control: EnemyDef = { ...tortoise, id: 'control', armor: 0 };
    const controlWorld = new World(
      makeScenario({
        enemies: [crab, control],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'control', row: 0 }] },
      }),
    );
    controlWorld.tryPlaceDefender('harpoon', 0, 0);
    run(controlWorld, 3000);
    const controlEnemy = [...controlWorld.enemies.values()][0]!;
    const controlTaken = 1000 - controlEnemy.hp;
    expect(taken).toBeLessThan(controlTaken);
  });

  it('B: armor >= damage still chips exactly 1 per hit (never 0), enemy not immune', () => {
    // armor 999 vs 100 dmg => floored at 1 per hit. speed 1 so it marches while
    // being chipped, exercising the projectile pipeline over a long window.
    const sponge: EnemyDef = { ...tortoise, id: 'sponge', armor: 999, maxHp: 50, speed: 1 };
    const world = new World(
      makeScenario({
        enemies: [crab, sponge],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'sponge', row: 0 }] },
      }),
    );
    world.tryPlaceDefender('harpoon', 0, 0);

    // Step manually so we can watch hp between frames: every drop must be exactly 1
    // and the floored chip must never drive hp to 0/negative in a single hit (50hp
    // gives ample headroom for one-at-a-time damage). This is the core min-1 guard:
    // an armor >= damage enemy is chipped, not immune (delta is sometimes 1) and not
    // over-damaged (delta is never >1, and a single chip never reaches <= 0).
    let prevHp = 50;
    let observedAHit = false;
    for (let t = 0; t < 20000 && world.status === 'playing'; t += 16) {
      world.step(16);
      const e = [...world.enemies.values()][0];
      if (e) {
        const delta = prevHp - e.hp;
        expect(delta === 0 || delta === 1).toBe(true);
        if (delta === 1) {
          observedAHit = true;
          // A chip only floors hp to 0 on the FINAL hit; before that it stays > 0.
          expect(e.hp).toBeGreaterThanOrEqual(0);
        }
        prevHp = e.hp;
      }
    }

    // Chip hits actually happened: the projectile pipeline ran on a near-immune
    // target without erroring, and the enemy was consumed (it cannot survive
    // indefinitely — 1/hit eventually removes it), reaching a terminal state.
    expect(observedAHit).toBe(true);
    expect(world.status).not.toBe('playing');
    expect(world.enemies.size).toBe(0);

    // Projectiles still recycle after a fully-absorbed (net-1) hit — proves chip
    // hits don't leak the projectile pool.
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'projectileRecycled')).toBe(true);
  });

  it('C: a zero-armor crab dies exactly as before (regression guard)', () => {
    // Mirrors "a harpooner kills a crab" with the armor-aware damage site in place.
    const world = new World(
      makeScenario({ wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0 }] } }),
    );
    world.tryPlaceDefender('harpoon', 0, 0);
    const afterPlace = world.economy.pearls;

    run(world, 4000);

    expect(world.enemies.size).toBe(0);
    expect(world.status).toBe('won');
    expect(world.economy.pearls).toBe(afterPlace + crab.bounty);
  });
});

describe('World — aquatic enemy', () => {
  // A Diver only advances on Flooded cells; on Dry/out-of-bounds terrain it
  // stalls (but still melees a blocker). speed 1 matches the crab so the only
  // behavioural difference under test is the aquatic terrain gate.
  const diver: EnemyDef = {
    id: 'diver',
    name: 'Diver',
    maxHp: 100,
    speed: 1,
    attackDamage: 10,
    attackIntervalMs: 500,
    bounty: 20,
    aquatic: true,
  };

  it('A: stalls on a dry cell — never advances and the game keeps playing', () => {
    // Calm-dry tide (low == high == 9, as in makeScenario) keeps every column
    // Dry. Sky-drop the diver onto col 5 so it lands on a definite in-bounds dry
    // cell rather than the sea edge.
    const world = new World(
      makeScenario({
        enemies: [crab, diver],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'diver', row: 0, skyDropCol: 5 }] },
      }),
    );

    // One step fires the spawn (runWave is last in the tick); the diver
    // materialises at col 5 and has not yet had a chance to move.
    world.step(16);
    const enemy = [...world.enemies.values()][0]!;
    expect(enemy.x).toBe(5);

    // Over a long run on dry land it stays put and never reaches the lighthouse.
    run(world, 5000);
    expect(enemy.x).toBe(5);
    expect(world.status).toBe('playing');
  });

  it('B: advances on flooded terrain — marches like a normal enemy and loses for the sea', () => {
    // A fully-flooded tide: lowTideCol == highTideCol == 0 floods every IN-BOUNDS
    // column (boundary 0; a Tidal cell floods when col >= 0), so the aquatic gate
    // is open across the board. The bare sea edge (x === cols) is the one cell the
    // gate keeps shut — grid.get returns undefined there by design — so we sky-drop
    // the diver onto the seaward-most in-bounds flooded column (8). From there it
    // marches the full lane to the lighthouse exactly like a normal enemy.
    const world = new World(
      makeScenario({
        // mowersPerRow:0 so reaching the lighthouse still loses (default 1 mower
        // would wipe the lane; the wipe path is covered in enemySystem.test.ts).
        mowersPerRow: 0,
        tide: { lowTideCol: 0, highTideCol: 0, periodMs: 8000, phaseMs: 0, waveform: 'sine' },
        enemies: [crab, diver],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'diver', row: 0, skyDropCol: 8 }] },
      }),
    );

    run(world, 20000);
    expect(world.status).toBe('lost');
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'gameOver' && !e.won)).toBe(true);
  });

  it('C: no soft-lock — a stalled diver still chews a blocker in its cell', () => {
    // Calm-dry board: the diver cannot move. An oyster wall dropped into the same
    // cell (skyDropCol matches the wall col) is still eaten because melee runs
    // before the aquatic move-gate.
    const world = new World(
      makeScenario({
        enemies: [crab, diver],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'diver', row: 0, skyDropCol: 4 }] },
      }),
    );
    world.tryPlaceDefender('oyster', 0, 4);
    expect(world.defenders.size).toBe(1);

    run(world, 20000);
    expect(world.defenders.size).toBe(0); // the wall was chewed despite no movement
    expect(world.status).toBe('playing'); // diver still stuck on dry land, no loss
  });

  it('D: non-aquatic enemies are unaffected — a plain crab still marches and loses', () => {
    // The same calm-dry board that pins the diver lets an ordinary crab march to
    // the lighthouse, proving the gate is aquatic-only.
    const world = new World(
      makeScenario({
        // mowersPerRow:0 so the plain crab's march still loses (default 1 mower
        // would wipe the lane; the wipe path is covered in enemySystem.test.ts).
        mowersPerRow: 0,
        enemies: [crab, diver],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0 }] },
      }),
    );

    run(world, 20000);
    expect(world.status).toBe('lost');
  });
});

describe('World — explosive', () => {
  // A short fire interval keeps the test fast; the shot bursts on impact dealing
  // radial AoE around the lane target. projectileDamage == aoeDamage == 40 so the
  // direct-hit and splash victims all take the same measurable, non-lethal chunk
  // (crabs below carry plenty of hp). aoeLaneRadius 1 reaches the adjacent rows;
  // aoeRadius 1.2 (colspace) catches the same-column cluster but not the far crab.
  const depthcharge: DefenderDef = {
    id: 'depthcharge',
    name: 'Depth Charge',
    cost: 125,
    maxHp: 120,
    habitat: Habitat.Land,
    role: 'explosive',
    fireIntervalMs: 300,
    projectileSpeed: 7,
    projectileDamage: 40,
    aoeRadius: 1.2,
    aoeLaneRadius: 1,
    aoeDamage: 40,
  };
  // A tanky crab so neither the 40 direct hit nor the 40 splash kills it — we
  // assert hp DROPPED (hit) vs hp UNCHANGED (out of range), which needs survivors.
  const bigCrab: EnemyDef = { ...crab, id: 'crab', maxHp: 1000 };

  // Run frame-by-frame until exactly one shot has landed (projectiles return to 0
  // after having been > 0). Stopping at the recycle moment avoids a second shot
  // perturbing the per-enemy hp we assert on. Bounded so a bug can't hang the run.
  function runUntilShotLands(world: World): void {
    let sawProjectile = false;
    for (let t = 0; t < 5000; t += 16) {
      world.step(16);
      if (world.projectiles.size > 0) {
        sawProjectile = true;
      } else if (sawProjectile) {
        return; // a projectile existed and has now recycled — the shot landed
      }
    }
  }

  it('A: bursts on impact — direct lane hit + adjacent-lane splash, far crab spared, recycles', () => {
    // 3-row calm-dry board. Three crabs cluster at col 3 in rows 0/1/2 (sky-drop),
    // a 4th sits far seaward in row 1 (sea edge). The explosive in row 1 fires at
    // the near row-1 crab; the burst centred there splashes the rows 0/2 crabs in
    // the same column but cannot reach the far row-1 crab.
    const world = new World(
      makeScenario({
        grid: { rows: 3, cols: 9 },
        defenders: [depthcharge, harpoon],
        enemies: [bigCrab],
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0, skyDropCol: 3 },
            { atMs: 0, enemyId: 'crab', row: 1, skyDropCol: 3 },
            { atMs: 0, enemyId: 'crab', row: 2, skyDropCol: 3 },
            { atMs: 0, enemyId: 'crab', row: 1 }, // far seaward (emerges at the sea edge, x=9)
          ],
        },
      }),
    );
    world.tryPlaceDefender('depthcharge', 1, 0);

    // Snapshot which enemy is which BEFORE the shot (ids are stable once spawned).
    world.step(16); // fire the spawns (runWave is last in the tick)
    const byRowNearest = (row: number): Enemy =>
      [...world.enemies.values()]
        .filter((e) => e.row === row)
        .sort((a, b) => a.x - b.x)[0]!;
    const farCrab = [...world.enemies.values()]
      .filter((e) => e.row === 1)
      .sort((a, b) => b.x - a.x)[0]!; // largest x in row 1 == the far one
    const row0 = byRowNearest(0);
    const row1Near = byRowNearest(1); // smallest x in row 1 == the cluster crab
    const row2 = byRowNearest(2);
    expect(farCrab.id).not.toBe(row1Near.id); // sanity: distinct enemies

    runUntilShotLands(world);

    // Same-lane (row 1) target took the DIRECT hit.
    expect(row1Near.hp).toBeLessThan(row1Near.maxHp);
    // Adjacent lanes (rows 0 and 2) lost hp from the SPLASH.
    expect(row0.hp).toBeLessThan(row0.maxHp);
    expect(row2.hp).toBeLessThan(row2.maxHp);
    // The far row-1 crab is outside aoeRadius — completely untouched.
    expect(farCrab.hp).toBe(farCrab.maxHp);
    // The shot recycled: the pool is drained back to empty.
    expect(world.projectiles.size).toBe(0);

    // A view-only aoeBurst fired for the explosive impact: same lane (row 1),
    // carrying the shot's aoeRadius, centred at the impact x in the row-1 crab's
    // column (it took the direct hit, so the burst centre sits on its column).
    const events = world.events.drain();
    const bursts = events.filter((e) => e.type === 'aoeBurst');
    expect(bursts.length).toBeGreaterThan(0);
    const burst = bursts[0]!;
    expect(burst.row).toBe(1);
    expect(burst.radius).toBe(depthcharge.aoeRadius);
    // The burst is centred on the impact point — i.e. the x of the row-1 crab
    // that took the direct hit. runUntilShotLands stops the frame the shot
    // recycled, so row1Near.x still holds that impact-frame position.
    expect(burst.x).toBe(row1Near.x);
  });

  it('B: pooled-reset regression — a plain shooter shot has aoeRadius 0 after an explosive recycled', () => {
    // Phase 1: an explosive fires and recycles, returning an aoeRadius=1.2 object
    // to the projectile pool. Phase 2: a plain harpoon then fires; its projectile
    // is acquired from that same pool and MUST have aoeRadius reset to 0 (no stale
    // value leaking). row 2 stays empty so the harpoon's shot is the only live one.
    const world = new World(
      makeScenario({
        grid: { rows: 3, cols: 9 },
        defenders: [depthcharge, harpoon],
        enemies: [bigCrab],
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0, skyDropCol: 3 }, // explosive's target
            { atMs: 0, enemyId: 'crab', row: 2, skyDropCol: 6 }, // harpoon's target (far, survives)
          ],
        },
      }),
    );
    world.tryPlaceDefender('depthcharge', 0, 0); // row 0: explosive
    runUntilShotLands(world); // explosive shot lands + recycles -> pool now holds a dirty object
    expect(world.projectiles.size).toBe(0);

    world.tryPlaceDefender('harpoon', 2, 0); // row 2: plain shooter, fires next
    let shot: Projectile | undefined;
    for (let t = 0; t < 2000 && !shot; t += 16) {
      world.step(16);
      shot = [...world.projectiles.values()].find((p) => p.row === 2);
    }
    expect(shot).toBeDefined();
    // The freshly-acquired shot carries NO stale AoE from the recycled explosive.
    expect(shot!.aoeRadius).toBe(0);
    expect(shot!.aoeLaneRadius).toBe(0);
    expect(shot!.aoeDamage).toBe(0);
  });
});

describe('World — trap', () => {
  // A buried mine: Amphibious => always active so its fuse arms regardless of the
  // tide; armTimeMs 0 => armed the instant it's placed. It does not shoot/produce/
  // snare — it detonates when an enemy enters its own cell, then is consumed.
  const urchinmine: DefenderDef = {
    id: 'urchinmine',
    name: 'Urchin Mine',
    cost: 50,
    maxHp: 20,
    habitat: Habitat.Amphibious,
    role: 'trap',
    triggerDamage: 120,
    aoeRadius: 0,
    aoeLaneRadius: 0,
    armTimeMs: 0,
  };
  // maxHp 75 < the 120 trigger so a single crab dies outright on detonation.
  const trapCrab: EnemyDef = { ...crab, id: 'crab', maxHp: 75 };

  it('A: detonates when a crab enters its cell — kills it, self-consumes, reopens the lane', () => {
    // Single-row calm-dry board. One crab marches from the sea edge (x=9) toward
    // the lighthouse; the mine sits at col 3. The crab is never given a melee step
    // against the mine: runDefenders precedes runEnemies, so the frame the crab
    // occupies col 3 the mine fires first.
    const world = new World(
      makeScenario({
        defenders: [urchinmine],
        enemies: [trapCrab],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0 }] },
      }),
    );
    expect(world.tryPlaceDefender('urchinmine', 0, 3).ok).toBe(true);
    expect(world.grid.occupantAt(0, 3)).not.toBeNull();

    run(world, 8000); // ample time for the crab to walk the ~6 cols onto col 3

    // The crab took heavy/lethal damage and the mine is gone (consumed once).
    expect(world.enemies.size).toBe(0); // 120 >= 75 hp => killed outright
    expect(world.defenders.size).toBe(0); // the mine consumed itself
    expect(world.grid.occupantAt(0, 3)).toBeNull(); // grid occupant cleared => lane reopened

    // A defenderDied event fired for the consumed mine (drives the view removal).
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'defenderDied')).toBe(true);

    // A view-only aoeBurst fired for the detonation: the trap's row (0) and its
    // cell centre (col 3 + 0.5 == 3.5), with the 0.6 fallback radius (aoeRadius 0).
    const bursts = events.filter((e) => e.type === 'aoeBurst');
    expect(bursts.length).toBe(1);
    const burst = bursts[0]!;
    expect(burst.row).toBe(0);
    expect(burst.x).toBe(3.5);
    expect(burst.radius).toBe(0.6);
  });

  it('B: AoE variant splashes a cluster across lanes and detonates exactly once', () => {
    // aoeRadius 1.2 (colspace) + aoeLaneRadius 1 (adjacent rows). Three crabs are
    // sky-dropped onto col 3 in rows 0/1/2; the mine sits in the MIDDLE lane (1,3)
    // so its laneRadius-1 box reaches rows 0/1/2 (|row - 1| <= 1). When the row-1
    // crab enters the mine's cell the burst centred at (1, 3.5) catches all three
    // (each within 1.2 cols of x=3), so the cluster takes damage from one blast.
    const splashMine: DefenderDef = { ...urchinmine, aoeRadius: 1.2, aoeLaneRadius: 1 };
    // Tanky crabs so the splash damages without necessarily killing — we assert hp
    // DROPPED on all three, and that the mine fired only once (triggered guard).
    const tankCrab: EnemyDef = { ...crab, id: 'crab', maxHp: 1000 };
    const world = new World(
      makeScenario({
        grid: { rows: 3, cols: 9 },
        defenders: [splashMine],
        enemies: [tankCrab],
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0, skyDropCol: 3 },
            { atMs: 0, enemyId: 'crab', row: 1, skyDropCol: 3 },
            { atMs: 0, enemyId: 'crab', row: 2, skyDropCol: 3 },
          ],
        },
      }),
    );
    expect(world.tryPlaceDefender('urchinmine', 1, 3).ok).toBe(true);

    // First step fires the spawns (runWave is last); the crabs materialise at col 3.
    world.step(16);
    const enemies = [...world.enemies.values()];
    expect(enemies.length).toBe(3);
    const byRow = (r: number): Enemy => enemies.find((e) => e.row === r)!;
    const row0 = byRow(0);
    const row1 = byRow(1);
    const row2 = byRow(2);

    // Next step: runDefenders sees the row-1 crab in the mine's cell and detonates.
    world.step(16);

    // All three lanes took splash damage from the single blast.
    expect(row0.hp).toBeLessThan(row0.maxHp);
    expect(row1.hp).toBeLessThan(row1.maxHp);
    expect(row2.hp).toBeLessThan(row2.maxHp);
    // The mine fired exactly once and was consumed (the triggered latch + the
    // same-step removeDefender prevent any re-fire).
    expect(world.defenders.size).toBe(0);
    expect(world.grid.occupantAt(1, 3)).toBeNull();
    const events = world.events.drain();
    expect(events.filter((e) => e.type === 'defenderDied').length).toBe(1);
  });
});

describe('World — lobber', () => {
  // A mortar: on interval it lobs an arcing shot at the FURTHEST enemy in its lane
  // (within rangeCols) that IGNORES blockers and detonates with AoE at the recorded
  // landing point. projectileSpeed 40 makes the flight (<=~0.14s over <=5.5 cols)
  // SHORTER than the 200ms fire interval, so the pool returns to empty between shots
  // (lets runUntilLobLands observe a clean recycle). aoeRadius 1.5 generously covers
  // the small drift between fire-time and landing; aoeLaneRadius 1 reaches the
  // adjacent rows for the splash sub-test.
  const mortar: DefenderDef = {
    id: 'mortar',
    name: 'Mortar',
    cost: 175,
    maxHp: 100,
    habitat: Habitat.Land,
    role: 'lobber',
    fireIntervalMs: 200,
    projectileSpeed: 40,
    projectileDamage: 200,
    aoeRadius: 1.5,
    aoeLaneRadius: 1,
    rangeCols: 9,
  };
  // Tanky crabs (maxHp 1000) so a single 200-dmg lob damages without killing — we
  // assert hp DROPPED on the targets while a survivor proves the shot was non-lethal.
  const tankCrab: EnemyDef = { ...crab, id: 'crab', maxHp: 1000 };

  // Step frame-by-frame until exactly one lob has landed (projectiles return to 0
  // after having been > 0). With flight < interval there is a gap where the pool is
  // empty, so this returns the frame the first shot recycled — before a second lob
  // perturbs the per-enemy hp we assert on. Bounded so a bug can't hang the run.
  function runUntilLobLands(world: World): void {
    let sawProjectile = false;
    for (let t = 0; t < 5000; t += 16) {
      world.step(16);
      if (world.projectiles.size > 0) {
        sawProjectile = true;
      } else if (sawProjectile) {
        return; // a lob existed and has now recycled — it landed
      }
    }
  }

  it('A: arcs OVER a blocking wall to the crab behind it, splashes there, recycles, wall untouched', () => {
    // Single-row calm-dry board. A blocking oyster wall sits at col 2; a crab is
    // sky-dropped BEHIND it (seaward) at col 6, within the mortar's rangeCols. The
    // mortar at (0,0) lobs at the furthest lane enemy (the crab) and the shot flies
    // OVER the wall to detonate at the crab's recorded x — it never tests the wall
    // or any intervening enemy en route.
    const world = new World(
      makeScenario({
        defenders: [mortar, oyster],
        enemies: [tankCrab],
        wave: { id: 'w', spawns: [{ atMs: 0, enemyId: 'crab', row: 0, skyDropCol: 6 }] },
      }),
    );
    expect(world.tryPlaceDefender('mortar', 0, 0).ok).toBe(true);
    expect(world.tryPlaceDefender('oyster', 0, 2).ok).toBe(true); // the blocking wall

    runUntilLobLands(world);

    // The crab behind the wall took the lob's AoE — the shot ignored the wall.
    const enemy = [...world.enemies.values()][0]!;
    expect(enemy.hp).toBeLessThan(enemy.maxHp);

    // The wall is undamaged: the lob flew over it (it was never on the shot's path),
    // and the crab died/landed before ever marching onto the wall — so the oyster is
    // still present at full hp.
    const wall = [...world.defenders.values()].find((d) => d.def.id === 'oyster')!;
    expect(wall).toBeDefined();
    expect(wall.hp).toBe(oyster.maxHp);

    // The lob recycled: the pool is drained back to empty.
    expect(world.projectiles.size).toBe(0);

    // A view-only aoeBurst fired at the recorded landing point: same row (0), the
    // mortar's aoeRadius, centred SEAWARD of the wall (x > the wall column 2) — i.e.
    // it detonated where the crab was, not at the wall.
    const events = world.events.drain();
    const bursts = events.filter((e) => e.type === 'aoeBurst');
    expect(bursts.length).toBeGreaterThan(0);
    const burst = bursts[0]!;
    expect(burst.row).toBe(0);
    expect(burst.radius).toBe(mortar.aoeRadius);
    expect(burst.x).toBeGreaterThan(2); // landed behind the wall, near the crab
    expect(burst.x).toBeLessThanOrEqual(6); // never past the crab's drop column
  });

  it('B: splashes across adjacent lanes when aoeLaneRadius > 0', () => {
    // 3-row calm-dry board. Three tanky crabs are sky-dropped onto col 6 in rows
    // 0/1/2; the mortar sits in the MIDDLE lane (1,0). It lobs at the row-1 crab and
    // the burst (aoeLaneRadius 1) reaches rows 0/1/2 at the landing column, so all
    // three take damage from the single blast.
    const world = new World(
      makeScenario({
        grid: { rows: 3, cols: 9 },
        defenders: [mortar, oyster],
        enemies: [tankCrab],
        wave: {
          id: 'w',
          spawns: [
            { atMs: 0, enemyId: 'crab', row: 0, skyDropCol: 6 },
            { atMs: 0, enemyId: 'crab', row: 1, skyDropCol: 6 },
            { atMs: 0, enemyId: 'crab', row: 2, skyDropCol: 6 },
          ],
        },
      }),
    );
    expect(world.tryPlaceDefender('mortar', 1, 0).ok).toBe(true);

    // Snapshot the per-row crabs before the shot lands (ids are stable once spawned).
    world.step(16); // fire the spawns (runWave is last in the tick)
    const byRow = (r: number): Enemy => [...world.enemies.values()].find((e) => e.row === r)!;
    const row0 = byRow(0);
    const row1 = byRow(1);
    const row2 = byRow(2);

    runUntilLobLands(world);

    // All three lanes took splash damage from the single lob's blast.
    expect(row1.hp).toBeLessThan(row1.maxHp); // direct lane (the targeted crab)
    expect(row0.hp).toBeLessThan(row0.maxHp); // adjacent lane splash
    expect(row2.hp).toBeLessThan(row2.maxHp); // adjacent lane splash
    expect(world.projectiles.size).toBe(0); // the lob recycled
  });

  it('C: holds the timer (no wasted shot) when no enemy is in range', () => {
    // No enemies at all: the mortar must never fire (findFurthestEnemyInLane returns
    // undefined), so the projectile pool stays empty over a long window. A far-future
    // spawn keeps the wave unfinished so the run does not win out from under us.
    const world = new World(
      makeScenario({
        defenders: [mortar, oyster],
        enemies: [tankCrab],
        wave: { id: 'w', spawns: [{ atMs: 60_000, enemyId: 'crab', row: 0 }] },
      }),
    );
    expect(world.tryPlaceDefender('mortar', 0, 0).ok).toBe(true);

    run(world, 3000);
    expect(world.projectiles.size).toBe(0);
    const events = world.events.drain();
    expect(events.some((e) => e.type === 'projectileFired')).toBe(false);
  });
});

describe('World — determinism', () => {
  it('produces an identical end state from identical inputs', () => {
    const spawns = [
      { atMs: 0, enemyId: 'crab', row: 0 },
      { atMs: 500, enemyId: 'crab', row: 0 },
    ];
    const build = (): World => {
      const world = new World(makeScenario({ wave: { id: 'w', spawns } }));
      world.tryPlaceDefender('harpoon', 0, 0);
      return world;
    };

    const a = build();
    const b = build();
    run(a, 6000);
    run(b, 6000);

    expect(a.status).toBe('won');
    expect(b.status).toBe(a.status);
    expect(b.economy.pearls).toBe(a.economy.pearls);
    expect(b.clockMs).toBe(a.clockMs);
  });
});
