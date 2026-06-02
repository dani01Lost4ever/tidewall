import { CellModifier, type EntityId } from '../types';
import { createCell, type Cell } from './Cell';

export interface CellModifierOverride {
  readonly row: number;
  readonly col: number;
  readonly modifier: CellModifier;
}

export interface GridConfig {
  readonly rows: number;
  readonly cols: number;
  /** Sparse overrides for non-Tidal cells (rocks, tide pools, future coastlines). */
  readonly modifiers?: readonly CellModifierOverride[];
}

export class Grid {
  readonly rows: number;
  readonly cols: number;
  private readonly cells: Cell[]; // row-major

  constructor(config: GridConfig) {
    this.rows = config.rows;
    this.cols = config.cols;
    this.cells = [];

    const overrides = new Map<number, CellModifier>();
    for (const o of config.modifiers ?? []) {
      overrides.set(o.row * this.cols + o.col, o.modifier);
    }

    for (let row = 0; row < this.rows; row += 1) {
      for (let col = 0; col < this.cols; col += 1) {
        const modifier = overrides.get(row * this.cols + col) ?? CellModifier.Tidal;
        this.cells.push(createCell(row, col, modifier));
      }
    }
  }

  inBounds(row: number, col: number): boolean {
    return row >= 0 && row < this.rows && col >= 0 && col < this.cols;
  }

  get(row: number, col: number): Cell | undefined {
    if (!this.inBounds(row, col)) return undefined;
    return this.cells[row * this.cols + col];
  }

  forEachCell(callback: (cell: Cell) => void): void {
    for (const cell of this.cells) {
      callback(cell);
    }
  }

  occupantAt(row: number, col: number): EntityId | null {
    return this.get(row, col)?.occupantId ?? null;
  }

  setOccupant(row: number, col: number, id: EntityId | null): void {
    const cell = this.get(row, col);
    if (cell) {
      cell.occupantId = id;
    }
  }

  /** The rider on a lilypad at this cell (lilypad/platform stacking), or null. */
  passengerAt(row: number, col: number): EntityId | null {
    return this.get(row, col)?.passengerId ?? null;
  }

  setPassenger(row: number, col: number, id: EntityId | null): void {
    const cell = this.get(row, col);
    if (cell) {
      cell.passengerId = id;
    }
  }
}
