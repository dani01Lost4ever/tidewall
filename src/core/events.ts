import type { EntityId } from './types';

/**
 * One-shot simulation events. The core fills the buffer only inside step();
 * the view drains it once per frame (after the fixed-step loop, before
 * reconciliation) to drive sprite spawn/release and transient effects.
 * No Phaser/DOM events ever live in the core.
 */
export type SimEvent =
  | { readonly type: 'terrainChanged'; readonly row: number; readonly col: number }
  | { readonly type: 'defenderPlaced'; readonly id: EntityId }
  | { readonly type: 'defenderDied'; readonly id: EntityId; readonly row: number; readonly col: number }
  // Two defenders fused into a greater one at (row,col): the new defender's id plus
  // the two source defIds. View renders a merge FX; the consumed source defender's
  // sprite is released by the next reconcile (it's gone from world.defenders).
  | { readonly type: 'defenderFused'; readonly id: EntityId; readonly row: number; readonly col: number; readonly fromA: string; readonly fromB: string }
  | { readonly type: 'enemySpawned'; readonly id: EntityId }
  | { readonly type: 'enemyHit'; readonly id: EntityId }
  | { readonly type: 'enemyDied'; readonly id: EntityId; readonly bounty: number; readonly row: number; readonly x: number }
  | { readonly type: 'projectileFired'; readonly id: EntityId }
  | { readonly type: 'projectileRecycled'; readonly id: EntityId }
  // View-only burst FX hook (ring/poof + shake): carries the colspace centre + radius
  // of an explosive impact / trap detonation. Affects NO sim state; consumers that
  // don't render it simply ignore it (EventBuffer/drain are generic).
  | { readonly type: 'aoeBurst'; readonly row: number; readonly x: number; readonly radius: number }
  // View-only hook: a lawnmower fired on `row`, wiping every enemy in that lane.
  // Affects NO sim state the view must reconcile beyond the enemy removals (which
  // arrive via the absence of those enemies next frame); consumers render a mower
  // sweep + may ignore it entirely (EventBuffer/drain are generic).
  | { readonly type: 'mowerTriggered'; readonly row: number }
  | { readonly type: 'pearlSpawned'; readonly id: EntityId }
  | { readonly type: 'pearlCollected'; readonly id: EntityId; readonly value: number }
  | { readonly type: 'pearlExpired'; readonly id: EntityId }
  | { readonly type: 'gameOver'; readonly won: boolean };

export type SimEventType = SimEvent['type'];

export class EventBuffer {
  private items: SimEvent[] = [];

  emit(event: SimEvent): void {
    this.items.push(event);
  }

  /** Returns the buffered events and clears the buffer. */
  drain(): readonly SimEvent[] {
    const out = this.items;
    this.items = [];
    return out;
  }

  get length(): number {
    return this.items.length;
  }
}
