/**
 * Generic free-list. Recycles entity objects so the simulation allocates
 * nothing per frame (no GC spikes). The pool reuses the OBJECT; callers must
 * assign a fresh id and re-initialise every field on acquire (see World spawns).
 */
export class Pool<T> {
  private readonly free: T[] = [];

  constructor(private readonly factory: () => T) {}

  acquire(): T {
    return this.free.pop() ?? this.factory();
  }

  release(item: T): void {
    this.free.push(item);
  }

  preallocate(count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.free.push(this.factory());
    }
  }

  get freeCount(): number {
    return this.free.length;
  }
}
