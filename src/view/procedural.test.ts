import { describe, expect, it } from 'vitest';
import {
  FOAM_H,
  FOAM_W,
  HORIZON_H,
  HORIZON_W,
  KELP_H,
  KELP_W,
  foamPixel,
  horizonPixel,
  kelpPixel,
} from './procedural';

/**
 * Headless guards for the P2 parallax plates (pure colour functions, zero Phaser
 * at module-eval time). The horizon plate must be TOTAL (never transparent) so it
 * fully backs the sea; the kelp/cloud tile must be SPARSE (mostly transparent) so
 * the live water shows through, and horizontally SEAMLESS (column 0 == column
 * KELP_W) so it never shows a wrap seam while scrolling.
 */
describe('horizonPixel (opaque distant-horizon plate)', () => {
  it('is non-null at a representative deep-sea pixel', () => {
    expect(horizonPixel(0, 170)).not.toBeNull();
  });

  it('never returns null anywhere on the plate (fully opaque)', () => {
    for (let y = 0; y < HORIZON_H; y += 1) {
      for (let x = 0; x < HORIZON_W; x += 1) {
        expect(horizonPixel(x, y)).not.toBeNull();
      }
    }
  });
});

describe('kelpPixel (sparse seamless silhouette)', () => {
  it('is mostly transparent so the water shows through', () => {
    let opaque = 0;
    for (let y = 0; y < KELP_H; y += 1) {
      for (let x = 0; x < KELP_W; x += 1) {
        if (kelpPixel(x, y) !== null) opaque += 1;
      }
    }
    // Comfortably under half the tile is painted (fronds + a couple of clouds).
    expect(opaque).toBeLessThan((KELP_W * KELP_H) / 2);
    expect(opaque).toBeGreaterThan(0);
  });

  it('wraps seamlessly: column 0 matches column KELP_W for every row', () => {
    for (let y = 0; y < KELP_H; y += 1) {
      expect(kelpPixel(0, y)).toEqual(kelpPixel(KELP_W, y));
    }
  });
});

describe('foamPixel (seamless baked foam strip)', () => {
  for (const frame of [0, 1] as const) {
    it(`frame ${String(frame)} wraps seamlessly: column 0 matches column FOAM_W for every row`, () => {
      // The fix for the "checkered foam": tiling reads cleanly only if the strip
      // is horizontally seamless. Asserting the exact wrap guards that contract.
      for (let y = 0; y < FOAM_H; y += 1) {
        expect(foamPixel(0, y, frame)).toEqual(foamPixel(FOAM_W, y, frame));
      }
    });
  }

  it('has an OPAQUE crest band (not the sparse-transparent look that checkered)', () => {
    // Every column must paint a contiguous crest near the top — the old 8×12 map
    // was ~70% transparent, which is what tiled into a grid. Count opaque pixels
    // in the top half: must be a solid majority, not a sprinkle.
    let opaqueTopHalf = 0;
    const half = Math.floor(FOAM_H / 2);
    for (let y = 0; y < half; y += 1) {
      for (let x = 0; x < FOAM_W; x += 1) {
        if (foamPixel(x, y, 0) !== null) opaqueTopHalf += 1;
      }
    }
    // A crest band a few px tall across the full width dominates the top half.
    expect(opaqueTopHalf).toBeGreaterThan(FOAM_W * 2);
  });

  it('fades to transparent toward the bottom of the strip', () => {
    // The bottom row must be fully transparent so the foam reads as a waterline
    // edge (not a solid block) when tiled vertically.
    for (let x = 0; x < FOAM_W; x += 1) {
      expect(foamPixel(x, FOAM_H - 1, 0)).toBeNull();
    }
  });
});
