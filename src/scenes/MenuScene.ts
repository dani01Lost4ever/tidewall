import Phaser from 'phaser';
import { DECK_MAX_SIZE, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config/game';
import type { LevelId } from '../config/scenario';
import { COLORS } from '../view/palette';
import { currentUsername, logout } from '../net/api';
import { resetProgress } from '../ui/campaignProgress';
import { getCoins, getOwned, resetEconomy } from '../ui/economyStore';
import { resetBeach } from '../ui/beachStore';
import { getEndlessBest, resetEndless } from '../ui/endlessStore';
import { TEX } from '../view/sprites';

interface ModeCard {
  readonly label: string;
  readonly blurb: string;
  readonly action: () => void;
}

/**
 * Default quick-play loadout (five slice defenders) so the in-game palette lays
 * out FIVE readable cards instead of cramming the full 14-def roster. Length 5 <=
 * DECK_MAX_SIZE, so buildScenario attaches it as deckDefenderIds.
 */
const QUICK_PLAY_DECK: readonly string[] = ['oyster', 'harpooner', 'netter', 'spearguard', 'anemone'];

// Compact card geometry — tidy rows (title + blurb INSIDE the card), not giant
// buttons with the label floating underneath.
const CARD_W = 468;
const CARD_H = 62;
const CARD_GAP = 14;

/**
 * Mode / level selector. A focused picker (the name/animation live on TitleScene).
 * Four compact cards stacked and centred — each card holds its title and a one-line
 * blurb together, so labels never float free under oversized buttons.
 */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    const cx = GAME_WIDTH / 2;

    const headerY = Math.round(GAME_HEIGHT * 0.15);
    this.add
      .text(cx, headerY, 'CHOOSE A MODE', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.lg,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2);
    this.add
      .text(cx, headerY + 46, 'three quick-play tides · or the full campaign', {
        fontFamily: 'monospace',
        fontSize: FONT.sm,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);

    // Signed-in player + log-out (top-right).
    const account = this.add
      .text(GAME_WIDTH - 24, 28, `${currentUsername() ?? 'guest'}  ·  log out`, {
        fontFamily: 'monospace',
        fontSize: FONT.xs,
        color: COLORS.textDim,
      })
      .setOrigin(1, 0.5)
      .setResolution(2)
      .setInteractive({ useHandCursor: true });
    account.on('pointerover', () => account.setColor('#ffffff'));
    account.on('pointerout', () => account.setColor(COLORS.textDim));
    account.on('pointerup', () => {
      logout();
      resetProgress();
      resetEconomy();
      resetBeach();
      resetEndless();
      this.scene.start('Title');
    });

    // Coin wallet (top-left mirror of the account badge). Coins don't change on the
    // menu, so a single read in create() is enough — no per-frame update needed.
    this.add.image(24, 28, TEX.coin).setDisplaySize(28, 28).setOrigin(0.5);
    this.add
      .text(44, 28, String(getCoins()), {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.sm,
        color: '#f6e96b',
      })
      .setOrigin(0, 0.5)
      .setResolution(2);

    const hint = this.add
      .text(cx, GAME_HEIGHT - 44, 'click a mode to begin · press Esc for the title', {
        fontFamily: 'monospace',
        fontSize: FONT.xs,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));

    // Quick-play tides are ENDLESS survival now; append the player's best storms.
    const best = (mode: string, base: string): string => {
      const b = getEndlessBest(mode);
      return b > 0 ? `${base} · best ${String(b)}` : base;
    };
    const cards: readonly ModeCard[] = [
      { label: 'NORMAL', blurb: best('normal', 'endless · a gentle tide'), action: () => { this.startQuickPlay('normal'); } },
      { label: 'REEF', blurb: best('reef', 'endless · havens · deeper flood'), action: () => { this.startQuickPlay('reef'); } },
      { label: 'SURGE', blurb: best('surge', 'endless · the fiercest tide'), action: () => { this.startQuickPlay('surge'); } },
      { label: 'CAMPAIGN', blurb: '100 levels · 5 maps · pick a loadout', action: () => this.scene.start('Campaign') },
      { label: 'SHOP', blurb: 'spend coins · unlock defenders', action: () => this.scene.start('Shop') },
      { label: 'BEACH', blurb: 'tide garden · pools earn coins over time', action: () => this.scene.start('Beach') },
    ];

    // Centre the card stack in the band between the subheader and the hint.
    const totalH = cards.length * CARD_H + (cards.length - 1) * CARD_GAP;
    const bandTop = headerY + 46 + 36;
    const bandBottom = hint.getBounds().top - 16;
    const startTop = bandTop + Math.max(0, (bandBottom - bandTop - totalH) / 2);
    cards.forEach((card, i) => {
      this.makeCard(cx, startTop + i * (CARD_H + CARD_GAP) + CARD_H / 2, card);
    });
  }

  private startQuickPlay(levelId: LevelId): void {
    // Shop-owned defenders AUGMENT the fixed quick-play roster. QUICK_PLAY_DECK is
    // 5 ids; the union could exceed DECK_MAX_SIZE (6), so cap it to keep the HUD
    // palette readable. The core gates placement by deckDefenderIds, so a capped
    // deck simply offers a subset — no core change needed.
    const deck = [...new Set([...QUICK_PLAY_DECK, ...getOwned()])].slice(0, DECK_MAX_SIZE);
    this.scene.start('Game', { levelId, selectedDeck: deck });
  }

  /** A tidy mode card: title + blurb stacked INSIDE a single hoverable panel. */
  private makeCard(cx: number, cy: number, card: ModeCard): void {
    const bg = this.add
      .rectangle(cx, cy, CARD_W, CARD_H, COLORS.hudButton)
      .setStrokeStyle(2, COLORS.hudButtonStroke)
      .setInteractive({ useHandCursor: true });
    // Tactile bevel (light top, dark bottom).
    this.add.rectangle(cx, cy - CARD_H / 2 + 1, CARD_W, 2, COLORS.hudBevelLight);
    this.add.rectangle(cx, cy + CARD_H / 2 - 1, CARD_W, 2, COLORS.hudBevelDark);

    const leftX = cx - CARD_W / 2 + 28;
    this.add
      .text(leftX, cy - 11, card.label, {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.sm,
        color: '#ffffff',
      })
      .setOrigin(0, 0.5)
      .setResolution(2);
    this.add
      .text(leftX, cy + 16, card.blurb, {
        fontFamily: 'monospace',
        fontSize: FONT.xs,
        color: COLORS.textDim,
      })
      .setOrigin(0, 0.5)
      .setResolution(2);
    // Right-edge chevron so the card reads as "enter".
    this.add
      .text(cx + CARD_W / 2 - 24, cy, '›', {
        fontFamily: 'monospace',
        fontSize: FONT.lg,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);

    bg.on('pointerover', () => bg.setFillStyle(COLORS.hudButtonActive));
    bg.on('pointerout', () => bg.setFillStyle(COLORS.hudButton));
    bg.on('pointerup', card.action);
  }
}
