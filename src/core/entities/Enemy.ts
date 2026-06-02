import type { EntityId } from '../types';

/**
 * A marching enemy (pooled). Carries resolved stats copied from its EnemyDef at
 * spawn, plus `defId` for the view to pick a colour. `x` is in colspace and
 * decreases toward the lighthouse. While `attackingId` is set, the enemy is
 * chewing a defender and does not move.
 */
export interface Enemy {
  id: EntityId;
  defId: string;
  row: number;
  x: number;
  hp: number;
  maxHp: number;
  speed: number; // cols/sec
  attackDamage: number;
  attackIntervalMs: number;
  bounty: number;
  armor: number;
  aquatic: boolean;
  isBoss: boolean; // VIEW marker only (healthbar + big sprite); core never branches on it
  flying: boolean; // flies OVER ground defenders (no melee/block); only anti-air shots hit it
  jumpy: boolean; // vaults the FIRST blocking defender once (then walks)
  hasJumped: boolean; // latch: a jumpy enemy has already used its one vault
  attackTimerMs: number;
  attackingId: EntityId | null;
  slowRemainingMs: number;
  slowMultiplier: number; // 1 = full speed
}

/** Blank instance for the pool. Every field is overwritten in World.spawnEnemy. */
export function createEnemy(): Enemy {
  return {
    id: 0 as EntityId,
    defId: '',
    row: 0,
    x: 0,
    hp: 0,
    maxHp: 0,
    speed: 0,
    attackDamage: 0,
    attackIntervalMs: 0,
    bounty: 0,
    armor: 0,
    aquatic: false,
    isBoss: false,
    flying: false,
    jumpy: false,
    hasJumped: false,
    attackTimerMs: 0,
    attackingId: null,
    slowRemainingMs: 0,
    slowMultiplier: 1,
  };
}
