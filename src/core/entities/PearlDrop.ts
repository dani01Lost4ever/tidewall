import type { EntityId } from '../types';

/**
 * A collectible pearl spawned by a producer (pooled). Sits at its producer's
 * cell until the player clicks it; expires when `lifetimeMs` counts down to 0.
 */
export interface PearlDrop {
  id: EntityId;
  row: number;
  col: number;
  value: number;
  lifetimeMs: number;
}

export function createPearlDrop(): PearlDrop {
  return { id: 0 as EntityId, row: 0, col: 0, value: 0, lifetimeMs: 0 };
}
