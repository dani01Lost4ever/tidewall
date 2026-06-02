import Phaser from 'phaser';
import { FONT, GAME_HEIGHT, GAME_WIDTH } from '../config/game';
import { defenderDefs } from '../config/defenders';
import { Habitat } from '../core/types';
import type { DefenderDef } from '../core/content';
import { COLORS } from '../view/palette';
import { TEX, defenderTexture } from '../view/sprites';
import { buyBomb, buyDefender, getBombs, getCoins, isOwned } from '../ui/economyStore';

const BUTTON_BG = '#1c5a7a';
const BUTTON_BG_HOVER = '#2f7ba3';
/** Coin price of one one-use bomb (a repeatable consumable buy, not an unlock). */
const BOMB_PRICE = 50;

// Distinct fill for an OWNED card (mutes the bright selection green into a calm
// "already yours" slate so owned cards read as inert, not affordable).
const OWNED_FILL = 0x1f4636;
const OWNED_STROKE = 0x3f8a66;

/**
 * Catalog + prices keyed by defender id — META coins, NOT DefenderDef.cost (which
 * is in-level pearls). Sells the campaign-unlock roster so quick-play players can
 * buy what campaign players grind for. An id absent from this map is simply not
 * sold; an id here that is not a real defender is ignored (intersected with the
 * roster below). Prices ramp from starter (~50) to premium AoE/lobber (~200).
 */
const SHOP_PRICES: Readonly<Record<string, number>> = {
  reefguardian: 60,
  fortress: 70,
  siphon: 80,
  sporecloud: 90,
  mortar: 110,
  urchinmine: 90,
  depthmine: 120,
  depthcharge: 160,
  lobber: 200,
};

/** A laid-out shop card: its bounds (for pointer hit-testing) plus the background
 *  rectangle and price label, re-styled in place when a purchase flips it OWNED. */
interface ShopCard {
  readonly defId: string;
  readonly price: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly priceLabel: Phaser.GameObjects.Text;
}

/** Short habitat label for a card line (mirrors DeckSelectScene). */
function habitatLabel(habitat: Habitat): string {
  switch (habitat) {
    case Habitat.Land:
      return 'Land';
    case Habitat.Water:
      return 'Water';
    case Habitat.Amphibious:
      return 'Amphib';
  }
}

/**
 * Full-screen shop, modeled closely on DeckSelectScene: the same width-aware
 * wrapping card grid, the same COLORS.hudButton card + bevel idiom, the same
 * pointer hit-test loop, and defenderTexture(id) icons. A pure VIEW reader of the
 * static roster and the meta-economy store — it spends coins to unlock defenders,
 * persisting the owned set through economyStore (which writes the shared progress
 * blob). No World/sim. Reachable from MenuScene; BACK returns there.
 */
export class ShopScene extends Phaser.Scene {
  private cards: readonly DefenderDef[] = [];
  private cardViews: ShopCard[] = [];
  private coinText!: Phaser.GameObjects.Text;

  constructor() {
    // A missing key is a runtime-only failure the gate does NOT catch — set it.
    super('Shop');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    const cx = GAME_WIDTH / 2;
    // Catalog = roster ids that have a price (intersection). Render in roster order.
    this.cards = defenderDefs.filter((d) => SHOP_PRICES[d.id] !== undefined);
    this.cardViews = [];

    this.add
      .text(cx, 72, 'DEFENDER SHOP', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.xl,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2);

    this.add
      .text(cx, 132, 'spend coins to unlock defenders for every run', {
        fontFamily: 'monospace',
        fontSize: FONT.sm,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);

    // Live coin balance (top-left), updated in place after each purchase.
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
    this.refreshCards();

    // One-use BOMB — a REPEATABLE consumable buy (not an "owned" unlock), so it's a
    // standalone button below the grid showing the held count, updated on each buy.
    const bombY = GAME_HEIGHT - 156;
    this.add.image(cx - 196, bombY, TEX.bomb).setDisplaySize(34, 34).setOrigin(0.5);
    const bombLabel = (): string => `BUY BOMB · ${String(BOMB_PRICE)} coins   (held: ${String(getBombs())})`;
    const bombBuy = this.add
      .text(cx + 6, bombY, bombLabel(), {
        fontFamily: 'monospace',
        fontSize: FONT.sm,
        color: '#ffffff',
        backgroundColor: BUTTON_BG,
        padding: { left: 26, right: 26, top: 10, bottom: 10 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setInteractive({ useHandCursor: true });
    bombBuy.on('pointerover', () => bombBuy.setBackgroundColor(BUTTON_BG_HOVER));
    bombBuy.on('pointerout', () => bombBuy.setBackgroundColor(BUTTON_BG));
    bombBuy.on('pointerup', () => {
      if (buyBomb(BOMB_PRICE)) {
        this.coinText.setText(String(getCoins()));
        bombBuy.setText(bombLabel());
      }
    });

    // BACK near the bottom (DeckSelect idiom).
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

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
  }

  /** Width-aware grid reusing DeckSelectScene's formula: size cards so a row of
   *  `n` fits inside GAME_WIDTH; wrap onto multiple rows when the roster is large. */
  private buildCards(): void {
    const n = this.cards.length;
    if (n === 0) return;
    const margin = 48;
    const gap = 24;
    const perRow = Math.min(n, 5);
    const cardW = Math.floor((GAME_WIDTH - 2 * margin - (perRow - 1) * gap) / perRow);
    const cardH = 168;
    const rowGap = 28;
    const rows = Math.ceil(n / perRow);
    const gridH = rows * cardH + (rows - 1) * rowGap;
    const topY = (GAME_HEIGHT - gridH) / 2 + 20;

    this.cards.forEach((def, i) => {
      const rowIdx = Math.floor(i / perRow);
      const colIdx = i % perRow;
      const itemsInRow = rowIdx === rows - 1 ? n - rowIdx * perRow : perRow;
      const rowW = itemsInRow * cardW + (itemsInRow - 1) * gap;
      const rowLeft = (GAME_WIDTH - rowW) / 2;
      const left = rowLeft + colIdx * (cardW + gap);
      const top = topY + rowIdx * (cardH + rowGap);
      const centerX = left + cardW / 2;
      const centerY = top + cardH / 2;
      this.makeCard(def, left, top, cardW, cardH, centerX, centerY);
    });
  }

  /** One card: bg + stroke + bevel + icon + name + habitat/role + coin price —
   *  mirroring DeckSelectScene's makeCard. */
  private makeCard(
    def: DefenderDef,
    left: number,
    top: number,
    cardW: number,
    cardH: number,
    centerX: number,
    centerY: number,
  ): void {
    const cardRight = left + cardW;
    const cardBottom = top + cardH;
    const bg = this.add
      .rectangle(centerX, centerY, cardW, cardH, COLORS.hudButton)
      .setStrokeStyle(2, COLORS.hudButtonStroke);

    // Bevel: light top+left, dark bottom+right (raised look) — as in DeckSelect.
    this.add.rectangle(centerX, top, cardW, 2, COLORS.hudBevelLight);
    this.add.rectangle(left, centerY, 2, cardH, COLORS.hudBevelLight);
    this.add.rectangle(centerX, cardBottom, cardW, 2, COLORS.hudBevelDark);
    this.add.rectangle(cardRight, centerY, 2, cardH, COLORS.hudBevelDark);

    // Icon (defenderTexture has a safe default so any id renders).
    this.add.image(centerX, top + 50, defenderTexture(def.id)).setDisplaySize(72, 72);

    this.add
      .text(centerX, top + 96, def.name, {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.sm,
        color: '#ffffff',
        align: 'center',
      })
      .setOrigin(0.5, 0)
      .setResolution(2);

    this.add
      .text(centerX, top + 120, `${habitatLabel(def.habitat)} · ${def.role}`, {
        fontFamily: 'monospace',
        fontSize: FONT.xs,
        color: COLORS.textDim,
      })
      .setOrigin(0.5, 0)
      .setResolution(2);

    // Coin price row: a small coin icon + the price, centred on the card. The text
    // is captured so a purchase can flip it to the OWNED label in place.
    const price = SHOP_PRICES[def.id] ?? 0;
    this.add.image(centerX - 24, top + 150, TEX.coin).setDisplaySize(18, 18).setOrigin(0.5, 0);
    const priceLabel = this.add
      .text(centerX - 10, top + 148, String(price), {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.xs,
        color: '#f6e96b',
      })
      .setOrigin(0, 0);
    priceLabel.setResolution(2);

    this.cardViews.push({ defId: def.id, price, x: left, y: top, w: cardW, h: cardH, bg, priceLabel });
  }

  /** Re-style every card to reflect ownership + affordability:
   *  OWNED -> 'OWNED' label + distinct fill, non-interactive;
   *  AFFORDABLE (coins >= price, not owned) -> bright, interactive;
   *  UNAFFORDABLE -> dimmed (alpha 0.45) — mirrors HudScene affordability. */
  private refreshCards(): void {
    const coins = getCoins();
    for (const card of this.cardViews) {
      if (isOwned(card.defId)) {
        card.bg.setFillStyle(OWNED_FILL);
        card.bg.setStrokeStyle(3, OWNED_STROKE);
        card.bg.setAlpha(1);
        card.priceLabel.setText('OWNED');
        card.priceLabel.setColor('#9fe7c0');
      } else {
        const affordable = coins >= card.price;
        card.bg.setFillStyle(COLORS.hudButton);
        card.bg.setStrokeStyle(2, COLORS.hudButtonStroke);
        card.bg.setAlpha(affordable ? 1 : 0.45);
      }
    }
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const px = pointer.worldX;
    const py = pointer.worldY;
    for (const card of this.cardViews) {
      if (px >= card.x && px <= card.x + card.w && py >= card.y && py <= card.y + card.h) {
        this.tryBuy(card);
        return;
      }
    }
  }

  /** Attempt to purchase a card. buyDefender is the single source of truth: it
   *  rejects an already-owned or unaffordable buy (returns false). On success it
   *  has already debited + persisted, so we just re-style and refresh the readout. */
  private tryBuy(card: ShopCard): void {
    if (buyDefender(card.defId, card.price)) {
      this.coinText.setText(String(getCoins()));
      this.refreshCards();
    }
  }
}
