import Phaser from 'phaser';
import { FONT, GAME_HEIGHT, GAME_WIDTH } from '../config/game';
import { COLORS } from '../view/palette';
import { TEX } from '../view/sprites';
import { getCoins } from '../ui/economyStore';
import {
  type BeachPlotView,
  getBeachPlots,
  harvestPlot,
  persistBeach,
  tickBeach,
  upgradePlot,
} from '../ui/beachStore';

const BUTTON_BG = '#1c5a7a';
const BUTTON_BG_HOVER = '#2f7ba3';
// Beach palette: warm sand bed, a shallow sea band above it, tide-pool water.
const SAND = 0xcdb98a;
const SAND_DARK = 0xb89e6e; // pool rim / shading
const SEA = 0x2f6f93;
const POOL = 0x3a93a8; // tide-pool water
const POOL_HOVER = 0x52b3c6;

/** A laid-out garden plot: bounds + the mutable display objects refreshed each tick.
 *  `bg` is the tide-pool ellipse (the harvest tap-target); the plant icon sits in it. */
interface PlotCard {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bg: Phaser.GameObjects.Ellipse;
  readonly icon: Phaser.GameObjects.Image;
  readonly levelText: Phaser.GameObjects.Text;
  readonly rateText: Phaser.GameObjects.Text;
  readonly pendingText: Phaser.GameObjects.Text;
  readonly button: Phaser.GameObjects.Text;
}

/**
 * I6 idle "tide garden". A VIEW-only screen (no World/sim): each plot is a tide pool
 * you PLANT then UPGRADE with coins; planted plots earn coins continuously (capped
 * offline) and you TAP a plot to harvest its pending coins. All state + the wall
 * clock live in beachStore (the accrual math is the pure, tested beachMath); this
 * scene only renders the snapshot and routes taps. Reachable from MenuScene; BACK
 * returns there, banking accrued coins on the way out.
 */
export class BeachScene extends Phaser.Scene {
  private cards: PlotCard[] = [];
  private coinText!: Phaser.GameObjects.Text;

  constructor() {
    // A missing key is a runtime-only failure the gate does NOT catch — set it.
    super('Beach');
  }

  create(): void {
    this.cards = [];
    this.cameras.main.setBackgroundColor(COLORS.background);
    const cx = GAME_WIDTH / 2;

    // ---- Beach backdrop: dusk sky (top, for the title) → shallow sea → foam line
    // → a warm SAND BED filling the lower ~55% where the tide-pool plots sit. ----
    this.cameras.main.setBackgroundColor(0x0e2236);
    const sandTopY = Math.round(GAME_HEIGHT * 0.42);
    this.add.rectangle(cx, sandTopY - 70, GAME_WIDTH, 140, SEA).setOrigin(0.5, 1).setAlpha(0.7); // shallow sea band
    this.add.rectangle(cx, sandTopY, GAME_WIDTH, 6, 0x9fe0d0).setOrigin(0.5, 1).setAlpha(0.7); // foam tide-line
    this.add.rectangle(cx, sandTopY, GAME_WIDTH, GAME_HEIGHT - sandTopY, SAND).setOrigin(0.5, 0); // sand bed
    // A few scattered shells/pebbles on the sand for life (deterministic offsets).
    for (let i = 0; i < 14; i += 1) {
      const sx = 60 + ((i * 137) % (GAME_WIDTH - 120));
      const sy = sandTopY + 28 + ((i * 89) % (GAME_HEIGHT - sandTopY - 120));
      this.add.circle(sx, sy, 3 + (i % 3), SAND_DARK).setAlpha(0.6);
    }

    this.add
      .text(cx, 72, 'TIDE GARDEN', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.xl,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2);

    this.add
      .text(cx, 132, 'plant tide pools · they earn coins over time · tap a pool to harvest', {
        fontFamily: 'monospace',
        fontSize: FONT.sm,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);

    // Live coin balance (top-left), refreshed in place each tick / after each action.
    this.add.image(28, 30, TEX.coin).setDisplaySize(28, 28).setOrigin(0.5);
    this.coinText = this.add
      .text(50, 30, String(getCoins()), {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.md,
        color: '#f6e96b',
      })
      .setOrigin(0, 0.5)
      .setResolution(2);

    this.buildCards();
    this.refresh();

    const backButton = this.add
      .text(cx, GAME_HEIGHT - 72, 'BACK', {
        fontFamily: 'monospace',
        fontSize: FONT.lg,
        color: '#ffffff',
        backgroundColor: BUTTON_BG,
        padding: { left: 42, right: 42, top: 14, bottom: 14 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setInteractive({ useHandCursor: true });
    backButton.on('pointerover', () => backButton.setBackgroundColor(BUTTON_BG_HOVER));
    backButton.on('pointerout', () => backButton.setBackgroundColor(BUTTON_BG));
    backButton.on('pointerup', () => this.scene.start('Menu'));

    // Tick the garden ~once a second so pending coins climb live while watching.
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        tickBeach();
        this.refresh();
      },
    });

    // Bank accrued coins + the advanced clock when leaving (BACK, Esc, or restart).
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      persistBeach();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Menu'));
  }

  /** One centred row of BEACH_PLOTS tide-pool plots, seated in the sand bed. */
  private buildCards(): void {
    const plots = getBeachPlots();
    const n = plots.length;
    const margin = 72;
    const gap = 24;
    const cardW = Math.floor((GAME_WIDTH - 2 * margin - (n - 1) * gap) / n);
    const cardH = 250;
    const top = Math.round(GAME_HEIGHT * 0.42) + 28; // a little into the sand bed
    const rowW = n * cardW + (n - 1) * gap;
    const rowLeft = (GAME_WIDTH - rowW) / 2;

    plots.forEach((plot, i) => {
      const left = rowLeft + i * (cardW + gap);
      this.makeCard(plot, left, top, cardW, cardH);
    });
  }

  /** One garden plot: a tide pool (sandy rim + water) with the plant sitting in it,
   *  its level/rate/pending below, and a plant/upgrade button. No hard card frame. */
  private makeCard(plot: BeachPlotView, left: number, top: number, cardW: number, cardH: number): void {
    const centerX = left + cardW / 2;
    const poolY = top + 64;
    const poolW = Math.min(154, cardW - 16);
    const poolH = Math.round(poolW * 0.5);

    // Tide pool: a damp sand rim behind the water disc (the harvest tap-target),
    // with a soft inner shimmer.
    this.add.ellipse(centerX, poolY + 7, poolW + 20, poolH + 16, SAND_DARK);
    const bg = this.add.ellipse(centerX, poolY, poolW, poolH, POOL).setInteractive({ useHandCursor: true });
    this.add.ellipse(centerX, poolY - 4, Math.round(poolW * 0.58), Math.round(poolH * 0.5), 0x6fc3d6).setAlpha(0.35);

    // The plant (pearl-clam) sitting IN the pool, raised a touch. Alpha/tint in refresh.
    const icon = this.add.image(centerX, poolY - 8, TEX.oyster).setDisplaySize(76, 76).setDepth(2);

    const labelY = poolY + poolH / 2 + 16;
    const levelText = this.add
      .text(centerX, labelY, '', { fontFamily: 'monospace', fontStyle: 'bold', fontSize: FONT.md, color: '#ffffff' })
      .setOrigin(0.5, 0)
      .setResolution(2);
    const rateText = this.add
      .text(centerX, labelY + 32, '', { fontFamily: 'monospace', fontSize: FONT.xs, color: COLORS.textDim })
      .setOrigin(0.5, 0)
      .setResolution(2);
    this.add.image(centerX - 24, labelY + 62, TEX.coin).setDisplaySize(20, 20).setOrigin(0.5, 0);
    const pendingText = this.add
      .text(centerX - 8, labelY + 60, '', { fontFamily: 'monospace', fontStyle: 'bold', fontSize: FONT.sm, color: '#f6e96b' })
      .setOrigin(0, 0)
      .setResolution(2);

    const button = this.add
      .text(centerX, top + cardH - 14, '', {
        fontFamily: 'monospace',
        fontSize: FONT.sm,
        color: '#ffffff',
        backgroundColor: BUTTON_BG,
        align: 'center',
        padding: { left: 18, right: 18, top: 8, bottom: 8 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setInteractive({ useHandCursor: true });

    const index = plot.index;
    bg.on('pointerover', () => bg.setFillStyle(POOL_HOVER));
    bg.on('pointerout', () => bg.setFillStyle(POOL));
    bg.on('pointerup', () => {
      this.onHarvest(index, centerX, poolY);
    });
    button.on('pointerover', () => button.setBackgroundColor(BUTTON_BG_HOVER));
    button.on('pointerout', () => button.setBackgroundColor(BUTTON_BG));
    button.on('pointerup', () => {
      this.onUpgrade(index);
    });

    this.cards.push({ index, x: left, y: top, w: cardW, h: cardH, bg, icon, levelText, rateText, pendingText, button });
  }

  /** Pull the live snapshot and re-style every card + the coin readout. */
  private refresh(): void {
    const plots = getBeachPlots();
    const coins = getCoins();
    this.coinText.setText(String(coins));

    for (const card of this.cards) {
      const plot = plots[card.index];
      if (!plot) {
        continue;
      }
      const planted = plot.level >= 1;
      card.icon.setAlpha(planted ? 1 : 0.3);
      if (planted) {
        card.icon.clearTint();
      } else {
        card.icon.setTint(0x6b7884);
      }
      card.levelText.setText(planted ? `Lv ${String(plot.level)}` : 'Empty');
      card.rateText.setText(planted ? `${String(plot.ratePerMin)} coins / min` : 'plant to start earning');
      card.pendingText.setText(String(plot.pending));

      const maxed = !Number.isFinite(plot.cost);
      const affordable = coins >= plot.cost;
      if (maxed) {
        card.button.setText('MAX');
        card.button.setAlpha(0.5).disableInteractive();
      } else {
        card.button.setText(`${plot.level === 0 ? 'Plant' : 'Upgrade'} · ${String(plot.cost)}`);
        card.button.setAlpha(affordable ? 1 : 0.5);
        if (affordable) {
          card.button.setInteractive({ useHandCursor: true });
        } else {
          card.button.disableInteractive();
        }
      }
    }
  }

  private onUpgrade(index: number): void {
    if (upgradePlot(index)) {
      this.refresh();
    }
  }

  private onHarvest(index: number, fx: number, fy: number): void {
    const gained = harvestPlot(index);
    if (gained > 0) {
      this.floatGain(gained, fx, fy);
      this.refresh();
    }
  }

  /** A small "+N" coin pop that rises and fades — harvest feedback. */
  private floatGain(amount: number, x: number, y: number): void {
    const t = this.add
      .text(x, y, `+${String(amount)}`, {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.md,
        color: '#f6e96b',
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(100);
    this.tweens.add({
      targets: t,
      y: y - 60,
      alpha: 0,
      duration: 700,
      ease: 'Quad.Out',
      onComplete: () => {
        t.destroy();
      },
    });
  }
}
