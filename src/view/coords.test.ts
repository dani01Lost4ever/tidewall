import { describe, expect, it } from 'vitest';
import { BOARD_COLS, BOARD_ROWS } from '../config/game';
import { BACK_SCALE, Coords, rowScale } from './coords';

/**
 * Headless guard for the col/row<->pixel map (coords.ts imports only config/game,
 * zero Phaser, so it runs in the node test env). The CORE assertion is the
 * roundtrip: pixelToCell(cellCenter(r,c)) must recover {row:r,col:c} for EVERY
 * cell. This is the click-to-place safety net — if the straight-edged trapezoidal
 * perspective (scaleAtY, baked into cellCenterX + the cumulative row bands) ever
 * drifts out of sync with the inverse band scan in pixelToCell, placement would
 * land on the wrong cell and THIS fails.
 */
describe('Coords roundtrip (pixelToCell inverts cellCenter)', () => {
  it('recovers the exact cell for the centre of every cell', () => {
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      for (let c = 0; c < BOARD_COLS; c += 1) {
        expect(Coords.pixelToCell(Coords.cellCenterX(c, r), Coords.cellCenterY(r))).toEqual({
          row: r,
          col: c,
        });
      }
    }
  });
});

describe('rowScale (per-row keystone scale)', () => {
  it('grows strictly toward the front (increasing with row index)', () => {
    for (let r = 1; r < BOARD_ROWS; r += 1) {
      expect(rowScale(r)).toBeGreaterThan(rowScale(r - 1));
    }
  });

  it('stays within the taper band (BACK_SCALE .. 1] at every row centre', () => {
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      expect(rowScale(r)).toBeGreaterThanOrEqual(BACK_SCALE);
      expect(rowScale(r)).toBeLessThanOrEqual(1);
    }
  });

  it('insets the back edge about the shared centre (back left edge > front left edge)', () => {
    expect(Coords.backLeftX()).toBeGreaterThan(Coords.frontLeftX());
  });
});

describe('straight column edges (no per-row steps)', () => {
  it('keeps each interior column boundary a single straight line top-to-bottom', () => {
    // A column boundary x(y) = colX(c, y) must be LINEAR in y (=> a straight edge,
    // not a staircase). Check the midpoint equals the average of the endpoints.
    const top = Coords.boardTopY();
    const bottom = Coords.boardBottomY();
    const mid = (top + bottom) / 2;
    for (let c = 1; c < BOARD_COLS; c += 1) {
      const avg = (Coords.colX(c, top) + Coords.colX(c, bottom)) / 2;
      expect(Coords.colX(c, mid)).toBeCloseTo(avg, 6);
    }
  });
});

describe('pixelToCell out-of-board contract', () => {
  it('returns null far outside the board in both directions', () => {
    expect(Coords.pixelToCell(-9999, -9999)).toBeNull();
    expect(Coords.pixelToCell(99999, 99999)).toBeNull();
  });

  it('maps 1px inside the back edge to row 0, and 1px above to null', () => {
    const x = Coords.cellCenterX(0, 0);
    expect(Coords.pixelToCell(x, Coords.boardTopY() + 1)?.row).toBe(0);
    expect(Coords.pixelToCell(x, Coords.boardTopY() - 1)).toBeNull();
  });

  it('maps 1px inside the front baseline to the front row, and 1px below to null', () => {
    const x = Coords.cellCenterX(0, BOARD_ROWS - 1);
    expect(Coords.pixelToCell(x, Coords.boardBottomY() - 1)?.row).toBe(BOARD_ROWS - 1);
    expect(Coords.pixelToCell(x, Coords.boardBottomY() + 1)).toBeNull();
  });
});
