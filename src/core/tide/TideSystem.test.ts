import { describe, expect, it } from 'vitest';
import { TideSystem, type TideConfig } from './TideSystem';
import { Grid } from '../grid/Grid';
import { CellModifier, Terrain } from '../types';
import { EventBuffer } from '../events';

const cfg: TideConfig = {
  lowTideCol: 9,
  highTideCol: 2,
  periodMs: 8000,
  phaseMs: 0,
  waveform: 'sine',
};

describe('TideSystem', () => {
  it('starts at low tide (waterline seaward) at t=0', () => {
    const tide = new TideSystem(cfg);
    expect(tide.waterlineColAt(0)).toBeCloseTo(9);
  });

  it('reaches high tide at half period', () => {
    const tide = new TideSystem(cfg);
    expect(tide.waterlineColAt(4000)).toBeCloseTo(2);
  });

  it('is periodic', () => {
    const tide = new TideSystem(cfg);
    expect(tide.waterlineColAt(8000)).toBeCloseTo(tide.waterlineColAt(0));
  });

  it('all cells dry at low tide', () => {
    const tide = new TideSystem(cfg);
    const grid = new Grid({ rows: 1, cols: 9 });
    tide.apply(0, grid);
    for (let col = 0; col < 9; col += 1) {
      expect(grid.get(0, col)?.terrain).toBe(Terrain.Dry);
    }
  });

  it('floods high columns first; columns below the boundary stay dry', () => {
    const tide = new TideSystem(cfg);
    const grid = new Grid({ rows: 1, cols: 9 });
    tide.apply(4000, grid); // high tide -> boundary floor(2) = 2
    expect(grid.get(0, 1)?.terrain).toBe(Terrain.Dry);
    expect(grid.get(0, 2)?.terrain).toBe(Terrain.Flooded);
    expect(grid.get(0, 8)?.terrain).toBe(Terrain.Flooded);
  });

  it('Rock stays Dry and Pool stays Flooded regardless of tide', () => {
    const tide = new TideSystem(cfg);
    const grid = new Grid({
      rows: 1,
      cols: 9,
      modifiers: [
        { row: 0, col: 8, modifier: CellModifier.Rock }, // would otherwise flood
        { row: 0, col: 0, modifier: CellModifier.Pool }, // would otherwise be dry
      ],
    });
    tide.apply(4000, grid); // high tide
    expect(grid.get(0, 8)?.terrain).toBe(Terrain.Dry);
    expect(grid.get(0, 0)?.terrain).toBe(Terrain.Flooded);
  });

  it('emits terrainChanged only when a cell flips', () => {
    const tide = new TideSystem(cfg);
    const grid = new Grid({ rows: 1, cols: 9 });
    const events = new EventBuffer();

    tide.apply(0, grid, events); // already all dry -> no flips
    expect(events.length).toBe(0);

    tide.apply(4000, grid, events); // some cells flood
    const drained = events.drain();
    expect(drained.length).toBeGreaterThan(0);
    expect(drained.every((e) => e.type === 'terrainChanged')).toBe(true);
  });

  it('triangle waveform also peaks at half period', () => {
    const tri = new TideSystem({ ...cfg, waveform: 'triangle' });
    expect(tri.waterlineColAt(0)).toBeCloseTo(9);
    expect(tri.waterlineColAt(4000)).toBeCloseTo(2);
  });
});
