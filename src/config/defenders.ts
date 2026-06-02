import { Habitat } from '../core/types';
import type { DefenderDef } from '../core/content';

/**
 * Slice roster. Per the design: the producer is LAND (tide-gated economy), and
 * the water defender is a SNARER (slow), not a shooter.
 *  - Oyster     (Land)       produces pearls on dry ground.
 *  - Harpooner  (Land)       fires down its lane on dry ground.
 *  - Netter     (Water)      slows enemies in its lane while flooded.
 *  - Spear Guard(Water)      fires down its lane, but ONLY while its cell is flooded
 *                            (high-tide offense — denied on dry land).
 *  - Anemone    (Amphibious) flood-proof economy: produces pearls on dry OR flooded.
 */
export const defenderDefs: readonly DefenderDef[] = [
  {
    id: 'oyster',
    name: 'Oyster',
    cost: 50,
    maxHp: 120,
    habitat: Habitat.Land,
    role: 'producer',
    produceIntervalMs: 5000,
    pearlValue: 25,
  },
  {
    id: 'harpooner',
    name: 'Harpooner',
    cost: 75,
    maxHp: 120,
    habitat: Habitat.Land,
    role: 'shooter',
    fireIntervalMs: 1400,
    projectileSpeed: 7,
    projectileDamage: 25,
  },
  {
    id: 'netter',
    name: 'Netter',
    cost: 75,
    maxHp: 140,
    habitat: Habitat.Water,
    role: 'snarer',
    tickIntervalMs: 400,
    rangeCols: 4,
    slowMultiplier: 0.4,
    slowDurationMs: 1200,
  },
  {
    id: 'spearguard',
    name: 'Spear Guard',
    cost: 75,
    maxHp: 130,
    habitat: Habitat.Water,
    role: 'shooter',
    fireIntervalMs: 1500,
    projectileSpeed: 7,
    projectileDamage: 22,
  },
  {
    id: 'anemone',
    name: 'Anemone',
    cost: 65,
    maxHp: 110,
    habitat: Habitat.Amphibious,
    role: 'producer',
    produceIntervalMs: 6000,
    pearlValue: 30,
  },
  // --- Campaign roster (data-only, reusing the three existing roles) ---------
  {
    // Dry-land high-HP wall+gun. DPS ~11.5/s (below harpooner's 17.9) — you pay
    // for the wall. Goes inert+blocking on flood (Land habitat).
    id: 'reefguardian',
    name: 'Reef Guardian',
    cost: 75,
    maxHp: 320,
    habitat: Habitat.Land,
    role: 'shooter',
    fireIntervalMs: 2600,
    projectileSpeed: 6,
    projectileDamage: 30,
  },
  {
    // Slow heavy bursty artillery; harpooner-tier HP (glass cannon). Land only.
    id: 'mortar',
    name: 'Mortar',
    cost: 75,
    maxHp: 130,
    habitat: Habitat.Land,
    role: 'shooter',
    fireIntervalMs: 3200,
    projectileSpeed: 9,
    projectileDamage: 70,
  },
  {
    // Long single-lane reach slow (applySnare is same-row only, so rangeCols 6
    // covers most of the 9-wide board). Active only while flooded (Water).
    id: 'sporecloud',
    name: 'Spore Cloud',
    cost: 65,
    maxHp: 120,
    habitat: Habitat.Water,
    role: 'snarer',
    tickIntervalMs: 500,
    rangeCols: 6,
    slowMultiplier: 0.35,
    slowDurationMs: 1500,
  },
  {
    // Pure wall: Amphibious => always active (never dims); 1-hour interval => never
    // produces over any wave; pearlValue 0 is harmless even if it ever ticked.
    id: 'fortress',
    name: 'Fortress',
    cost: 50,
    maxHp: 600,
    habitat: Habitat.Amphibious,
    role: 'producer',
    produceIntervalMs: 3600000,
    pearlValue: 0,
  },
  {
    // Flooded-only economy: Water => active only on Flooded terrain; idles (timer
    // resets each inert tick) on dry cells.
    id: 'siphon',
    name: 'Siphon',
    cost: 65,
    maxHp: 110,
    habitat: Habitat.Water,
    role: 'producer',
    produceIntervalMs: 4500,
    pearlValue: 35,
  },
  // --- AoE / trap / lobber roster (data-only; roles wired in core 06/07/09) ---
  {
    // Slow, pricey, glass-HP shooter whose shot bursts on impact: 30 to the lane
    // target, then 30 splash to the same + adjacent lanes around the hit.
    id: 'depthcharge',
    name: 'Depth Charge',
    cost: 125,
    maxHp: 120,
    habitat: Habitat.Land,
    role: 'explosive',
    fireIntervalMs: 3000,
    projectileSpeed: 7,
    projectileDamage: 30,
    aoeRadius: 1.3,
    aoeLaneRadius: 1,
    aoeDamage: 30,
  },
  {
    // Cheap single-cell single-use nuke; Amphibious so it arms in any lane (dry
    // OR flooded). aoeRadius 0 => detonation covers just the occupied cell.
    id: 'urchinmine',
    name: 'Urchin Mine',
    cost: 50,
    maxHp: 20,
    habitat: Habitat.Amphibious,
    role: 'trap',
    triggerDamage: 140,
    aoeRadius: 0,
    aoeLaneRadius: 0,
    armTimeMs: 600,
  },
  {
    // AoE mine variant: less single-target punch but splashes the lane + adjacent
    // rows around the detonation, so it clears a small cluster instead of one cell.
    id: 'depthmine',
    name: 'Depth Mine',
    cost: 50,
    maxHp: 20,
    habitat: Habitat.Amphibious,
    role: 'trap',
    triggerDamage: 90,
    aoeRadius: 1.2,
    aoeLaneRadius: 1,
    armTimeMs: 600,
  },
  {
    // Arcing artillery: lobs over blockers at the furthest enemy within 9 cols and
    // bursts (60 AoE, lane + adjacent rows) on landing. Land only; slow cadence.
    id: 'lobber',
    name: 'Reef Lobber',
    cost: 150,
    maxHp: 130,
    habitat: Habitat.Land,
    role: 'lobber',
    fireIntervalMs: 3500,
    projectileSpeed: 6,
    projectileDamage: 60,
    aoeRadius: 1.0,
    aoeLaneRadius: 1,
    rangeCols: 9,
  },
  // --- Coastal extras (Map 1) — fresh early-game options, existing roles ------
  {
    // Cheap rapid pea-shooter: lower per-shot than the harpooner but a faster
    // cadence (higher raw DPS), so it shines vs frail swarms and folds against
    // armor. The Map 1 starter offense alongside the harpooner. Land (dry-lane).
    id: 'slinger',
    name: 'Slinger',
    cost: 50,
    maxHp: 110,
    habitat: Habitat.Land,
    role: 'shooter',
    fireIntervalMs: 900,
    projectileSpeed: 8,
    projectileDamage: 18,
  },
  {
    // Cheap sandbag wall: high HP, no output (producer with a ~1h interval, like
    // fortress, but cheaper/lower-HP and Land — drowns inert on flood yet still
    // blocks + soaks). The early-game blocker before fortress/reefguardian unlock.
    id: 'bulwark',
    name: 'Bulwark',
    cost: 40,
    maxHp: 320,
    habitat: Habitat.Land,
    role: 'producer',
    produceIntervalMs: 3600000,
    pearlValue: 0,
  },
  // --- Tide Pools (Map 2) — the lilypad platform -------------------------------
  {
    // A floating platform for the permanent-water rows: place it on water, then a
    // land defender rides ON TOP (the rider works regardless of terrain). Does
    // nothing itself ('platform' role = no produce/shoot); has HP + blocks the lane.
    id: 'lilypad',
    name: 'Lily Pad',
    cost: 25,
    maxHp: 90,
    habitat: Habitat.Water,
    role: 'platform',
  },
  // --- Storm Coast (Map 3) — the anti-air turret --------------------------------
  {
    // A flak/harpoon turret that covers BOTH ground and sky (targetMode 'both') —
    // the answer to fliers, which a plain ground shooter's shot sails under. Premium
    // cost for the versatility. Land (dry-lane).
    id: 'skylance',
    name: 'Sky Lance',
    cost: 100,
    maxHp: 130,
    habitat: Habitat.Land,
    role: 'shooter',
    targetMode: 'both',
    fireIntervalMs: 1100,
    projectileSpeed: 9,
    projectileDamage: 26,
  },
  // --- FUSION results (created by World fusion, NOT sold/decked) --------------
  // Not in any quick-play/campaign deck or the shop catalog — they ONLY come from
  // fusing two base defenders (see config/fusion.ts). Each is a clear upgrade.
  {
    // Twin Harpoon = harpooner + harpooner. ~2.4x the DPS (faster + harder) on a
    // tankier frame. Land shooter (same habitat as its parts).
    id: 'twinharpoon',
    name: 'Twin Harpoon',
    cost: 0,
    maxHp: 220,
    habitat: Habitat.Land,
    role: 'shooter',
    fireIntervalMs: 800,
    projectileSpeed: 8,
    projectileDamage: 35,
  },
  {
    // Tidal Oyster = oyster + oyster. Faster, richer pearls AND flood-proof
    // (Amphibious), so the fused producer keeps earning through the tide.
    id: 'tidaloyster',
    name: 'Tidal Oyster',
    cost: 0,
    maxHp: 220,
    habitat: Habitat.Amphibious,
    role: 'producer',
    produceIntervalMs: 3000,
    pearlValue: 45,
  },
];
