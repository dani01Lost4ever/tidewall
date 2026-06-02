import { describe, expect, it } from 'vitest';
import { Grid } from './Grid';
import { CellModifier, type EntityId } from '../types';

describe('Grid', () => {
  it('reports bounds and returns cells by position', () => {
    const grid = new Grid({ rows: 5, cols: 9 });
    expect(grid.inBounds(0, 0)).toBe(true);
    expect(grid.inBounds(4, 8)).toBe(true);
    expect(grid.inBounds(5, 0)).toBe(false);
    expect(grid.inBounds(0, 9)).toBe(false);
    expect(grid.inBounds(-1, 0)).toBe(false);
    expect(grid.get(5, 0)).toBeUndefined();
    expect(grid.get(2, 3)?.row).toBe(2);
    expect(grid.get(2, 3)?.col).toBe(3);
  });

  it('sets and clears occupancy', () => {
    const grid = new Grid({ rows: 1, cols: 3 });
    expect(grid.occupantAt(0, 0)).toBeNull();
    grid.setOccupant(0, 0, 7 as EntityId);
    expect(grid.occupantAt(0, 0)).toBe(7);
    grid.setOccupant(0, 0, null);
    expect(grid.occupantAt(0, 0)).toBeNull();
  });

  it('applies sparse modifier overrides, defaulting the rest to Tidal', () => {
    const grid = new Grid({
      rows: 1,
      cols: 3,
      modifiers: [{ row: 0, col: 2, modifier: CellModifier.Rock }],
    });
    expect(grid.get(0, 2)?.modifier).toBe(CellModifier.Rock);
    expect(grid.get(0, 0)?.modifier).toBe(CellModifier.Tidal);
  });
});
