import { BOARD_COLS, BOARD_ROWS, BOARD_X, GAME_HEIGHT, HUD_TOP_H, PALETTE_H, TILE } from '../config/game';

/**
 * The single place that maps the core's LOGICAL (row,col)/colspace to screen
 * pixels.
 *
 * FAKE 3/4 "LAWN" PERSPECTIVE (Plants-vs-Zombies-style), with STRAIGHT edges. The
 * board is a trapezoid: full width at the FRONT (front-row baseline) tapering to
 * BACK_SCALE at the back. The taper is driven by a horizontal scale that is LINEAR
 * IN SCREEN-Y — `scaleAtY(y)`. Because it's linear in y, every column boundary
 * x = CENTER_X + k·scaleAtY(y) is a STRAIGHT line from front to back (no per-row
 * steps — the stair-stepped "pyramid" look came from giving each row a single
 * constant width). Rows also foreshorten: back rows are SHORTER (height ∝ scale).
 *
 * INVERTIBILITY (the click-to-place safety net, asserted by coords.test.ts):
 * pixelToCell recovers the row by a cumulative band scan, then the col by undoing
 * scaleAtY at the CLICKED y — the exact inverse of cellCenterX/cellCenterY at cell
 * centres (where scaleAtY(centreY) === the per-row scale used to place the cell).
 *
 * ORIENTATION INVARIANT (mirrors core/types.ts):
 *   col 0 -> lighthouse (left); increasing col -> seaward (right).
 *   colspaceToX(0,row) is the row's lighthouse edge; colspaceToX(BOARD_COLS,row)
 *   its sea edge.
 */
export interface CellCoord {
  readonly row: number;
  readonly col: number;
}

/** Horizontal scale of the BACK edge relative to the full-width FRONT edge. < 1
 *  narrows the lawn toward the back — the single knob for taper strength. */
export const BACK_SCALE = 0.72;

/** The board fills the gap between the HUD top bar and the bottom palette EXACTLY,
 *  so no sea shows above the back row or below the front row (the bars, drawn on
 *  top by HudScene, meet the board edges). */
const BOARD_TOP = HUD_TOP_H;
const BOARD_BOTTOM = GAME_HEIGHT - PALETTE_H;
const PERSP_SPAN = BOARD_BOTTOM - BOARD_TOP;

/** The horizontal vanishing axis: the front edge is full width, centred here. */
const CENTER_X = BOARD_X + (BOARD_COLS * TILE) / 2;

/** Relative row height (back rows shorter — height ∝ scale), normalised below. */
function rowRel(row: number): number {
  return BACK_SCALE + (1 - BACK_SCALE) * (row / (BOARD_ROWS - 1));
}
const REL_SUM = ((): number => {
  let s = 0;
  for (let r = 0; r < BOARD_ROWS; r += 1) {
    s += rowRel(r);
  }
  return s;
})();

/** Foreshortened on-screen height of a row, scaled so all rows fill PERSP_SPAN. */
function rowHeightPx(row: number): number {
  return (PERSP_SPAN * rowRel(row)) / REL_SUM;
}

/** Y of a row-band edge (edge 0 = back/top … edge BOARD_ROWS = front baseline). */
function rowEdgeY(edge: number): number {
  let y = BOARD_TOP;
  for (let r = 0; r < edge; r += 1) {
    y += rowHeightPx(r);
  }
  return y;
}

/** Horizontal scale at screen-y `y` — LINEAR, so column boundaries are straight
 *  lines: BACK_SCALE at the back edge, 1 at the front baseline. */
function scaleAtY(y: number): number {
  return BACK_SCALE + ((1 - BACK_SCALE) * (y - BOARD_TOP)) / PERSP_SPAN;
}

function rowCenterY(row: number): number {
  return (rowEdgeY(row) + rowEdgeY(row + 1)) / 2;
}

/** Per-row scale (at the row's centre) — drives cell placement + entity sizing. */
export function rowScale(row: number): number {
  return scaleAtY(rowCenterY(row));
}

export const Coords = {
  rowScale,
  cellCenterX(col: number, row: number): number {
    return CENTER_X + (col + 0.5 - BOARD_COLS / 2) * TILE * rowScale(row);
  },
  cellCenterY(row: number): number {
    return rowCenterY(row);
  },
  rowCenterY,
  cellWidth(row: number): number {
    return TILE * rowScale(row);
  },
  cellHeight(row: number): number {
    return rowHeightPx(row);
  },
  /** Map a continuous colspace x (enemies, projectiles) to a pixel x for its row. */
  colspaceToX(x: number, row: number): number {
    return CENTER_X + (x - BOARD_COLS / 2) * TILE * rowScale(row);
  },
  /** X of column boundary `col` (0..BOARD_COLS) at an arbitrary screen-y — used to
   *  draw the STRAIGHT cell quads + converging grid lines. */
  colX(col: number, y: number): number {
    return CENTER_X + (col - BOARD_COLS / 2) * TILE * scaleAtY(y);
  },
  /** Y of a row-band edge (0..BOARD_ROWS) — the cell quad top/bottom. */
  rowEdgeY(edge: number): number {
    return rowEdgeY(edge);
  },
  /** FULL (front-edge) board width — the layout constant the HUD aligns to. */
  boardWidth(): number {
    return BOARD_COLS * TILE;
  },
  boardHeight(): number {
    return PERSP_SPAN;
  },
  boardTopY(): number {
    return BOARD_TOP;
  },
  boardBottomY(): number {
    return BOARD_BOTTOM;
  },
  /** Left edge of the NARROWEST (back) edge — how far the shore wedge reaches in. */
  backLeftX(): number {
    return CENTER_X - (BOARD_COLS / 2) * TILE * BACK_SCALE;
  },
  /** Left edge of the WIDEST (front) edge (= BOARD_X). */
  frontLeftX(): number {
    return CENTER_X - (BOARD_COLS / 2) * TILE;
  },
  /**
   * Inverse: which cell does a pixel fall in? null outside the trapezoid. Scans the
   * cumulative row bands to recover the row, then undoes scaleAtY at the CLICKED y
   * (the column boundaries at that y) to recover the col — the exact inverse of
   * cellCenterX/cellCenterY at cell centres (asserted by coords.test.ts).
   */
  pixelToCell(px: number, py: number): CellCoord | null {
    if (py < BOARD_TOP || py >= BOARD_BOTTOM) {
      return null;
    }
    let row = -1;
    let top = BOARD_TOP;
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      const bottom = top + rowHeightPx(r);
      if (py >= top && py < bottom) {
        row = r;
        break;
      }
      top = bottom;
    }
    if (row < 0) {
      return null;
    }
    const xcont = (px - CENTER_X) / (TILE * scaleAtY(py)) + BOARD_COLS / 2;
    const col = Math.floor(xcont);
    if (col < 0 || col >= BOARD_COLS) {
      return null;
    }
    return { row, col };
  },
};
