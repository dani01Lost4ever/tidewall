import { describe, expect, it } from 'vitest';
import { type PixelSprite, rimCells } from './pixelArt';

/**
 * Headless geometry guard for the P3 bake-time rim-light pass (pure rimCells helper,
 * zero Phaser at module-eval time). rimCells returns exactly the FILLED cells on the
 * silhouette's TOP or LEFT edge — the footprint bakeSprite repaints with `rimLight`.
 * These tests lock the "top-left edge only" contract so the upper-left key light can't
 * silently start ringing the whole shape (which would look like a second outline).
 */

/** 4×4 fixture with a filled 2×2 block at columns/rows 1-2 (interior pixel at 2,2). */
const BLOCK_2X2: PixelSprite = {
  w: 4,
  h: 4,
  palette: { O: 0xffffff },
  rows: ['....', '.OO.', '.OO.', '....'],
};

/** 4×4 fixture with no filled cells at all. */
const EMPTY: PixelSprite = {
  w: 4,
  h: 4,
  palette: { O: 0xffffff },
  rows: ['....', '....', '....', '....'],
};

describe('rimCells (top-left edge only)', () => {
  it('returns exactly the top edge + left edge of a 2×2 block (corner counted once)', () => {
    // Top edge [1,1],[2,1] (their UP neighbour is out of the block) plus the left
    // edge [1,2] (its LEFT neighbour is transparent). The corner [1,1] is on both
    // the top and left edge but must appear exactly once. The interior-facing pixel
    // [2,2] (UP=[2,1] filled AND LEFT=[1,2] filled) must NOT be included.
    expect(rimCells(BLOCK_2X2)).toEqual([
      [1, 1],
      [2, 1],
      [1, 2],
    ]);
  });

  it('never includes the bottom-right interior pixel [2,2]', () => {
    expect(rimCells(BLOCK_2X2)).not.toContainEqual([2, 2]);
  });

  it('yields an empty set for a fully-transparent sprite', () => {
    expect(rimCells(EMPTY)).toEqual([]);
  });
});
