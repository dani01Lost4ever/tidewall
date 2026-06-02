import { Terrain } from '../types';
import type { World } from '../World';

/**
 * Step (6): for each enemy — decay any slow, then either chew the living
 * defender occupying its cell (melee, no movement) or march left. An enemy that
 * reaches the lighthouse (x <= 0) ends the game.
 *
 * Melee keys off "occupant ALIVE", not "occupant active" — a tide-drowned land
 * defender is inert but still present, so it still blocks and gets eaten.
 */
export function runEnemies(world: World, dtMs: number): void {
  const dtSec = dtMs / 1000;

  for (const enemy of world.enemies.values()) {
    if (enemy.slowRemainingMs > 0) {
      enemy.slowRemainingMs -= dtMs;
      if (enemy.slowRemainingMs <= 0) {
        enemy.slowRemainingMs = 0;
        enemy.slowMultiplier = 1;
      }
    }

    // FLIERS ignore the ground entirely: no melee, no occupancy block, no aquatic
    // terrain gate — they fly OVER everything straight to the lighthouse. Only the
    // march + breach check below runs for them.
    if (!enemy.flying) {
      const col = Math.floor(enemy.x);
      // A lilypad rider (passenger) is chewed first; otherwise the cell's occupant (a
      // bare lilypad or any normal defender). Keyed on "present + alive", so a drowned
      // land defender still blocks and gets eaten.
      const targetId = world.grid.passengerAt(enemy.row, col) ?? world.grid.occupantAt(enemy.row, col);
      const defender = targetId === null ? undefined : world.defenders.get(targetId);

      if (defender) {
        // JUMPER: vault the FIRST blocker once — leap a cell closer to the lighthouse
        // (past this defender) and resume normal march/melee afterwards (hasJumped
        // latches so it never vaults again). The leap consumes this step.
        if (enemy.jumpy && !enemy.hasJumped) {
          enemy.hasJumped = true;
          enemy.attackingId = null;
          enemy.attackTimerMs = 0;
          enemy.x = Math.max(0, enemy.x - 1);
          continue;
        }
        enemy.attackingId = defender.id;
        enemy.attackTimerMs += dtMs;
        if (enemy.attackTimerMs >= enemy.attackIntervalMs) {
          enemy.attackTimerMs -= enemy.attackIntervalMs;
          defender.hp -= enemy.attackDamage;
          if (defender.hp <= 0) {
            world.removeDefender(defender);
            enemy.attackingId = null;
            enemy.attackTimerMs = 0;
          }
        }
        continue; // blocked: no movement while chewing
      }

      enemy.attackingId = null;
      enemy.attackTimerMs = 0;

      // Aquatic enemies only advance on Flooded terrain. An OOB edge cell (x===cols
      // => grid.get undefined) ALSO stalls, so a sea-edge aquatic enemy waits until
      // the tide floods that column. Stalling BEFORE the move keeps a blocked aquatic
      // enemy out of the x<=0 lose branch; slow-decay + melee above still run for it.
      if (enemy.aquatic) {
        const terrain = world.grid.get(enemy.row, col)?.terrain;
        if (terrain !== Terrain.Flooded) {
          continue;
        }
      }
    }

    const effectiveSpeed = enemy.speed * enemy.slowMultiplier;
    enemy.x -= effectiveSpeed * dtSec;

    if (enemy.x <= 0) {
      // A breach: if the row still has a lawnmower, consume it and wipe the lane
      // instead of losing. `?? 0` satisfies noUncheckedIndexedAccess (no non-null
      // assertion). The immediate return after either branch keeps this iterator
      // from advancing past the mutation triggerMower/loseGame make to world state
      // — identical to the long-standing loseGame()+return pattern.
      const left = world.mowersPerRow[enemy.row] ?? 0;
      if (left > 0) {
        world.triggerMower(enemy.row);
        return;
      }
      enemy.x = 0;
      world.loseGame();
      return;
    }
  }
}
