import type Phaser from 'phaser';
import type { World } from '../../core/World';
import { Terrain } from '../../core/types';
import { BOARD_COLS, BOARD_ROWS } from '../../config/game';
import { Coords } from '../coords';
import { hash01 } from '../pixelArt';

// Flat sand cell colours: two checker tans + a per-row depth shade (back rows
// darker, brightening to the front) so the straight-edged lawn reads with
// front-to-back depth.
const DRY_A = 0xcbb68a;
const DRY_B = 0xc0ac80;
const BACK_SHADE = 0.86; // back-row brightness; ramps to 1 at the front row

// Procedural sand grain (restores the texture the flat quad fill would otherwise
// lose): a few deterministic specks per cell, half darker / half lighter than the
// cell tone, placed via bilinear interp of the cell's 4 corners so they stay
// INSIDE the trapezoid (inset from the edges so they never spill past the seams).
const SPECKLE_PER_CELL = 16;
const SPECKLE_INSET = 0.08;

/** Multiply a 0xRRGGBB colour's channels by `f` (capped at 255) for shade/grain. */
function shadeColor(color: number, f: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * f));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * f));
  const b = Math.min(255, Math.round((color & 0xff) * f));
  return (r << 16) | (g << 8) | b;
}

/**
 * Draws the dry board as STRAIGHT-EDGED trapezoid cells — one filled quad per cell
 * (two triangles), whose left/right sides follow the converging column lines (see
 * coords.ts). Because each cell is a real quad (not a fixed-width rectangle), the
 * board edges are clean diagonals with NO per-row stair-steps. Each cell gets a
 * sprinkle of deterministic sand grain so the lawn isn't flatly coloured. A flooded
 * cell is simply not drawn, revealing the continuous water surface behind the board
 * (AmbientRenderer). Re-rendered whenever the tide flips a cell (retint -> redraw).
 */
export class GridRenderer {
  private readonly world: World;
  private readonly fill: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, world: World) {
    this.world = world;
    this.fill = scene.add.graphics().setDepth(0);

    // Static converging grid lines (drawn once): straight column boundaries running
    // front-to-back, plus the foreshortened lane separators at each row edge.
    const lines = scene.add.graphics().setDepth(1);
    lines.lineStyle(1, 0x06202c, 0.12);
    const top = Coords.boardTopY();
    const bottom = Coords.boardBottomY();
    for (let col = 1; col < BOARD_COLS; col += 1) {
      lines.lineBetween(Coords.colX(col, top), top, Coords.colX(col, bottom), bottom);
    }
    for (let edge = 1; edge < BOARD_ROWS; edge += 1) {
      const y = Coords.rowEdgeY(edge);
      lines.lineBetween(Coords.colX(0, y), y, Coords.colX(BOARD_COLS, y), y);
    }

    this.retint();
  }

  /** Re-fill the dry cells as straight quads (+ sand grain); flooded cells are
   *  skipped so the water behind shows through. Cheap (<= 45 quads) so a full
   *  redraw per tide flip is fine. */
  retint(): void {
    this.fill.clear();
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      const yTop = Coords.rowEdgeY(row);
      const yBot = Coords.rowEdgeY(row + 1);
      const shade = BACK_SHADE + (1 - BACK_SHADE) * (row / (BOARD_ROWS - 1));
      const grain = Math.max(1, Math.round(2.6 * Coords.rowScale(row)));
      for (let col = 0; col < BOARD_COLS; col += 1) {
        if (this.world.grid.get(row, col)?.terrain === Terrain.Flooded) {
          continue;
        }
        const base = shadeColor((row + col) % 2 === 0 ? DRY_A : DRY_B, shade);
        const xTL = Coords.colX(col, yTop);
        const xTR = Coords.colX(col + 1, yTop);
        const xBL = Coords.colX(col, yBot);
        const xBR = Coords.colX(col + 1, yBot);
        this.fill.fillStyle(base, 1);
        this.fill.fillTriangle(xTL, yTop, xTR, yTop, xBR, yBot);
        this.fill.fillTriangle(xTL, yTop, xBR, yBot, xBL, yBot);

        // Sand grain: deterministic specks placed inside the trapezoid.
        for (let i = 0; i < SPECKLE_PER_CELL; i += 1) {
          const u = SPECKLE_INSET + (1 - 2 * SPECKLE_INSET) * hash01(col * 9 + i, row * 5 + i, 11);
          const v = SPECKLE_INSET + (1 - 2 * SPECKLE_INSET) * hash01(col * 9 + i, row * 5 + i, 23);
          const topX = xTL + (xTR - xTL) * u;
          const botX = xBL + (xBR - xBL) * u;
          const px = topX + (botX - topX) * v;
          const py = yTop + (yBot - yTop) * v;
          const tone = hash01(col + i, row + i, 31) < 0.5 ? 0.88 : 1.08;
          this.fill.fillStyle(shadeColor(base, tone), 0.5);
          this.fill.fillRect(px - grain / 2, py - grain / 2, grain, grain);
        }
      }
    }
  }
}
