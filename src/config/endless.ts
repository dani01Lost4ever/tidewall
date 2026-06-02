/**
 * PURE, deterministic ENDLESS-mode wave generator for the quick-play tides
 * (normal/reef/surge). Each mode is an effectively-endless gauntlet: enemies arrive
 * in escalating "storms" that grow in size, harden in mix, and come faster — you
 * survive as long as you can (lose when the lighthouse is breached). Lives in
 * src/config (not src/core); deterministic via the seeded `createRng` — no clock,
 * no Math.random — so a mode's wave is byte-for-byte reproducible.
 *
 * NO fliers: the fixed quick-play roster has no anti-air, so the pool is coastal
 * ground/aquatic enemies only (crab/scuttler/brute/diver/tortoise/swarm).
 */

import { createRng } from '../core/rng';
import type { WaveDef, SpawnEvent } from '../core/content';
import { BOARD_ROWS } from './game';

export type EndlessMode = 'normal' | 'reef' | 'surge';

/** Storms generated. Far beyond any realistic survival, so the wave never actually
 *  "runs out" in play — but clearing all of them is a legitimate (huge) victory. */
const STORMS = 60;

interface Ramp {
  readonly seed: number;
  readonly baseCount: number; // enemies in storm 1
  readonly growth: number; // extra enemies per storm
  readonly windowMs: number; // time a storm's spawns are spread over
  readonly gapStartMs: number; // breather after storm 1 (tightens as storms rise)
}

const RAMPS: Record<EndlessMode, Ramp> = {
  normal: { seed: 0x9e21a3, baseCount: 4, growth: 0.7, windowMs: 8000, gapStartMs: 9000 },
  reef: { seed: 0x4f37c1, baseCount: 5, growth: 1.0, windowMs: 7500, gapStartMs: 8000 },
  surge: { seed: 0x7c5b29, baseCount: 6, growth: 1.5, windowMs: 7000, gapStartMs: 6500 }, // ramps hardest
};

/** Coastal ground/aquatic enemies in play at storm `s`, weighted toward tougher
 *  types as `s` rises (repeats bias the random pick). No fliers (no anti-air here). */
function poolForStorm(s: number): readonly string[] {
  const pool = ['crab', 'crab'];
  if (s >= 3) pool.push('scuttler');
  if (s >= 5) pool.push('brute');
  if (s >= 6) pool.push('diver');
  if (s >= 8) pool.push('tortoise');
  if (s >= 10) pool.push('swarm', 'swarm');
  if (s >= 16) pool.push('brute', 'scuttler');
  if (s >= 26) pool.push('tortoise', 'brute');
  return pool;
}

/** Build a mode's escalating endless wave (storm-tagged). */
export function generateEndlessWave(mode: EndlessMode): WaveDef {
  const r = RAMPS[mode];
  const rng = createRng(r.seed);
  const spawns: SpawnEvent[] = [];
  let clock = 5000;
  for (let s = 1; s <= STORMS; s += 1) {
    const count = Math.round(r.baseCount + s * r.growth);
    const pool = poolForStorm(s);
    for (let k = 0; k < count; k += 1) {
      const base = count <= 1 ? clock : clock + (r.windowMs * k) / (count - 1);
      const atMs = Math.round(base) + rng.int(400);
      const enemyId = pool[rng.int(pool.length)] ?? 'crab';
      spawns.push({ atMs, enemyId, row: rng.int(BOARD_ROWS), storm: s });
    }
    const gap = Math.max(2600, r.gapStartMs - s * 45); // storms come faster over time
    clock += r.windowMs + gap;
  }
  return { id: `endless-${mode}`, spawns };
}
