import type { EntityId } from '../types';

/** A defender's shot (pooled). `x` is in colspace and increases (seaward). */
export interface Projectile {
  id: EntityId;
  row: number;
  x: number;
  speed: number; // cols/sec
  damage: number;
  aoeRadius: number; // colspace splash radius on impact; 0 = single-target (today)
  aoeLaneRadius: number; // adjacent-row splash reach; 0 = same lane only
  aoeDamage: number; // splash damage; 0 = use projectile.damage
  targetX: number; // lobber landing colspace; <= 0 = direct shot
  ignoreBlockers: boolean; // lobber arcs over blockers
  hitsGround: boolean; // can strike non-flying enemies (default true)
  hitsAir: boolean; // can strike flying enemies (default false — ground shots pass under)
}

export function createProjectile(): Projectile {
  return {
    id: 0 as EntityId,
    row: 0,
    x: 0,
    speed: 0,
    damage: 0,
    aoeRadius: 0,
    aoeLaneRadius: 0,
    aoeDamage: 0,
    targetX: 0,
    ignoreBlockers: false,
    hitsGround: true,
    hitsAir: false,
  };
}
