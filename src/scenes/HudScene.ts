import Phaser from 'phaser';
import type { World } from '../core/World';
import type { DefenderDef } from '../core/content';
import { BOARD_X, FONT, GAME_HEIGHT, GAME_WIDTH, HUD_TOP_H, PALETTE_H } from '../config/game';
import { Coords } from '../view/coords';
import { COLORS } from '../view/palette';
import { TEX, defenderTexture } from '../view/sprites';
import { getSelectedDefender, setSelectedDefender } from '../ui/selection';
import { getCoins, getBombs } from '../ui/economyStore';
import { isBombArmed, setBombArmed } from '../ui/itemArm';
import type { GameScene } from './GameScene';

type Rect = Phaser.GameObjects.Rectangle;

interface PaletteButton {
  readonly defId: string;
  readonly cost: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bg: Rect;
  // Left-anchored fill that grows to the full card width as pearls reach cost —
  // a recharge/affordability sweep laid over the card.
  readonly sweep: Rect;
}

/**
 * Parallel overlay scene: a pure reader of the World (handed in by reference at
 * launch). Solid top and bottom bars frame the board; shows pearls, the tide
 * gauge, wave progress, and the defender palette. Writes only UI selection.
 */
export class HudScene extends Phaser.Scene {
  private world!: World;
  private pearlText!: Phaser.GameObjects.Text;
  private coinText!: Phaser.GameObjects.Text;
  private crabText!: Phaser.GameObjects.Text;
  private nextText!: Phaser.GameObjects.Text;
  private tideText!: Phaser.GameObjects.Text;
  private tideMarker!: Rect;
  private floodOverlay!: Rect;
  // Boss healthbar (hidden until an isBoss enemy is on the field). PvZ-style bar
  // just under the top bar; a pure reader of world.enemies in update().
  private bossBarBg!: Rect;
  private bossBarFill!: Rect;
  private bossLabel!: Phaser.GameObjects.Text;
  private bossBarW = 0;
  private pearlIcon!: Phaser.GameObjects.Image;
  private buttons: PaletteButton[] = [];
  // One-use BOMB item card — a leading slot in the palette bar (PvZ items-beside-
  // plants). Clicking it arms a bomb (see ui/itemArm); GameScene deploys on click.
  private bombButton: { x: number; y: number; w: number; h: number; bg: Rect; countText: Phaser.GameObjects.Text } | undefined;
  // Last-seen pearl balance, so update() can detect an increase and pulse the
  // counter. The HUD must self-derive this — GameScene drains the event buffer,
  // so listening here would double-drain it.
  private lastPearls = 0;

  constructor() {
    super('Hud');
  }

  init(data: object): void {
    this.world = (data as { world: World }).world;
    this.buttons = [];
  }

  create(): void {
    // Top bar.
    this.add.rectangle(GAME_WIDTH / 2, HUD_TOP_H / 2, GAME_WIDTH, HUD_TOP_H, COLORS.hudBar).setDepth(0);
    this.add.rectangle(GAME_WIDTH / 2, HUD_TOP_H, GAME_WIDTH, 3, COLORS.hudButtonStroke).setDepth(0);

    // Pearls (icon + count). Keep the icon by reference so it can pulse on gain.
    this.pearlIcon = this.add.image(34, 40, TEX.pearl).setDisplaySize(42, 42).setDepth(1);
    this.pearlText = this.makeText(66, 18, FONT.lg, COLORS.textPrimary);
    this.lastPearls = this.world.economy.pearls;

    // Meta-coin wallet on a SECOND line (left), gold so it reads distinct from the
    // cyan pearl count. A self-derived read (NO event listener — GameScene drains
    // the buffer); coins only change at level-end, so create()+update() suffices.
    this.add.image(34, 78, TEX.coin).setDisplaySize(34, 34).setDepth(1);
    this.coinText = this.makeText(66, 64, FONT.md, '#f6e96b');

    // Wave progress (right): enemies remaining out of the wave total, with a
    // live countdown to the next spawn underneath.
    this.crabText = this.makeText(GAME_WIDTH - 72, 18, FONT.lg, COLORS.textPrimary).setOrigin(1, 0);
    this.nextText = this.makeText(GAME_WIDTH - 72, 64, FONT.sm, COLORS.textDim).setOrigin(1, 0);

    // Pause button (top-right corner): a small panel with the ❚❚ glyph drawn as two
    // bars. Tapping it pauses the Game (frozen sim) and opens its Resume/Restart/
    // Exit overlay — the Game owns that state, so we just toggle it via scene.get.
    const pbX = GAME_WIDTH - 30;
    const pbY = 30;
    const pauseBg = this.add
      .rectangle(pbX, pbY, 38, 38, COLORS.hudButton)
      .setStrokeStyle(2, COLORS.hudButtonStroke)
      .setDepth(3)
      .setInteractive({ useHandCursor: true });
    this.add.rectangle(pbX - 6, pbY, 6, 18, 0xeaf6ff).setDepth(4);
    this.add.rectangle(pbX + 6, pbY, 6, 18, 0xeaf6ff).setDepth(4);
    pauseBg.on('pointerover', () => pauseBg.setFillStyle(COLORS.hudButtonActive));
    pauseBg.on('pointerout', () => pauseBg.setFillStyle(COLORS.hudButton));
    pauseBg.on('pointerup', () => {
      (this.scene.get('Game') as GameScene).togglePause();
    });

    // Tide gauge: a base bar split into a dry (tan, left) and flooded (teal,
    // right) zone. The flooded overlay's width tracks the live waterline so the
    // coloured zone grows inland as the tide rises. The marker slides on top.
    const boardW = Coords.boardWidth();
    this.tideText = this.makeText(GAME_WIDTH / 2, 12, FONT.md, COLORS.textDim).setOrigin(0.5, 0);
    this.add.rectangle(BOARD_X + boardW / 2, 88, boardW, 8, COLORS.tideGaugeDry).setDepth(1);
    this.floodOverlay = this.add
      .rectangle(BOARD_X + boardW, 88, 0, 8, COLORS.tideGaugeFlooded)
      .setOrigin(1, 0.5)
      .setDepth(1);
    this.makeText(BOARD_X - 8, 72, FONT.xs, COLORS.textDim).setOrigin(1, 0).setText('HIGH');
    this.makeText(BOARD_X + boardW + 8, 72, FONT.xs, COLORS.textDim).setText('LOW');
    this.tideMarker = this.add.rectangle(BOARD_X, 88, 12, 34, COLORS.waterEdge).setDepth(2);

    // Boss healthbar — created hidden; shown by update() whenever an isBoss enemy
    // is on the field. Sits just under the top bar, spanning ~half the board.
    const bossW = Math.round(boardW * 0.55);
    const bossY = HUD_TOP_H + 22;
    this.bossBarW = bossW;
    this.bossBarBg = this.add
      .rectangle(GAME_WIDTH / 2, bossY, bossW + 6, 22, COLORS.hudBevelDark)
      .setStrokeStyle(2, COLORS.cellStroke)
      .setDepth(60)
      .setVisible(false);
    this.bossBarFill = this.add
      .rectangle(GAME_WIDTH / 2 - bossW / 2, bossY, bossW, 16, 0xff5a3a)
      .setOrigin(0, 0.5)
      .setDepth(61)
      .setVisible(false);
    this.bossLabel = this.add
      .text(GAME_WIDTH / 2, bossY, '', { fontFamily: 'monospace', fontStyle: 'bold', fontSize: FONT.xs, color: '#ffe1d6' })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(62)
      .setVisible(false);

    // Bottom palette bar (solid, so the water surface never shows through).
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT - PALETTE_H / 2, GAME_WIDTH, PALETTE_H, COLORS.hudBar).setDepth(0);
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT - PALETTE_H, GAME_WIDTH, 3, COLORS.hudButtonStroke).setDepth(0);

    this.buildPalette();

    // Tide marker "breathe": a tiny perpetual yoyo pulse so the gauge reads alive.
    this.tweens.add({
      targets: this.tideMarker,
      scaleY: 1.16,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
  }

  update(): void {
    const pearls = this.world.economy.pearls;
    this.pearlText.setText(String(pearls));
    // Pearl gain pulse: derived from the balance delta (NOT an event listener,
    // since GameScene already drains the buffer). Pop the icon + count on a gain.
    if (pearls > this.lastPearls) {
      this.pulsePearls();
    }
    this.lastPearls = pearls;
    // Live meta-coin balance (cheap read of the session wallet; no buffer drain).
    this.coinText.setText(String(getCoins()));
    if (this.world.endless) {
      // Endless survival: no fixed total — show the current STORM + enemies on field.
      this.crabText.setText(`STORM ${String(this.world.currentStorm)}`);
      this.nextText.setText(`${String(this.world.enemies.size)} on the shore`);
    } else {
      this.crabText.setText(`ENEMIES ${String(this.world.enemiesLeft)}/${String(this.world.waveTotal)}`);
      // Countdown to the next spawn (the getter is pure; the clock read is here in
      // the view). Hits 0 exactly on the spawn step; reads FINAL PUSH after the last.
      const next = this.world.nextSpawnMs;
      this.nextText.setText(
        next !== null ? `NEXT IN ${String(Math.max(0, Math.ceil((next - this.world.clockMs) / 1000)))}s` : 'FINAL PUSH',
      );
    }

    this.tideText.setText(`~ TIDE ${this.world.tideRising ? 'RISING' : 'FALLING'} ~`);
    const { lowTideCol, highTideCol } = this.world.tide;
    const span = lowTideCol - highTideCol;
    const t = span === 0 ? 0 : (this.world.waterlineCol - highTideCol) / span;
    const boardW = Coords.boardWidth();
    this.tideMarker.setX(BOARD_X + t * boardW);
    // Flooded zone = cols at/seaward of the waterline: from the marker to the
    // right (LOW/seaward) edge. Widest at high tide, vanishes at low tide.
    this.floodOverlay.setSize(Math.max(0, (1 - t) * boardW), 8);
    this.updateBossBar();
    this.refreshButtons();
  }

  /** Show/refresh the boss healthbar from the first isBoss enemy on the field (the
   *  core marks it; we never branch the sim on it). Hidden when none is present. */
  private updateBossBar(): void {
    let hp = -1;
    let maxHp = 0;
    for (const e of this.world.enemies.values()) {
      if (e.isBoss) {
        hp = e.hp;
        maxHp = e.maxHp;
        break;
      }
    }
    const show = hp >= 0 && maxHp > 0;
    this.bossBarBg.setVisible(show);
    this.bossBarFill.setVisible(show);
    this.bossLabel.setVisible(show);
    if (!show) {
      return;
    }
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    this.bossBarFill.setSize(ratio * this.bossBarW, 16);
    this.bossBarFill.setFillStyle(ratio > 0.5 ? 0xff7a3a : 0xff2a2a);
    this.bossLabel.setText(`BOSS  ${String(Math.max(0, Math.ceil(hp)))} / ${String(maxHp)}`);
  }

  private makeText(x: number, y: number, size: string, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, '', { fontFamily: 'monospace', fontSize: size, color })
      .setResolution(2)
      .setDepth(1);
  }

  /** Pop the pearl icon + count (1 -> 1.18 -> 1 over 180ms) when pearls increase. */
  private pulsePearls(): void {
    this.tweens.add({
      targets: [this.pearlIcon, this.pearlText],
      scaleX: 1.18,
      scaleY: 1.18,
      duration: 90,
      yoyo: true,
      ease: 'Quad.Out',
    });
  }

  private buildPalette(): void {
    // Width-aware layout: size buttons so the whole row fits inside GAME_WIDTH no
    // matter how many defenders the DECK offers (e.g. 5 -> ~206px each). The deck
    // subset is the single source of truth — the World read-model (paletteDefs)
    // returns the deck in authoring order, or the FULL roster when no deck is set,
    // and the placement filter enforces the same set (belt and suspenders).
    const defs: readonly DefenderDef[] = this.world.paletteDefs;
    const n = defs.length;
    this.bombButton = undefined;
    // Degenerate guard: an empty deck yields no cards (unreachable once a
    // min-deck-size is enforced upstream, but safe — avoids a divide-by-zero).
    if (n === 0) return;
    const slots = n + 1; // +1 leading slot for the one-use BOMB item
    const gap = 18;
    const sideMargin = 24;
    // Cap card width so a 1-card deck is not grotesquely wide (cosmetic).
    const buttonW = Math.min(240, Math.floor((GAME_WIDTH - 2 * sideMargin - (slots - 1) * gap) / slots));
    const buttonH = 90;
    const total = slots * buttonW + (slots - 1) * gap;
    let left = (GAME_WIDTH - total) / 2;
    const centerY = GAME_HEIGHT - PALETTE_H / 2;

    // Leading BOMB item card (slot 0). Clicking arms a held bomb (no-op at 0).
    {
      const centerX = left + buttonW / 2;
      const bg = this.add
        .rectangle(centerX, centerY, buttonW, buttonH, COLORS.hudButton)
        .setStrokeStyle(2, COLORS.hudButtonStroke)
        .setDepth(1);
      this.add.image(left + 34, centerY, TEX.bomb).setDisplaySize(48, 48).setDepth(3);
      const countText = this.add
        .text(left + 62, centerY, 'Bomb\nx0', {
          fontFamily: 'monospace',
          fontSize: FONT.xs,
          color: '#ffffff',
          lineSpacing: 6,
        })
        .setOrigin(0, 0.5)
        .setResolution(2)
        .setDepth(3);
      this.bombButton = { x: centerX - buttonW / 2, y: centerY - buttonH / 2, w: buttonW, h: buttonH, bg, countText };
      left += buttonW + gap;
    }

    for (const def of defs) {
      const centerX = left + buttonW / 2;
      const cardLeft = centerX - buttonW / 2;
      const cardRight = centerX + buttonW / 2;
      const cardTop = centerY - buttonH / 2;
      const cardBottom = centerY + buttonH / 2;
      const bg = this.add
        .rectangle(centerX, centerY, buttonW, buttonH, COLORS.hudButton)
        .setStrokeStyle(2, COLORS.hudButtonStroke)
        .setDepth(1);

      // Affordability/recharge sweep: a left-anchored fill (origin (0,0.5)) whose
      // width is driven each frame in refreshButtons to pearls/cost * buttonW.
      const sweep = this.add
        .rectangle(cardLeft, centerY, 0, buttonH - 4, COLORS.hudButtonSelected, 0.22)
        .setOrigin(0, 0.5)
        .setDepth(1);

      // Bevel: a light line along the top + left edges and a dark line along the
      // bottom + right edges, for a tactile, raised look.
      this.add.rectangle(centerX, cardTop, buttonW, 2, COLORS.hudBevelLight).setDepth(2);
      this.add.rectangle(cardLeft, centerY, 2, buttonH, COLORS.hudBevelLight).setDepth(2);
      this.add.rectangle(centerX, cardBottom, buttonW, 2, COLORS.hudBevelDark).setDepth(2);
      this.add.rectangle(cardRight, centerY, 2, buttonH, COLORS.hudBevelDark).setDepth(2);

      this.add.image(left + 34, centerY, defenderTexture(def.id)).setDisplaySize(54, 54).setDepth(3);
      this.add
        .text(left + 62, centerY, `${def.name}\n${String(def.cost)}p`, {
          fontFamily: 'monospace',
          fontSize: FONT.xs,
          color: '#ffffff',
          lineSpacing: 6,
        })
        .setOrigin(0, 0.5)
        .setResolution(2)
        .setDepth(3);

      this.buttons.push({
        defId: def.id,
        cost: def.cost,
        x: centerX - buttonW / 2,
        y: centerY - buttonH / 2,
        w: buttonW,
        h: buttonH,
        bg,
        sweep,
      });
      left += buttonW + gap;
    }
  }

  private refreshButtons(): void {
    // Bomb item card: live count, dim at zero, highlighted while armed.
    if (this.bombButton) {
      const armed = isBombArmed();
      this.bombButton.countText.setText(`Bomb\nx${String(getBombs())}`);
      this.bombButton.bg.setAlpha(getBombs() > 0 ? 1 : 0.4);
      this.bombButton.bg.setStrokeStyle(armed ? 3 : 2, armed ? COLORS.hudButtonSelected : COLORS.hudButtonStroke);
      this.bombButton.bg.setFillStyle(armed ? COLORS.hudButtonActive : COLORS.hudButton);
    }
    const selected = getSelectedDefender();
    const pearls = this.world.economy.pearls;
    for (const button of this.buttons) {
      const affordable = pearls >= button.cost;
      button.bg.setAlpha(affordable ? 1 : 0.45);
      // Affordability/recharge sweep: a left-anchored fill that grows to the full
      // card width as pearls reach cost (reads full once affordable).
      const ratio = button.cost > 0 ? Math.min(1, pearls / button.cost) : 1;
      button.sweep.setSize(ratio * button.w, button.sweep.height);
      button.sweep.setAlpha(affordable ? 1 : 0.45);
      if (button.defId === selected) {
        button.bg.setStrokeStyle(3, COLORS.hudButtonSelected);
        button.bg.setFillStyle(COLORS.hudButtonActive);
      } else {
        button.bg.setStrokeStyle(2, COLORS.hudButtonStroke);
        button.bg.setFillStyle(COLORS.hudButton);
      }
    }
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const px = pointer.worldX;
    const py = pointer.worldY;
    // Bomb item: arm/disarm a held bomb (mutually exclusive with a defender pick).
    if (this.bombButton) {
      const b = this.bombButton;
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        if (getBombs() > 0) {
          setBombArmed(!isBombArmed());
          setSelectedDefender(null);
        }
        return;
      }
    }
    for (const button of this.buttons) {
      if (px >= button.x && px <= button.x + button.w && py >= button.y && py <= button.y + button.h) {
        setSelectedDefender(getSelectedDefender() === button.defId ? null : button.defId);
        setBombArmed(false);
        return;
      }
    }
  }
}
