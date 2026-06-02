import type { World } from '../World';
import type { EntityId } from '../types';

/**
 * The SINGLE source of AoE truth. Explosive/trap/lobber defenders AND the
 * shooter direct-hit armor reduction all resolve damage through here, so the
 * radial geometry and armor math live in exactly one pure place.
 *
 * Pure by construction: imports only core TYPES (no Phaser, no rng, no Date) so
 * it passes the core-purity lint guard for src/core/**.
 */

/**
 * Reduce incoming damage by an enemy's flat armor, never below 1.
 *
 * DECISION: floor at 1, not 0. A min-1 chip prevents an unwinnable stall where a
 * high-armor enemy would be fully immune to the player's only shooter; this
 * matches 2 of the 3 source spec-sets. Subtraction is FLAT (not %) to keep the
 * integer-hp sim byte-deterministic — the determinism test relies on integer hp.
 */
export function reduceByArmor(damage: number, armor: number): number {
  return Math.max(1, damage - armor);
}

/**
 * Apply radial AoE damage centred on (centerRow, centerX) to every live enemy
 * inside the lane/col box, killing any that drop to <= 0 hp.
 *
 * Geometry is a box/diamond measured as lane-distance x col-distance:
 *   dRow = |enemy.row - centerRow|  must be <= laneRadius
 *   dx   = |enemy.x   - centerX|    must be <= colRadius
 * So laneRadius 0 = a single lane; laneRadius >= 1 splashes adjacent rows.
 *
 * `excludeId` skips exactly one enemy (e.g. an explosive's primary direct-hit
 * target) so it isn't double-counted by the burst.
 *
 * CRITICAL: enemies are NOT deleted from the Map mid-iteration. Lethal ids are
 * collected during the loop and World.killEnemy is called for each AFTER the
 * loop completes, so iterating world.enemies.values() is never mutated underfoot.
 *
 * @returns the ids of the enemies killed by this burst.
 */
export function applyAoeDamage(
  world: World,
  centerRow: number,
  centerX: number,
  laneRadius: number,
  colRadius: number,
  damage: number,
  excludeId?: EntityId,
): EntityId[] {
  const lethal: EntityId[] = [];

  for (const enemy of world.enemies.values()) {
    if (enemy.id === excludeId) {
      continue;
    }
    const dRow = Math.abs(enemy.row - centerRow);
    const dx = Math.abs(enemy.x - centerX);
    if (dRow <= laneRadius && dx <= colRadius) {
      // enemy.armor is a resolved number (item 03 added the required field +
      // materialised it in World.spawnEnemy), so read it directly.
      enemy.hp -= reduceByArmor(damage, enemy.armor);
      world.events.emit({ type: 'enemyHit', id: enemy.id });
      if (enemy.hp <= 0) {
        lethal.push(enemy.id);
      }
    }
  }

  for (const id of lethal) {
    const e = world.enemies.get(id);
    if (e) {
      world.killEnemy(e);
    }
  }

  return lethal;
}
