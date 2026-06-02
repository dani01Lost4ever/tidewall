import type Phaser from 'phaser';
import type { EntityId } from '../core/types';

type Spr = Phaser.GameObjects.Sprite;

/**
 * Reconciliation-friendly pool of Sprites, keyed by entity id.
 *
 * Each frame: beginFrame() -> acquire(id) for every live entity -> endFrame().
 * endFrame() releases (hides + recycles) any sprite whose id wasn't seen this
 * frame, so dead entities' sprites are reclaimed with zero per-frame allocation.
 * Because core ids are never reused, an acquired sprite can never bind to a
 * stale entity.
 */
export class SpritePool {
  private readonly activeById = new Map<EntityId, Spr>();
  private readonly free: Spr[] = [];
  private readonly seen = new Set<EntityId>();

  constructor(private readonly factory: () => Spr) {}

  beginFrame(): void {
    this.seen.clear();
  }

  acquire(id: EntityId): Spr {
    let sprite = this.activeById.get(id);
    if (!sprite) {
      sprite = this.free.pop() ?? this.factory();
      sprite.setActive(true).setVisible(true);
      this.activeById.set(id, sprite);
    }
    this.seen.add(id);
    return sprite;
  }

  endFrame(): void {
    for (const [id, sprite] of this.activeById) {
      if (!this.seen.has(id)) {
        sprite.setActive(false).setVisible(false);
        this.activeById.delete(id);
        this.free.push(sprite);
      }
    }
  }
}
