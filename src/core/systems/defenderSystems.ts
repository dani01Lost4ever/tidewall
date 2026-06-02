import { Terrain, assertNever, isActive } from '../types';
import type { World } from '../World';
import type { Enemy } from '../entities/Enemy';
import { applyAoeDamage } from './aoe';

/**
 * Step (2)+(3)+(4)+(5): recompute each defender's active state from the current
 * terrain, then run its role behaviour if active. Inert (drowned/stranded)
 * defenders do nothing and reset their timer, but stay alive and keep blocking.
 */
export function runDefenders(world: World, dtMs: number): void {
  for (const defender of world.defenders.values()) {
    const cell = world.grid.get(defender.row, defender.col);
    const terrain = cell?.terrain ?? Terrain.Dry;
    // A lilypad passenger is ALWAYS active (it rides the platform, off the water);
    // everything else gates on the habitat-vs-terrain truth table.
    defender.active = defender.onPlatform || isActive(defender.def.habitat, terrain);

    if (!defender.active) {
      defender.timerMs = 0;
      continue;
    }

    defender.timerMs += dtMs;
    const def = defender.def;
    switch (def.role) {
      case 'producer':
        if (defender.timerMs >= def.produceIntervalMs) {
          defender.timerMs -= def.produceIntervalMs;
          world.spawnPearl(defender.row, defender.col, def.pearlValue);
        }
        break;

      case 'shooter': {
        // 'ground' (default) passes under fliers; 'air' only hits fliers; 'both' is
        // an anti-air turret. Drives both the target search and the shot's hit flags.
        const mode = def.targetMode ?? 'ground';
        if (defender.timerMs >= def.fireIntervalMs) {
          if (hasEnemyAhead(world, defender.row, defender.col, mode)) {
            defender.timerMs -= def.fireIntervalMs;
            world.spawnProjectile(defender.row, defender.col + 0.5, def.projectileSpeed, def.projectileDamage, {
              hitsGround: mode !== 'air',
              hitsAir: mode !== 'ground',
            });
          } else {
            // No target in lane: keep the shot ready without letting the timer run away.
            defender.timerMs = def.fireIntervalMs;
          }
        }
        break;
      }

      case 'explosive':
        // Mirrors 'shooter' (same hasEnemyAhead gate + timer-reset-when-no-target
        // idiom) but the shot carries the burst params via opts, so it splashes
        // radially on impact in projectileSystem instead of single-target.
        if (defender.timerMs >= def.fireIntervalMs) {
          if (hasEnemyAhead(world, defender.row, defender.col)) {
            defender.timerMs -= def.fireIntervalMs;
            world.spawnProjectile(
              defender.row,
              defender.col + 0.5,
              def.projectileSpeed,
              def.projectileDamage,
              {
                aoeRadius: def.aoeRadius,
                aoeLaneRadius: def.aoeLaneRadius,
                aoeDamage: def.aoeDamage,
              },
            );
          } else {
            defender.timerMs = def.fireIntervalMs;
          }
        }
        break;

      case 'lobber': {
        // A mortar: on interval, lob an arcing shot at the FURTHEST enemy in its
        // lane within rangeCols. The shot ignores blockers (set via opts) and
        // detonates at the target's recorded x. Uses the same hold-the-timer idiom
        // as the shooter when there is no reachable target (no shot wasted).
        if (defender.timerMs >= def.fireIntervalMs) {
          const target = findFurthestEnemyInLane(world, defender.row, defender.col, def.rangeCols);
          if (target) {
            defender.timerMs -= def.fireIntervalMs;
            world.spawnProjectile(
              defender.row,
              defender.col + 0.5,
              def.projectileSpeed,
              def.projectileDamage,
              {
                aoeRadius: def.aoeRadius,
                aoeLaneRadius: def.aoeLaneRadius,
                targetX: target.x,
                ignoreBlockers: true,
              },
            );
          } else {
            defender.timerMs = def.fireIntervalMs;
          }
        }
        break;
      }

      case 'snarer':
        if (defender.timerMs >= def.tickIntervalMs) {
          defender.timerMs -= def.tickIntervalMs;
          applySnare(
            world,
            defender.row,
            defender.col,
            def.rangeCols,
            def.slowMultiplier,
            def.slowDurationMs,
          );
        }
        break;

      case 'trap': {
        // A mine: it does NOT shoot/produce/snare. It detonates when an enemy
        // first enters its own cell. The triggered latch + the same-step removal
        // below guarantee a single detonation.
        if (defender.triggered) {
          break;
        }
        // armTimeMs gates the fuse: a freshly-buried mine can't fire until it has
        // been armed (timerMs counts up while active; armTimeMs 0 = always armed).
        if (defender.timerMs < def.armTimeMs) {
          break;
        }
        const victim = findEnemyInCell(world, defender.row, defender.col);
        if (victim) {
          defender.triggered = true;
          const centerX = defender.col + 0.5;
          // aoeRadius 0 => a 0.6 colspace fallback, just wide enough to cover the
          // occupied cell (|enemy.x - (col+0.5)| <= 0.5 inside one cell) without
          // bleeding into the neighbours; set radii splash the box.
          applyAoeDamage(
            world,
            defender.row,
            centerX,
            def.aoeLaneRadius,
            def.aoeRadius > 0 ? def.aoeRadius : 0.6,
            def.triggerDamage,
          );
          // View-only burst FX at the mine's centre (ring/poof + shake). Sim-neutral.
          world.events.emit({
            type: 'aoeBurst',
            row: defender.row,
            x: centerX,
            radius: Math.max(def.aoeRadius, 0.6),
          });
          // Consume the mine: clears the grid occupant (lane reopens) and emits
          // defenderDied. (The sim damage + consume is complete here.)
          world.removeDefender(defender);
        }
        break;
      }

      case 'platform':
        // A lilypad does nothing itself — it only HOSTS a passenger (handled as a
        // normal defender at this same cell). No produce/shoot/snare/trap.
        break;

      default:
        assertNever(def);
    }
  }
}

/**
 * The first live enemy standing IN a given cell — same row, and occupying the
 * integer column (Math.floor(enemy.x) === col). Used by traps to detect an enemy
 * that has marched onto the mine's tile.
 */
function findEnemyInCell(world: World, row: number, col: number): Enemy | undefined {
  for (const enemy of world.enemies.values()) {
    if (enemy.row === row && Math.floor(enemy.x) === col) {
      return enemy;
    }
  }
  return undefined;
}

/** True if a live enemy in this row is seaward of the shooter (a reachable target). */
function hasEnemyAhead(world: World, row: number, col: number, mode: 'ground' | 'air' | 'both' = 'ground'): boolean {
  const fireX = col + 0.5;
  for (const enemy of world.enemies.values()) {
    if (enemy.row !== row || enemy.x < fireX) {
      continue;
    }
    // A ground shooter ignores fliers (its shot passes under); an air shooter only
    // counts fliers; 'both' counts either.
    if (mode === 'ground' && enemy.flying) continue;
    if (mode === 'air' && !enemy.flying) continue;
    return true;
  }
  return false;
}

/**
 * The FURTHEST live enemy in this lane within the lobber's reach: same row, x in
 * [col, col + rangeCols], picking the LARGEST x (deepest into the lane). Returns
 * undefined when none are in range, which the lobber treats as "hold the timer".
 */
function findFurthestEnemyInLane(
  world: World,
  row: number,
  col: number,
  rangeCols: number,
): Enemy | undefined {
  const maxX = col + rangeCols;
  let furthest: Enemy | undefined;
  for (const enemy of world.enemies.values()) {
    // Lobbers are ground artillery — they don't target fliers (their burst can still
    // clip a low flier via applyAoeDamage, but they never AIM at the sky).
    if (enemy.flying) continue;
    if (enemy.row === row && enemy.x >= col && enemy.x <= maxX) {
      if (!furthest || enemy.x > furthest.x) {
        furthest = enemy;
      }
    }
  }
  return furthest;
}

/** Refresh a slow on every enemy within the snarer's seaward range in its lane. */
function applySnare(
  world: World,
  row: number,
  col: number,
  rangeCols: number,
  slowMultiplier: number,
  slowDurationMs: number,
): void {
  const maxX = col + rangeCols;
  for (const enemy of world.enemies.values()) {
    if (enemy.row === row && enemy.x >= col && enemy.x <= maxX) {
      enemy.slowMultiplier = slowMultiplier;
      enemy.slowRemainingMs = slowDurationMs;
    }
  }
}
