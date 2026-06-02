import type { World } from '../World';
import type { Enemy } from '../entities/Enemy';
import type { Projectile } from '../entities/Projectile';
import { applyAoeDamage, reduceByArmor } from './aoe';

/**
 * Step (7): move projectiles seaward, then resolve collisions with a SWEPT test
 * (no point-equality, so fast shots can't tunnel through enemies). Each
 * projectile hits the nearest enemy (smallest x) whose position it crossed this
 * step, deals damage, and is recycled. Projectiles that fly off the sea edge are
 * recycled too.
 */
export function runProjectiles(world: World, dtMs: number): void {
  const dtSec = dtMs / 1000;

  for (const projectile of world.projectiles.values()) {
    // Lobber shots arc OVER blockers: they skip the swept-collision test entirely
    // and instead fly to their recorded landing column, bursting there. Handled
    // first so the direct/explosive swept logic below stays untouched.
    if (projectile.ignoreBlockers) {
      handleLobber(world, projectile, dtSec);
      continue;
    }

    const prevX = projectile.x;
    projectile.x += projectile.speed * dtSec;
    const nextX = projectile.x;

    let target: Enemy | undefined;
    let targetX = Infinity;
    for (const enemy of world.enemies.values()) {
      if (enemy.row !== projectile.row) {
        continue;
      }
      // Air/ground gate: a ground shot passes UNDER fliers; an air shot ignores
      // grounders. (Default projectiles are hitsGround-only, so pre-flier maps are
      // unaffected. AoE splash via applyAoeDamage is separate and hits all.)
      if (enemy.flying ? !projectile.hitsAir : !projectile.hitsGround) {
        continue;
      }
      if (enemy.x >= prevX && enemy.x <= nextX && enemy.x < targetX) {
        target = enemy;
        targetX = enemy.x;
      }
    }

    if (target) {
      // Armor is a flat per-hit reduction floored at 1 (shared rule via reduceByArmor);
      // the enemyHit event still fires even on a fully-absorbed (net 1) hit so the
      // view's hit-flash works for chip hits. (target.armor defaults to 0, so
      // unarmored combat is unchanged.) Snare/melee are unaffected by design.
      const primaryX = targetX;
      const primaryId = target.id;
      target.hp -= reduceByArmor(projectile.damage, target.armor);
      world.events.emit({ type: 'enemyHit', id: target.id });
      // Order matters: kill-check the PRIMARY first, then splash. The primary is
      // excluded from the burst so its direct hit is not double-counted.
      if (target.hp <= 0) {
        world.killEnemy(target);
      }
      // Explosive shot: burst radially at the impact point. aoeDamage 0 falls
      // back to the projectile's direct damage. Pooled non-explosive shots carry
      // aoeRadius 0 (reset on acquire), so this is skipped for ordinary fire.
      if (projectile.aoeRadius > 0) {
        applyAoeDamage(
          world,
          projectile.row,
          primaryX,
          projectile.aoeLaneRadius,
          projectile.aoeRadius,
          projectile.aoeDamage > 0 ? projectile.aoeDamage : projectile.damage,
          primaryId,
        );
        // View-only burst FX at the impact point (ring/poof + shake). Sim-neutral.
        world.events.emit({ type: 'aoeBurst', row: projectile.row, x: primaryX, radius: projectile.aoeRadius });
      }
      world.recycleProjectile(projectile);
    } else if (nextX > world.grid.cols + 1) {
      world.recycleProjectile(projectile);
    }
  }
}

/**
 * Advance an arcing (blocker-ignoring) lobber shot toward its recorded landing
 * column, then detonate on arrival. It never tests intermediate enemies/walls, so
 * it flies OVER everything en route. On landing it bursts radially (armor-applied
 * via applyAoeDamage), emits a view-only aoeBurst at the landing point, and is
 * recycled. Deterministic: if the recorded target died mid-flight the shot still
 * lands at targetX and splashes whatever (if anything) is in the box there.
 */
function handleLobber(world: World, projectile: Projectile, dtSec: number): void {
  projectile.x += projectile.speed * dtSec;
  if (projectile.x >= projectile.targetX) {
    // aoeDamage falls back to the projectile's direct damage when 0 (lobbers never
    // set aoeDamage — the splash IS the shot). Burst centred at the recorded
    // landing column so the detonation is independent of who is standing there.
    applyAoeDamage(
      world,
      projectile.row,
      projectile.targetX,
      projectile.aoeLaneRadius,
      projectile.aoeRadius,
      projectile.aoeDamage > 0 ? projectile.aoeDamage : projectile.damage,
    );
    world.events.emit({
      type: 'aoeBurst',
      row: projectile.row,
      x: projectile.targetX,
      radius: projectile.aoeRadius,
    });
    world.recycleProjectile(projectile);
  }
}
