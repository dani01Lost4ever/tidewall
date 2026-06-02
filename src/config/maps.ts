/**
 * Campaign MAP table (pure data) — the 100-level campaign is 5 themed maps of 20
 * levels each. This module owns the per-map identity (name/theme/mechanic), roster,
 * level-local unlock schedule, boss encounters (every 10th level), and the
 * difficulty-ramp knobs. `levels.ts` reads this to GENERATE each level; the view
 * reads `theme` to skin the board. No logic beyond pure index math (`resolveLevel`).
 *
 * Determinism: this file touches no clock/DOM/RNG — it's plain data + arithmetic.
 *
 * THIS PASS ships Map 1 (Coastal Shallows) fully; Maps 2-5 carry real
 * identity/theme metadata but are `comingSoon` (locked in the campaign UI) until
 * their signature mechanics land. Their roster/curve are placeholders for now.
 */

export type ThemeId = 'coastal' | 'tidepools' | 'storm' | 'cliffs' | 'deep';
export type MechanicId = 'tide' | 'lilypad' | 'flying' | 'jumping' | 'capstone';

/** A boss level's shape. 'giant' = one high-HP boss (healthbar shown) + light
 *  support; 'swarm' = a dense rush of many frail enemies (no single boss). */
export interface BossEncounter {
  readonly kind: 'giant' | 'swarm';
  readonly bossEnemyId?: string; // for 'giant' (e.g. 'boss')
  readonly banner: string;
}

/** Per-map difficulty ramp, interpolated across the map's 20 local levels (1..20).
 *  `mix` are peak NON-crab enemy ratios reached at local 20 (gated by unlocks);
 *  crabs fill the remainder. Mirrors the knobs the old global curve interpolated. */
export interface MapCurve {
  readonly tidePeriodStartMs: number;
  readonly tidePeriodEndMs: number;
  readonly highTideColStart: number;
  readonly highTideColEnd: number;
  readonly spawnCountStart: number;
  readonly spawnCountEnd: number;
  readonly pearlMultStart: number;
  readonly pearlMultEnd: number;
  readonly rockCountEnd: number;
  readonly poolCountEnd: number;
  readonly mix: Readonly<Record<string, number>>; // enemyId -> peak ratio at local 20
}

/** Ids that FIRST become available at a given LOCAL level within a map. */
export interface MapUnlockRow {
  readonly enemies?: readonly string[];
  readonly defenders?: readonly string[];
}

export interface MapConfig {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly theme: ThemeId;
  readonly mechanic: MechanicId;
  readonly comingSoon?: boolean; // locked in the campaign UI until its mechanic ships
  /** Enemy ids that can appear in this map's generated waves (gated by `unlocks`). */
  readonly enemies: readonly string[];
  /** Local level (1..20) -> ids unlocked at that level (defenders accumulate across
   *  maps; enemies gate this map's wave generator). */
  readonly unlocks: Readonly<Record<number, MapUnlockRow>>;
  /** Local level (10, 20) -> boss encounter. */
  readonly bosses: Readonly<Record<number, BossEncounter>>;
  readonly curve: MapCurve;
  /** Rows that are PERMANENT water (every cell forced Flooded via Pool) — the
   *  lilypad map's signature. Land defenders need a lilypad to function here. */
  readonly waterRows?: readonly number[];
}

export const LEVELS_PER_MAP = 20;

// ---- Map 1: Coastal Shallows (the tide) — FULLY BUILT this pass ---------------
const COASTAL: MapConfig = {
  id: 'coastal',
  name: 'Coastal Shallows',
  blurb: 'learn the tide · a gentle shore',
  theme: 'coastal',
  mechanic: 'tide',
  enemies: ['crab', 'scuttler', 'brute', 'tortoise', 'diver', 'swarm', 'boss'],
  // Defenders accumulate; enemies gate the generator. swarm/boss are spawned by the
  // boss encounters directly, so they need no unlock row.
  unlocks: {
    1: { enemies: ['crab'], defenders: ['oyster', 'slinger'] },
    2: { defenders: ['harpooner'] },
    3: { enemies: ['scuttler'], defenders: ['netter'] },
    4: { defenders: ['bulwark'] },
    5: { defenders: ['anemone'] },
    6: { defenders: ['spearguard'] },
    7: { enemies: ['brute'] },
    9: { enemies: ['tortoise'], defenders: ['reefguardian'] },
    11: { defenders: ['mortar'] },
    13: { enemies: ['diver'], defenders: ['depthcharge'] },
    15: { defenders: ['sporecloud'] },
    16: { defenders: ['fortress'] },
    18: { defenders: ['siphon'] },
  },
  bosses: {
    10: { kind: 'swarm', banner: 'THE CRAB TIDE' },
    20: { kind: 'giant', bossEnemyId: 'boss', banner: 'THE GIANT CRAB' },
  },
  curve: {
    tidePeriodStartMs: 60_000,
    tidePeriodEndMs: 50_000,
    highTideColStart: 6,
    highTideColEnd: 5,
    spawnCountStart: 6,
    spawnCountEnd: 18,
    pearlMultStart: 1.0,
    pearlMultEnd: 1.15,
    rockCountEnd: 2,
    poolCountEnd: 2,
    mix: { scuttler: 0.28, brute: 0.22, tortoise: 0.14, diver: 0.12 },
  },
};

// ---- Maps 2-5 -----------------------------------------------------------------
const TIDE_POOLS: MapConfig = {
  id: 'tidepools',
  name: 'Tide Pools',
  blurb: 'permanent water rows · ride a lilypad',
  theme: 'tidepools',
  mechanic: 'lilypad',
  // Rows 1 & 3 are PERMANENT water: only Water/Amphibious defenders work there, OR
  // drop a Lily Pad and ride a land defender on top.
  waterRows: [1, 3],
  enemies: ['crab', 'scuttler', 'brute', 'tortoise', 'diver', 'swarm', 'boss'],
  // Defenders ACCUMULATE — the player keeps Map 1's full toolkit; Map 2 ADDS the
  // lilypad (its signature). Enemy unlocks (current-map, local-gated) lean aquatic:
  // the diver shines on the permanent-water rows.
  unlocks: {
    1: { enemies: ['crab'], defenders: ['lilypad'] },
    2: { enemies: ['diver'] },
    4: { enemies: ['scuttler'] },
    7: { enemies: ['brute'] },
    13: { enemies: ['tortoise'] },
  },
  bosses: {
    10: { kind: 'swarm', banner: 'THE TIDE SURGE' },
    20: { kind: 'giant', bossEnemyId: 'boss', banner: 'THE KRAKEN' },
  },
  curve: {
    tidePeriodStartMs: 56_000,
    tidePeriodEndMs: 46_000,
    highTideColStart: 6,
    highTideColEnd: 4, // deeper floods than coastal — the off-water rows submerge more
    spawnCountStart: 8,
    spawnCountEnd: 20,
    pearlMultStart: 1.05,
    pearlMultEnd: 1.2,
    rockCountEnd: 0, // terrain comes from the water rows, not scattered mods
    poolCountEnd: 0,
    mix: { diver: 0.3, scuttler: 0.22, brute: 0.18, tortoise: 0.1 },
  },
};
const STORM_COAST: MapConfig = {
  id: 'storm',
  name: 'Storm Coast',
  blurb: 'flying foes · bring anti-air',
  theme: 'storm',
  mechanic: 'flying',
  enemies: ['crab', 'scuttler', 'brute', 'gull', 'stormray', 'swarm', 'boss'],
  // Defenders accumulate (Maps 1-2 toolkit kept); Map 3 ADDS the skylance anti-air
  // turret — the only way to hit fliers, which sail over every ground shooter.
  unlocks: {
    1: { enemies: ['crab'], defenders: ['skylance'] },
    2: { enemies: ['gull'] }, // the basic flier early — teaches "you need anti-air"
    4: { enemies: ['scuttler'] },
    7: { enemies: ['brute'] },
    12: { enemies: ['stormray'] }, // the heavy flier
  },
  bosses: {
    10: { kind: 'swarm', banner: 'THE FLOCK' },
    20: { kind: 'giant', bossEnemyId: 'boss', banner: 'THE STORM ROC' },
  },
  curve: {
    tidePeriodStartMs: 54_000,
    tidePeriodEndMs: 46_000,
    highTideColStart: 6,
    highTideColEnd: 5,
    spawnCountStart: 9,
    spawnCountEnd: 22,
    pearlMultStart: 1.1,
    pearlMultEnd: 1.25,
    rockCountEnd: 1,
    poolCountEnd: 1,
    mix: { gull: 0.25, scuttler: 0.2, brute: 0.18, stormray: 0.12 },
  },
};
const ROCKY_CLIFFS: MapConfig = {
  id: 'cliffs',
  name: 'Rocky Cliffs',
  blurb: 'vaulters leap your walls · sprinters race',
  theme: 'cliffs',
  mechanic: 'jumping',
  enemies: ['crab', 'scuttler', 'brute', 'vaulter', 'sprinter', 'swarm', 'boss'],
  unlocks: {
    1: { enemies: ['crab'] },
    2: { enemies: ['vaulter'] }, // teach the vault early
    4: { enemies: ['scuttler'] },
    6: { enemies: ['sprinter'] },
    8: { enemies: ['brute'] },
  },
  bosses: {
    10: { kind: 'swarm', banner: 'THE STAMPEDE' },
    20: { kind: 'giant', bossEnemyId: 'boss', banner: 'THE CLIFF TITAN' },
  },
  curve: {
    tidePeriodStartMs: 52_000,
    tidePeriodEndMs: 46_000,
    highTideColStart: 6,
    highTideColEnd: 5,
    spawnCountStart: 10,
    spawnCountEnd: 24,
    pearlMultStart: 1.1,
    pearlMultEnd: 1.25,
    rockCountEnd: 2,
    poolCountEnd: 1,
    mix: { vaulter: 0.22, sprinter: 0.2, brute: 0.18, scuttler: 0.14 },
  },
};
const THE_DEEP: MapConfig = {
  id: 'deep',
  name: 'The Deep',
  blurb: 'every trial at once · the final tide',
  theme: 'deep',
  mechanic: 'capstone',
  // A central water row forces lilypads/water units; the roster mixes water, air,
  // jumpers and sprinters — the capstone needs the whole toolkit.
  waterRows: [2],
  enemies: ['crab', 'scuttler', 'brute', 'tortoise', 'diver', 'gull', 'stormray', 'vaulter', 'sprinter', 'swarm', 'boss', 'leviathan'],
  unlocks: {
    1: { enemies: ['crab', 'diver'] },
    2: { enemies: ['gull'] },
    3: { enemies: ['vaulter'] },
    4: { enemies: ['scuttler'] },
    6: { enemies: ['brute', 'sprinter'] },
    8: { enemies: ['tortoise'] },
    11: { enemies: ['stormray'] },
  },
  bosses: {
    10: { kind: 'swarm', banner: 'THE ABYSSAL SWARM' },
    20: { kind: 'giant', bossEnemyId: 'leviathan', banner: 'THE LEVIATHAN' }, // the final boss
  },
  curve: {
    tidePeriodStartMs: 50_000,
    tidePeriodEndMs: 46_000,
    highTideColStart: 6,
    highTideColEnd: 4,
    spawnCountStart: 12,
    spawnCountEnd: 28,
    pearlMultStart: 1.15,
    pearlMultEnd: 1.25,
    rockCountEnd: 0,
    poolCountEnd: 0,
    mix: { diver: 0.15, gull: 0.15, vaulter: 0.15, brute: 0.13, stormray: 0.1, scuttler: 0.12 },
  },
};

/** The 5-map campaign, in order. Index = map index (0..4); global level (1..100)
 *  maps to (mapIndex*20 + localLevel). */
export const MAPS: readonly MapConfig[] = [COASTAL, TIDE_POOLS, STORM_COAST, ROCKY_CLIFFS, THE_DEEP];

/** Total campaign levels (re-exported by levels.ts for existing importers). */
export const CAMPAIGN_LEVELS = MAPS.length * LEVELS_PER_MAP; // 100

function clampInt(v: number, lo: number, hi: number): number {
  const n = Math.trunc(v);
  return n < lo ? lo : n > hi ? hi : n;
}

/** Resolve a global level (1..100, clamped) to its map + local level (1..20). */
export function resolveLevel(globalN: number): { mapIndex: number; localLevel: number; map: MapConfig } {
  const clamped = clampInt(globalN, 1, CAMPAIGN_LEVELS);
  const mapIndex = Math.floor((clamped - 1) / LEVELS_PER_MAP);
  const localLevel = ((clamped - 1) % LEVELS_PER_MAP) + 1;
  const map = MAPS[mapIndex];
  if (map === undefined) {
    // Unreachable: mapIndex is in [0, MAPS.length-1] by construction. Guard keeps
    // the return type non-undefined under noUncheckedIndexedAccess.
    throw new Error(`resolveLevel: no map at index ${String(mapIndex)}`);
  }
  return { mapIndex, localLevel, map };
}

/** Is `mapIndex` reachable given the highest cleared global level? Map 0 is always
 *  open; a later map opens once the previous map's FINAL level is cleared. Coming-
 *  soon maps are never reachable yet. */
export function mapUnlocked(mapIndex: number, highestCleared: number): boolean {
  const map = MAPS[mapIndex];
  if (map === undefined || map.comingSoon === true) {
    return false;
  }
  if (mapIndex === 0) {
    return true;
  }
  return highestCleared >= mapIndex * LEVELS_PER_MAP; // cleared the previous map's last level
}
