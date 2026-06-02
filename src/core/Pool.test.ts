import { describe, expect, it } from 'vitest';
import { Pool } from './Pool';

describe('Pool', () => {
  it('reuses released objects without re-allocating', () => {
    let made = 0;
    const pool = new Pool<{ n: number }>(() => {
      made += 1;
      return { n: 0 };
    });

    const a = pool.acquire();
    expect(made).toBe(1);
    a.n = 5;
    pool.release(a);
    expect(pool.freeCount).toBe(1);

    const b = pool.acquire();
    expect(b).toBe(a); // same object recycled
    expect(made).toBe(1); // no new allocation
  });

  it('preallocates a batch', () => {
    const pool = new Pool<number[]>(() => []);
    pool.preallocate(4);
    expect(pool.freeCount).toBe(4);
  });
});
