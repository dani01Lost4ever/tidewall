import type { EntityId } from './types';

/**
 * Monotonic id allocator. Ids are NEVER reused, even when the backing entity
 * object is recycled through a Pool — the pool reuses memory, not identity.
 * This keeps the view's id->sprite binding from ever pointing at a stale entity.
 */
export class IdAllocator {
  private next = 1;

  allocate(): EntityId {
    const id = this.next as EntityId;
    this.next += 1;
    return id;
  }
}
