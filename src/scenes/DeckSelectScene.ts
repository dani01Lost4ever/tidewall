import Phaser from 'phaser';
import { DECK_MAX_SIZE, DECK_MIN_SIZE, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config/game';
import type { LevelId } from '../config/scenario';
import { defenderDefs } from '../config/defenders';
import { Habitat } from '../core/types';
import type { DefenderDef } from '../core/content';
import { COLORS } from '../view/palette';
import { defenderTexture } from '../view/sprites';
import { keyFor, saveDeck } from '../ui/deckStore';

const BUTTON_BG = '#1c5a7a';
const BUTTON_BG_HOVER = '#2f7ba3';
const BUTTON_BG_DISABLED = '#143142';

/** A laid-out loadout card: its bounds (for pointer hit-testing) and the
 *  background rectangle (re-styled on selection). One per available defender. */
interface DeckCard {
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bg: Phaser.GameObjects.Rectangle;
}

/** Short habitat label for a card line. */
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
 * Full-screen PvZ-style loadout picker shown standalone between the menu and the
 * game. A pure reader of the static defender roster: it presents one card per
 * available defender (icon / name / cost / habitat+role), toggles a local
 * selection set on click (capped at `max`, over-cap flashes), and on CONFIRM
 * starts the Game with the chosen ids as `selectedDeck`. Writes no shared state.
 */
export class DeckSelectScene extends Phaser.Scene {
  private levelId: LevelId = 'normal';
  private min = DECK_MIN_SIZE;
  private max = DECK_MAX_SIZE;
  private cards: readonly DefenderDef[] = [];
  // Local selection — NOT ui/selection.ts (that module is strictly for in-game
  // placement selection). Reset on every init so a re-entry starts empty.
  private picked = new Set<string>();
  private cardViews: DeckCard[] = [];
  private confirmButton!: Phaser.GameObjects.Text;

  constructor() {
    super('DeckSelect');
  }

  init(data?: { levelId?: LevelId; available?: readonly string[]; min?: number; max?: number }): void {
    this.levelId = data?.levelId ?? 'normal';
    this.min = data?.min ?? DECK_MIN_SIZE;
    this.max = data?.max ?? DECK_MAX_SIZE;
    const available: readonly string[] = data?.available ?? defenderDefs.map((d) => d.id);
    // Render in roster order with full presentation: filter the roster by
    // availability rather than mapping the (possibly arbitrary) available order.
    this.cards = defenderDefs.filter((d) => available.includes(d.id));
    this.picked = new Set<string>();
    this.cardViews = [];
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    const cx = GAME_WIDTH / 2;

    this.add
      .text(cx, 72, 'CHOOSE YOUR LOADOUT', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.xl,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2);

    this.add
      .text(cx, 132, `pick ${String(this.min)}-${String(this.max)}`, {
        fontFamily: 'monospace',
        fontSize: FONT.md,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);

    this.buildCards();

    // CONFIRM (enabled only within [min, max]) and BACK affordances near the
    // bottom — MenuScene.makeLevelButton style.
    const buttonsY = GAME_HEIGHT - 72;
    this.confirmButton = this.add
      .text(cx + 90, buttonsY, 'CONFIRM', {
        fontFamily: 'monospace',
        fontSize: FONT.lg,
        color: '#ffffff',
        backgroundColor: BUTTON_BG,
        padding: { left: 42, right: 42, top: 14, bottom: 14 },
      })
      .setOrigin(0.5)
      .setResolution(2);
    this.confirmButton.on('pointerover', () => {
      if (this.canConfirm()) this.confirmButton.setBackgroundColor(BUTTON_BG_HOVER);
    });
    this.confirmButton.on('pointerout', () => {
      if (this.canConfirm()) this.confirmButton.setBackgroundColor(BUTTON_BG);
    });
    this.confirmButton.on('pointerup', () => {
      this.onConfirm();
    });

    const backButton = this.add
      .text(cx - 90, buttonsY, 'BACK', {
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

    this.refreshCards();
    this.refreshConfirm();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
  }

  /** Width-aware grid reusing HudScene's formula: size cards so a row of `n`
   *  fits inside GAME_WIDTH. Wraps onto multiple rows when the roster is large. */
  private buildCards(): void {
    const n = this.cards.length;
    if (n === 0) return;
    const margin = 48;
    const gap = 24;
    // Per-row count: cap so cards never get too narrow; the roster wraps below.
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
      // Items on the last (possibly short) row are centred.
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

  /** One card: bg + stroke + bevel + icon + name/cost + habitat/role — mirroring
   *  HudScene's card idiom. */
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

    // Bevel: light top+left, dark bottom+right (raised look) — as in HudScene.
    this.add.rectangle(centerX, top, cardW, 2, COLORS.hudBevelLight);
    this.add.rectangle(left, centerY, 2, cardH, COLORS.hudBevelLight);
    this.add.rectangle(centerX, cardBottom, cardW, 2, COLORS.hudBevelDark);
    this.add.rectangle(cardRight, centerY, 2, cardH, COLORS.hudBevelDark);

    // Icon (defenderTexture), centred toward the top of the card.
    this.add.image(centerX, top + 52, defenderTexture(def.id)).setDisplaySize(72, 72);

    this.add
      .text(centerX, top + 100, def.name, {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.sm,
        color: '#ffffff',
        align: 'center',
      })
      .setOrigin(0.5, 0)
      .setResolution(2);

    this.add
      .text(centerX, top + 124, `${String(def.cost)}p`, {
        fontFamily: 'monospace',
        fontSize: FONT.xs,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5, 0)
      .setResolution(2);

    this.add
      .text(centerX, top + 144, `${habitatLabel(def.habitat)} · ${def.role}`, {
        fontFamily: 'monospace',
        fontSize: FONT.xs,
        color: COLORS.textDim,
      })
      .setOrigin(0.5, 0)
      .setResolution(2);

    this.cardViews.push({ defId: def.id, x: left, y: top, w: cardW, h: cardH, bg });
  }

  /** Re-style every card to reflect the current selection (same visual language
   *  as HudScene.refreshButtons): selected => bright stroke + active fill. */
  private refreshCards(): void {
    for (const card of this.cardViews) {
      if (this.picked.has(card.defId)) {
        card.bg.setStrokeStyle(3, COLORS.hudButtonSelected);
        card.bg.setFillStyle(COLORS.hudButtonActive);
      } else {
        card.bg.setStrokeStyle(2, COLORS.hudButtonStroke);
        card.bg.setFillStyle(COLORS.hudButton);
      }
    }
  }

  private refreshConfirm(): void {
    const ok = this.canConfirm();
    this.confirmButton.setBackgroundColor(ok ? BUTTON_BG : BUTTON_BG_DISABLED);
    this.confirmButton.setAlpha(ok ? 1 : 0.5);
    if (ok) {
      this.confirmButton.setInteractive({ useHandCursor: true });
    } else {
      this.confirmButton.disableInteractive();
    }
  }

  private canConfirm(): boolean {
    return this.picked.size >= this.min && this.picked.size <= this.max;
  }

  /** Brief flash on a card that can't be added (would exceed max). */
  private flashCard(card: DeckCard): void {
    this.tweens.add({
      targets: card.bg,
      alpha: 0.3,
      duration: 90,
      yoyo: true,
      ease: 'Quad.Out',
    });
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const px = pointer.worldX;
    const py = pointer.worldY;
    for (const card of this.cardViews) {
      if (px >= card.x && px <= card.x + card.w && py >= card.y && py <= card.y + card.h) {
        this.toggle(card);
        return;
      }
    }
  }

  /** Toggle membership; ignore (and flash) a select that would exceed max. */
  private toggle(card: DeckCard): void {
    if (this.picked.has(card.defId)) {
      this.picked.delete(card.defId);
    } else {
      if (this.picked.size >= this.max) {
        this.flashCard(card);
        return;
      }
      this.picked.add(card.defId);
    }
    this.refreshCards();
    this.refreshConfirm();
  }

  private onConfirm(): void {
    if (!this.canConfirm()) return;
    const deck = [...this.picked];
    // Persist the FINAL confirmed set under this context key BEFORE launching the
    // Game so re-entering the same context (B12) reuses this loadout automatically.
    saveDeck(keyFor(this.levelId), deck);
    this.scene.start('Game', { levelId: this.levelId, selectedDeck: deck });
  }
}
