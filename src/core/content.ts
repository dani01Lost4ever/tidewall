import type { Habitat } from './types';
import type { GridConfig } from './grid/Grid';
import type { TideConfig } from './tide/TideSystem';

/**
 * Data-driven content definitions. The CORE owns these TYPES (systems read
 * them); the DATA lives in src/config and is injected into the World via a
 * ScenarioContent bundle. The core therefore never imports config, and tests
 * can build their own minimal scenarios.
 *
 * Presentation (colours, sprites) is intentionally NOT here — the view maps
 * defId -> colour in view/palette.ts, keeping the core free of rendering.
 */

export interface DefenderBase {
  readonly id: string;
  readonly name: string;
  readonly cost: number;
  readonly maxHp: number;
  readonly habitat: Habitat;
}

export type DefenderDef = DefenderBase &
  (
    | {
        readonly role: 'producer';
        readonly produceIntervalMs: number;
        readonly pearlValue: number;
      }
    | {
        readonly role: 'shooter';
        readonly fireIntervalMs: number;
        readonly projectileSpeed: number; // cols/sec
        readonly projectileDamage: number;
        /**
         * What this shooter can hit (absent => 'ground'). 'ground' shots pass UNDER
         * fliers; 'air' shots only hit fliers; 'both' is an anti-air turret that
         * covers ground + sky. Drives the projectile's hitsGround/hitsAir flags.
         */
        readonly targetMode?: 'ground' | 'air' | 'both';
      }
    | {
        // A shooter whose shot bursts radially on impact: the direct (lane)
        // target takes projectileDamage, then everything inside the AoE box
        // (aoeLaneRadius x aoeRadius around the hit, primary excluded) takes
        // aoeDamage. The burst params ride on the projectile via spawnProjectile
        // opts; projectileSystem resolves the kill-check first, then the splash.
        readonly role: 'explosive';
        readonly fireIntervalMs: number;
        readonly projectileSpeed: number; // cols/sec
        readonly projectileDamage: number; // direct-hit damage to the lane target
        readonly aoeRadius: number; // colspace splash reach around the impact
        readonly aoeLaneRadius: number; // adjacent-row splash reach (0 = same lane)
        readonly aoeDamage: number; // splash damage to non-primary enemies
      }
    | {
        readonly role: 'snarer';
        readonly tickIntervalMs: number;
        readonly rangeCols: number;
        readonly slowMultiplier: number; // 0..1 fraction of normal speed
        readonly slowDurationMs: number;
      }
    | {
        // A buried mine. It never shoots/produces/snares; instead it detonates the
        // instant an enemy enters its OWN cell, deals triggerDamage to that cell
        // (splashing the AoE box around it when the radii are set), then is consumed
        // via World.removeDefender (clears the occupant => the lane reopens). Because
        // runDefenders precedes runEnemies in step(), the enemy never gets a melee
        // step against the trap — it reads as a true mine. `triggered` guards against
        // a double-fire in the same step before the removal lands.
        readonly role: 'trap';
        readonly triggerDamage: number; // damage dealt to the detonating cell
        readonly aoeRadius: number; // colspace splash reach (0 => fallback covers just the cell)
        readonly aoeLaneRadius: number; // adjacent-row splash reach (0 = same lane only)
        readonly armTimeMs: number; // ms after placement before it can fire (0 = always armed)
      }
    | {
        // A mortar/lobber. On interval it picks the FURTHEST reachable enemy in its
        // own lane (largest x within [col, col + rangeCols]) and fires an arcing shot
        // that IGNORES blockers — it never tests intermediate enemies/walls, so it
        // flies OVER them and detonates at the recorded targetX. On landing it bursts
        // radially (applyAoeDamage, armor-applied) and emits aoeBurst. Deterministic:
        // if the target dies mid-flight the shot still lands at its recorded targetX.
        readonly role: 'lobber';
        readonly fireIntervalMs: number;
        readonly projectileSpeed: number; // cols/sec
        readonly projectileDamage: number; // AoE damage dealt at the landing point
        readonly aoeRadius: number; // colspace splash reach around the landing point
        readonly aoeLaneRadius: number; // adjacent-row splash reach (0 = same lane only)
        readonly rangeCols: number; // furthest col (from the defender) it can target
      }
    | {
        // A lilypad/platform (I3 maps mechanic). Does NOTHING on its own — it's a
        // base placed on a water cell that HOSTS a land defender as the cell's
        // passenger (the rider works regardless of terrain). Has HP + blocks like
        // any occupant; defenderSystems no-ops it.
        readonly role: 'platform';
      }
  );

export type DefenderRole = DefenderDef['role'];

export interface EnemyDef {
  readonly id: string;
  readonly name: string;
  readonly maxHp: number;
  readonly speed: number; // cols/sec marching toward the lighthouse
  readonly attackDamage: number;
  readonly attackIntervalMs: number;
  readonly bounty: number;
  /**
   * Optional flat per-hit projectile damage reduction. Pure DATA; absent => 0.
   * Materialised once in World.spawnEnemy (`def.armor ?? 0`) so the live entity
   * always carries a resolved number; projectileSystem subtracts it before damage.
   */
  readonly armor?: number;
  /**
   * Optional aquatic tag. Pure DATA; absent => false. When true the enemy only
   * advances on Flooded cells (enemySystem stalls it on Dry terrain); resolved
   * once in World.spawnEnemy (`def.aquatic ?? false`) onto the live entity.
   */
  readonly aquatic?: boolean;
  /**
   * Optional boss marker. Pure DATA; absent => false. The core NEVER branches on
   * it (movement/combat/death are identical to any other enemy) — it's a flag the
   * VIEW reads to show a boss healthbar + larger sprite. Resolved once in
   * World.spawnEnemy (`def.isBoss ?? false`) onto the live entity so determinism
   * and the golden-run are untouched.
   */
  readonly isBoss?: boolean;
  /**
   * Optional FLYING tag. Pure DATA; absent => false. A flier ignores cell occupancy
   * — it never melees/blocks on defenders, flying OVER them straight to the
   * lighthouse — and is only hit by ground-and-air or air-only shots (a plain
   * ground shooter's projectile passes under it). Resolved once in World.spawnEnemy.
   */
  readonly flying?: boolean;
  /**
   * Optional JUMPER tag. Pure DATA; absent => false. On first contact with a blocking
   * defender it vaults OVER it ONCE (lands a cell closer to the lighthouse), then
   * marches/melees normally. Resolved once in World.spawnEnemy.
   */
  readonly jumpy?: boolean;
}

export interface SpawnEvent {
  readonly atMs: number;
  readonly enemyId: string;
  readonly row: number;
  /**
   * Optional sky-drop entry hint: the column the enemy materialises AT instead
   * of the sea edge. Pure DATA (per-spawn, not per-EnemyDef, so the same enemy
   * can march from the sea on one spawn and drop mid-board on another). Movement
   * only reads enemy.x, so a dropped enemy then marches toward the lighthouse
   * exactly like any other. The view plays a brief drop-in tween for these.
   */
  readonly skyDropCol?: number;
  /**
   * Optional "storm" (wave round) index this spawn belongs to, for ENDLESS modes.
   * Pure DATA; the World copies the highest spawned value into `currentStorm` for
   * the VIEW's storm counter + survival score. Absent on fixed (campaign) levels.
   */
  readonly storm?: number;
}

export interface WaveDef {
  readonly id: string;
  readonly spawns: readonly SpawnEvent[];
}

/**
 * A fusion recipe: placing defender `b` onto a cell already holding defender `a`
 * (ORDER-INDEPENDENT — a+b and b+a both match) fuses the two into the `result`
 * defender at that cell. Pure DATA, injected via ScenarioContent.fusions so the
 * core never imports config; `result` must be an id present in `defenders`.
 */
export interface FusionRecipe {
  readonly a: string;
  readonly b: string;
  readonly result: string;
}

export interface ScenarioContent {
  readonly grid: GridConfig;
  readonly tide: TideConfig;
  readonly startingPearls: number;
  readonly pearlLifetimeMs: number;
  readonly defenders: readonly DefenderDef[];
  readonly enemies: readonly EnemyDef[];
  readonly wave: WaveDef;
  /**
   * Optional per-run loadout. When present, only these defender ids may be
   * placed; when absent, all `defenders` are placeable (today's behaviour).
   */
  readonly deckDefenderIds?: readonly string[];
  /**
   * Optional lawnmower count applied to EVERY row. When present, each row starts
   * with this many one-shot mowers (a breach consumes one and wipes that row);
   * when absent, the World defaults to 1 mower per row. Optional +
   * exactOptionalPropertyTypes-safe so `buildScenario()` stays byte-identical.
   */
  readonly mowersPerRow?: number;
  /**
   * Optional fusion recipes (a + b -> result, order-independent). Absent => no
   * fusion (placing onto an occupied cell stays 'occupied'). Each `result` must be
   * an id present in `defenders` (it's created by the World, not placed from the
   * palette, so it need NOT be in deckDefenderIds).
   */
  readonly fusions?: readonly FusionRecipe[];
  /**
   * Optional ENDLESS marker (quick-play survival). Pure DATA; absent => false. The
   * wave is a long escalating gauntlet, so the standard win is effectively
   * unreachable; the VIEW reads this to show STORM N + a survival result. The core
   * doesn't branch on it.
   */
  readonly endless?: boolean;
}
