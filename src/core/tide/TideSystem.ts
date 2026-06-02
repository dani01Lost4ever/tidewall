import { CellModifier, Terrain, assertNever } from '../types';
import type { Grid } from '../grid/Grid';
import type { EventBuffer } from '../events';

export type Waveform = 'sine' | 'triangle';

export interface TideConfig {
  /** Waterline boundary column at LOW tide (seaward; fewest cells flooded). Larger value. */
  readonly lowTideCol: number;
  /** Waterline boundary column at HIGH tide (inland; most cells flooded). Smaller value. */
  readonly highTideCol: number;
  readonly periodMs: number;
  readonly phaseMs: number;
  readonly waveform: Waveform;
}

/**
 * The tide. Fully deterministic and stateless w.r.t. time: the World owns the
 * only clock and passes it in, so `waterlineColAt(t)` and the per-cell terrain
 * are assertable at any t in headless tests. The TideSystem is the SOLE writer
 * of Cell.terrain.
 */
export class TideSystem {
  constructor(private readonly config: TideConfig) {}

  /** Waterline boundary column at LOW tide (read-only view of config, for HUD span math). */
  get lowTideCol(): number {
    return this.config.lowTideCol;
  }

  /** Waterline boundary column at HIGH tide (read-only view of config, for HUD span math). */
  get highTideCol(): number {
    return this.config.highTideCol;
  }

  /** Oscillator in [0,1]: 0 = low tide, 1 = high tide. Phase 0 starts at low tide. */
  private level01(clockMs: number): number {
    const { periodMs, phaseMs, waveform } = this.config;
    const raw = (((clockMs + phaseMs) % periodMs) + periodMs) % periodMs;
    const p = raw / periodMs;
    switch (waveform) {
      case 'sine':
        return 0.5 - 0.5 * Math.cos(2 * Math.PI * p);
      case 'triangle':
        return p < 0.5 ? p * 2 : 2 - p * 2;
      default:
        return assertNever(waveform);
    }
  }

  /** Continuous waterline column. Decreases (moves inland) as the tide rises. */
  waterlineColAt(clockMs: number): number {
    const { lowTideCol, highTideCol } = this.config;
    return lowTideCol + (highTideCol - lowTideCol) * this.level01(clockMs);
  }

  /** Writes current terrain into every cell, emitting terrainChanged on flips. */
  apply(clockMs: number, grid: Grid, events?: EventBuffer): void {
    const boundary = Math.floor(this.waterlineColAt(clockMs));
    grid.forEachCell((cell) => {
      const next = terrainFor(cell.modifier, cell.col, boundary);
      if (next !== cell.terrain) {
        cell.terrain = next;
        events?.emit({ type: 'terrainChanged', row: cell.row, col: cell.col });
      }
    });
  }
}

/** A Tidal cell floods when its column is at or seaward of the waterline boundary. */
function terrainFor(modifier: CellModifier, col: number, boundaryCol: number): Terrain {
  switch (modifier) {
    case CellModifier.Rock:
      return Terrain.Dry;
    case CellModifier.Pool:
      return Terrain.Flooded;
    case CellModifier.Tidal:
      return col >= boundaryCol ? Terrain.Flooded : Terrain.Dry;
    default:
      return assertNever(modifier);
  }
}
