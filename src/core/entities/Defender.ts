import type { DefenderDef } from '../content';
import type { EntityId } from '../types';

/**
 * A placed defender. Not pooled (low churn, removed on death). `active` is a
 * per-tick cache of isActive(habitat, terrain) — recomputed every step, never a
 * source of truth. `timerMs` counts up toward the role's interval. `triggered`
 * latches a trap on the step it detonates so it cannot fire twice before the
 * same-step World.removeDefender removes it (a no-op flag for every other role).
 */
export interface Defender {
  id: EntityId;
  def: DefenderDef;
  row: number;
  col: number;
  hp: number;
  active: boolean;
  timerMs: number;
  triggered: boolean;
  /**
   * True when this defender rides a 'platform' occupant (lilypad) as the cell's
   * passenger. A passenger is ALWAYS active (on the lilypad), bypassing the
   * habitat/terrain gate — so a land defender works on a permanent-water row.
   */
  onPlatform: boolean;
}
