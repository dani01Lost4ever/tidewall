import type Phaser from 'phaser';
import type { World } from '../../core/World';
import { BOARD_ROWS, BOARD_X, GAME_HEIGHT, GAME_WIDTH, TILE } from '../../config/game';
import { Coords } from '../coords';
import { TEX } from '../sprites';
import { getTheme } from '../themes';

type TileSprite = Phaser.GameObjects.TileSprite;

/**
 * The animated environment behind the trapezoidal lawn: a pixel sand SHORE on the
 * left (wide enough to fill the wedge the keystone opens up behind the back rows),
 * ONE continuous scrolling water surface spanning the board + sea, and a per-row
 * foam waterline that follows the perspective. Dry sand tiles (depth 0) and the
 * shore (depth -1) cover the water; flooded cells + the tapered right/back edge
 * reveal it as open sea.
 */
export class AmbientRenderer {
  private readonly water: TileSprite;
  /** Sparse foam patches drifting over the water at a different speed (whitecaps). */
  private readonly whitecaps: TileSprite;
  /** Slow-drifting kelp/cloud silhouette behind the water (far-layer parallax). */
  private readonly kelp: TileSprite;
  /** One foam segment per lane, snapped to the waterline col in that row's
   *  perspective so the tide line follows the trapezoid (a stepped slant). */
  private readonly foamRows: TileSprite[] = [];
  /** Gentle wash at the lighthouse rock foot. */
  private readonly shoreFoam: TileSprite;
  /** Which foam frame the waterline currently shows (0 = TEX.foam, 1 = TEX.foamB). */
  private foamFrame = 0;

  constructor(scene: Phaser.Scene) {
    const bottom = Coords.boardBottomY();
    // Per-map re-skin: multiplicative tints over the baked ambient textures (the
    // active theme is set in GameScene.create before this renderer is built).
    const tint = getTheme().ambient;

    // Parallax/atmosphere plates confined to the SEA x-region, layered strictly
    // BELOW the water. Depth order: horizon(-6) < kelp(-4) < water(-2) < shore(-1).
    const seaCx = (BOARD_X + GAME_WIDTH) / 2;
    const seaW = GAME_WIDTH - BOARD_X;

    scene.add.image(seaCx, GAME_HEIGHT / 2, TEX.horizon).setDisplaySize(seaW, GAME_HEIGHT).setDepth(-6).setTint(tint.horizon);

    this.kelp = scene.add
      .tileSprite(seaCx, GAME_HEIGHT / 2, seaW, GAME_HEIGHT, TEX.kelp)
      .setDepth(-4)
      .setAlpha(0.5)
      .setTint(tint.kelp);

    // ONE continuous water surface behind the whole board + sea (depth -2).
    this.water = scene.add
      .tileSprite(seaCx, GAME_HEIGHT / 2, seaW, GAME_HEIGHT, TEX.water)
      .setDepth(-2)
      .setTint(tint.water);

    // Drifting whitecaps just above the water (still below the shore at -1 and the
    // board sand at 0), scrolled at a DIFFERENT speed so the foam never repeats in
    // lockstep with the swell — breaks the "all the same" read.
    this.whitecaps = scene.add
      .tileSprite(seaCx, GAME_HEIGHT / 2, seaW, GAME_HEIGHT, TEX.whitecap)
      .setDepth(-1.9)
      .setAlpha(0.6)
      .setTint(tint.whitecap);

    // Left SHORE (sand) — must cover the lighthouse strip AND the back-left WEDGE the
    // trapezoid opens up (the back row's left edge insets to backLeftX). A solid sand
    // band from x=0 to a hair past backLeftX, ABOVE the water (-1) so the wedge reads
    // as shore not sea. The board's never-flooded left columns (depth 0) always cover
    // this band's right edge, so the vertical seam never shows.
    const shoreRight = Coords.backLeftX() + 12;
    scene.add
      .tileSprite(shoreRight / 2, GAME_HEIGHT / 2, shoreRight, GAME_HEIGHT, TEX.sand)
      .setDepth(-1)
      .setTint(tint.sand);

    // Baked reef-bed plate over the lower shore strip (rocks + tide-pools): ABOVE the
    // shore sand (-1) and BEHIND the lighthouse rock (2). Bottom rides the front
    // baseline; transparent top lets the dry sand read up the strip.
    const reefH = Math.round(Coords.boardHeight() * 0.34);
    scene.add
      .image(BOARD_X / 2, bottom - reefH / 2, TEX.reef)
      .setDisplaySize(BOARD_X, reefH)
      .setDepth(-0.5)
      .setTint(tint.reef);

    // Per-row foam waterline: a thin foam segment per lane (above tiles + grid lines
    // at 0/1, below entities). Sized to the row's scale/height; positioned each frame
    // at the waterline col in that row's perspective. Hidden until the first update.
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      this.foamRows.push(
        scene.add
          .tileSprite(
            0,
            Coords.rowCenterY(row),
            Math.max(8, Math.round((TILE / 5) * Coords.rowScale(row))),
            Coords.cellHeight(row),
            TEX.foam,
          )
          .setDepth(5)
          .setAlpha(0.8)
          .setTint(tint.foam)
          .setVisible(false),
      );
    }

    // A gentle foam lap at the FOOT of the lighthouse's rocky outcrop — riding just
    // above the front baseline, thin + low-alpha so it's a subtle wet rim.
    this.shoreFoam = scene.add
      .tileSprite(BOARD_X / 2, bottom - 14, 150, Math.round(TILE / 9), TEX.foam)
      .setDepth(3)
      .setAlpha(0.4)
      .setTint(tint.foam);
  }

  /** Drives the ambient animation. Called every frame with real (view) delta. */
  update(world: World, dtMs: number): void {
    const t = dtMs / 16;
    this.water.tilePositionX -= 0.35 * t; // waves ripple shoreward
    this.water.tilePositionY += 0.14 * t; // and drift
    // Whitecaps drift slower and on a different vector, so foam patches cross the
    // swell rather than moving with it.
    this.whitecaps.tilePositionX -= 0.2 * t;
    this.whitecaps.tilePositionY += 0.05 * t;
    // Far-layer parallax: kelp/cloud plate drifts at ~1/4 the water's shoreward
    // speed so it reads as distant. The static horizon plate is never scrolled.
    this.kelp.tilePositionX -= 0.09 * t;
    this.kelp.tilePositionY += 0.02 * t;

    // Shimmer the foam by swapping the two baked crest frames on a slow, deterministic
    // cadence keyed off the sim clock (~every 500ms); only call setTexture on change.
    const frame = Math.floor(world.clockMs / 500) % 2;
    const swapped = frame !== this.foamFrame;
    if (swapped) {
      this.foamFrame = frame;
    }
    const tex = this.foamFrame === 0 ? TEX.foam : TEX.foamB;
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      const seg = this.foamRows[row];
      if (seg === undefined) {
        continue;
      }
      seg.tilePositionY += 0.6 * t;
      if (swapped) {
        seg.setTexture(tex);
      }
      seg.setX(Coords.colspaceToX(world.waterlineCol, row));
      seg.setVisible(true);
    }

    this.shoreFoam.tilePositionX -= 0.25 * t; // slow wash at the rock base
  }
}
