/**
 * PURE, deterministic CAMPAIGN GENERATOR — now MAP-DRIVEN (see config/maps.ts).
 *
 * The 100-level campaign is 5 themed maps of 20 levels each. This module turns a
 * GLOBAL level (1..100) into a deterministic `CampaignBundle` by reading the
 * resolved map's difficulty `curve`, local unlock schedule, and boss encounters
 * (every 10th LOCAL level). It lives in src/config (not src/core), so it may
 * import core + config freely — but it stays fully deterministic: no Phaser/DOM,
 * no wall clock (no Date.now), no Math.random — all randomness flows through the
 * seeded `createRng`, so generation is byte-for-byte reproducible.
 */

import { createRng } from '../core/rng';
import { CellModifier } from '../core/types';
import type { TideConfig } from '../core/tide/TideSystem';
import type { WaveDef, SpawnEvent } from '../core/content';
import type { CellModifierOverride } from '../core/grid/Grid';
import { BOARD_ROWS, BOARD_COLS, STARTING_PEARLS } from './game';
import {
  CAMPAIGN_LEVELS,
  LEVELS_PER_MAP,
  MAPS,
  resolveLevel,
  type BossEncounter,
  type MapConfig,
  type MapCurve,
} from './maps';

export { CAMPAIGN_LEVELS } from './maps';

/** Fixed 32-bit master seed. XORed with a per-(global-)level constant. */
export const CAMPAIGN_SEED = 0x7d3a91;

/** A campaign level is just its 1-based global ordinal (1..100). */
export type CampaignLevel = number;

/** A generated level bundle — structurally identical to scenario.ts's private
 *  LevelBundle, so a numeric campaign level funnels straight into a fresh World. */
export interface CampaignBundle {
  readonly tide: TideConfig;
  readonly modifiers?: readonly CellModifierOverride[];
  readonly wave: WaveDef;
  readonly startingPearls: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Interpolated scalar difficulty knobs for a LOCAL level (1..20) in a map. */
interface CurveSample {
  readonly highTideCol: number;
  readonly tidePeriodMs: number;
  readonly spawnCount: number;
  readonly pearlMultiplier: number;
  readonly rockCount: number;
  readonly poolCount: number;
}

/** Sample a map's smooth difficulty curve at a LOCAL level (1..20). */
function sampleCurve(curve: MapCurve, localLevel: number): CurveSample {
  const t = (clamp(Math.round(localLevel), 1, LEVELS_PER_MAP) - 1) / (LEVELS_PER_MAP - 1);
  return {
    tidePeriodMs: Math.round(lerp(curve.tidePeriodStartMs, curve.tidePeriodEndMs, t) / 1000) * 1000,
    highTideCol: Math.round(lerp(curve.highTideColStart, curve.highTideColEnd, t)),
    spawnCount: Math.round(lerp(curve.spawnCountStart, curve.spawnCountEnd, t)),
    pearlMultiplier: lerp(curve.pearlMultStart, curve.pearlMultEnd, t),
    rockCount: Math.round(lerp(0, curve.rockCountEnd, t)),
    poolCount: Math.round(lerp(0, curve.poolCountEnd, t)),
  };
}

/** Accumulate a map's local unlock rows (1..maxLocal) for one field, in order. */
function accumulateMap(map: MapConfig, maxLocal: number, field: 'enemies' | 'defenders', out: string[], seen: Set<string>): void {
  for (let lv = 1; lv <= maxLocal; lv += 1) {
    for (const id of map.unlocks[lv]?.[field] ?? []) {
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
}

/**
 * Defender ids available at a GLOBAL level — ACCUMULATED across every prior map
 * (all 20 locals) plus the current map up to its local level. You keep every
 * defender you've unlocked as the campaign progresses (drives the deck roster).
 */
export function unlockedDefenders(globalN: number): readonly string[] {
  const { mapIndex, localLevel } = resolveLevel(globalN);
  const out: string[] = [];
  const seen = new Set<string>();
  for (let mi = 0; mi <= mapIndex; mi += 1) {
    const map = MAPS[mi];
    if (!map) continue;
    accumulateMap(map, mi < mapIndex ? LEVELS_PER_MAP : localLevel, 'defenders', out, seen);
  }
  return out;
}

/**
 * Enemy ids the wave generator may spawn at a GLOBAL level — the CURRENT map's
 * roster gated by its local unlock schedule (each map has its own enemy cast).
 * Boss encounters spawn their own enemies directly and aren't gated by this.
 */
export function unlockedEnemies(globalN: number): readonly string[] {
  const { localLevel, map } = resolveLevel(globalN);
  const out: string[] = [];
  const seen = new Set<string>();
  accumulateMap(map, localLevel, 'enemies', out, seen);
  return out;
}

/** Fisher-Yates shuffle in place using the seeded rng (the only type-order RNG). */
function shuffle(ids: string[], rng: ReturnType<typeof createRng>): void {
  for (let i = ids.length - 1; i >= 1; i -= 1) {
    const j = rng.int(i + 1);
    const a = ids[i];
    const b = ids[j];
    if (a === undefined || b === undefined) continue;
    ids[i] = b;
    ids[j] = a;
  }
}

/** Lay an array of enemy ids onto eased, jittered spawn events across the lanes. */
function layoutSpawns(ids: readonly string[], startMs: number, windowMs: number, rng: ReturnType<typeof createRng>): SpawnEvent[] {
  const n = ids.length;
  return ids.map((enemyId, k) => {
    const baseAt = n <= 1 ? startMs : Math.round(startMs + windowMs * (k / (n - 1)) ** 1.15);
    const atMs = baseAt + rng.int(600); // World re-sorts by atMs anyway
    const row = rng.int(BOARD_ROWS);
    return { atMs, enemyId, row };
  });
}

/** Normal (non-boss) wave: count-based composition from the map's mix ratios,
 *  gated by the current map's unlocked enemies; crabs fill the remainder. */
function buildNormalWave(globalN: number, c: CurveSample, mix: MapCurve['mix'], enemies: readonly string[], rng: ReturnType<typeof createRng>): WaveDef {
  const ids: string[] = [];
  let nonCrab = 0;
  for (const [enemyId, ratio] of Object.entries(mix)) {
    if (enemyId === 'crab' || !enemies.includes(enemyId)) continue;
    const count = Math.round(c.spawnCount * ratio);
    for (let i = 0; i < count; i += 1) ids.push(enemyId);
    nonCrab += count;
  }
  const nCrab = Math.max(0, c.spawnCount - nonCrab);
  for (let i = 0; i < nCrab; i += 1) ids.push('crab');
  shuffle(ids, rng);
  const windowMs = Math.round(lerp(70_000, 84_000, (c.spawnCount - 6) / 20));
  return { id: `campaign-${String(globalN)}`, spawns: layoutSpawns(ids, 5_000, windowMs, rng) };
}

/** Boss wave — SWARM: a dense rush of frail/fast enemies (≈1.6× a normal wave). */
function buildSwarmWave(globalN: number, c: CurveSample, enemies: readonly string[], rng: ReturnType<typeof createRng>): WaveDef {
  const pool = ['swarm', 'swarm', 'scuttler', 'crab'].filter((id) => enemies.includes(id) || id === 'swarm' || id === 'crab');
  const n = Math.round(c.spawnCount * 1.6) + 8;
  const ids: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const pick = pool[rng.int(pool.length)] ?? 'crab';
    ids.push(pick);
  }
  return { id: `campaign-${String(globalN)}-swarm`, spawns: layoutSpawns(ids, 4_000, 46_000, rng) };
}

/** Boss wave — GIANT: light support, then the high-HP boss mid-wave, then a tail. */
function buildGiantWave(globalN: number, encounter: BossEncounter, c: CurveSample, enemies: readonly string[], rng: ReturnType<typeof createRng>): WaveDef {
  // Support is the map's NORMAL enemies — never another boss (exclude both the
  // generic 'boss' id and this encounter's bossEnemyId, e.g. 'leviathan').
  const support = enemies.filter((id) => id !== 'boss' && id !== encounter.bossEnemyId);
  const pickSupport = (): string => support[rng.int(support.length)] ?? 'crab';
  const lead = Math.max(3, Math.round(c.spawnCount * 0.4));
  const tail = Math.max(2, Math.round(c.spawnCount * 0.3));
  const spawns: SpawnEvent[] = [];
  spawns.push(...layoutSpawns(Array.from({ length: lead }, pickSupport), 4_000, 24_000, rng));
  spawns.push({ atMs: 12_000, enemyId: encounter.bossEnemyId ?? 'boss', row: Math.floor(BOARD_ROWS / 2) });
  spawns.push(...layoutSpawns(Array.from({ length: tail }, pickSupport), 30_000, 30_000, rng));
  return { id: `campaign-${String(globalN)}-giant`, spawns };
}

/** Place `count` distinct cell-modifier overrides in [colLo, colHiExclusive). */
function placeModifiers(mods: CellModifierOverride[], used: Set<string>, count: number, colLo: number, colHiExclusive: number, modifier: CellModifier, rng: ReturnType<typeof createRng>): void {
  const span = colHiExclusive - colLo;
  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < 50) {
    attempts += 1;
    const row = rng.int(BOARD_ROWS);
    const col = colLo + rng.int(span);
    const key = String(row * BOARD_COLS + col);
    if (used.has(key)) continue;
    used.add(key);
    mods.push({ row, col, modifier });
    placed += 1;
  }
}

/**
 * Generate the deterministic bundle for a single GLOBAL campaign level (1..100).
 * A fresh rng is seeded PER level from the master seed, so each is reproducible in
 * isolation and independent of generation order. Boss locals (10, 20) build a boss
 * encounter wave; all others build a normal mix wave. Modifiers are placed AFTER
 * the wave (disjoint column ranges: rocks 0..4, pools 5..8) so wave order never
 * depends on modifier count and a Rock and Pool can never collide.
 */
export function generateLevel(globalN: number): CampaignBundle {
  const { localLevel, map } = resolveLevel(globalN);
  const c = sampleCurve(map.curve, localLevel);
  const enemies = unlockedEnemies(globalN);
  const rng = createRng((CAMPAIGN_SEED ^ (globalN * 0x9e3779b1)) >>> 0);

  const encounter = map.bosses[localLevel];
  const wave: WaveDef = encounter
    ? encounter.kind === 'giant'
      ? buildGiantWave(globalN, encounter, c, map.enemies, rng)
      : buildSwarmWave(globalN, c, map.enemies, rng)
    : buildNormalWave(globalN, c, map.curve.mix, enemies, rng);

  const mods: CellModifierOverride[] = [];
  const used = new Set<string>();
  // PERMANENT water rows (lilypad maps): force every cell in the row to Pool, and
  // reserve them so the scattered rock/pool placement below never breaks the row.
  for (const wr of map.waterRows ?? []) {
    for (let col = 0; col < BOARD_COLS; col += 1) {
      used.add(String(wr * BOARD_COLS + col));
      mods.push({ row: wr, col, modifier: CellModifier.Pool });
    }
  }
  placeModifiers(mods, used, c.rockCount, 0, 5, CellModifier.Rock, rng); // dry havens
  placeModifiers(mods, used, c.poolCount, 5, 9, CellModifier.Pool, rng); // flooded refuge

  const tide: TideConfig = {
    lowTideCol: BOARD_COLS,
    highTideCol: c.highTideCol,
    periodMs: c.tidePeriodMs,
    phaseMs: 0,
    waveform: 'sine',
  };
  const startingPearls = Math.round(STARTING_PEARLS * c.pearlMultiplier);

  return { tide, wave, startingPearls, ...(mods.length ? { modifiers: mods } : {}) };
}

/** Generate all campaign bundles. Index i corresponds to global level i+1. */
export function generateLevels(): readonly CampaignBundle[] {
  const out: CampaignBundle[] = [];
  for (let level = 1; level <= CAMPAIGN_LEVELS; level += 1) {
    out.push(generateLevel(level));
  }
  return out;
}
