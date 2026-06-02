import Phaser from 'phaser';
import { DECK_MAX_SIZE, DECK_MIN_SIZE, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config/game';
import { unlockedDefenders } from '../config/levels';
import { LEVELS_PER_MAP, MAPS } from '../config/maps';
import { COLORS } from '../view/palette';
import { getStars, isUnlocked } from '../ui/campaignProgress';
import { getOwned } from '../ui/economyStore';
import { getSavedDeck, keyFor } from '../ui/deckStore';

const BUTTON_BG = '#1c5a7a';
const BUTTON_BG_HOVER = '#2f7ba3';
// Locked cells/cards: dim fill, dim text, no hover/interaction.
const LOCKED_BG = '#143142';
const LOCKED_TEXT = '#42637a';
// Boss-level cells get a warm accent so the every-10th milestone reads at a glance.
const BOSS_BG = '#7a3a1c';
const BOSS_BG_HOVER = '#a3552f';

// Per-map level grid: 20 cells laid out 10 columns x 2 rows.
const COLS = 10;
const ROWS = LEVELS_PER_MAP / COLS; // 2

/**
 * Campaign select — TWO views in one scene:
 *   1. MAP SELECT: a stack of map cards (the 100-level campaign is 5 themed maps of
 *      20). A map opens once the previous map's final level is cleared; `comingSoon`
 *      maps render LOCKED until their mechanic ships.
 *   2. LEVEL GRID: the chosen map's 20 numbered cells (boss cells at local 10 & 20
 *      get a warm accent), with the SAME unlock/forced-loadout/saved-deck launch
 *      routing as before (now keyed off GLOBAL level = mapIndex*20 + local).
 * Pure VIEW — reads session progress + unlock schedule, writes no shared/sim state.
 */
export class CampaignScene extends Phaser.Scene {
  // Which map's grid to show on (re-)entry — set when a level launches so returning
  // from a run lands back on that map's grid, not the map list. null => map select.
  private static lastViewedMap: number | null = null;
  // The most-recently-entered CHOOSABLE level (roster > cap), for 'CHANGE DECK'.
  private static lastChoosableLevel: number | null = null;

  constructor() {
    super('Campaign');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    const m = CampaignScene.lastViewedMap;
    if (m !== null && this.mapUnlocked(m)) {
      this.showLevelGrid(m);
    } else {
      CampaignScene.lastViewedMap = null;
      this.showMapSelect();
    }
  }

  /** A map is reachable when it's not coming-soon and its FIRST level is unlocked
   *  (map 0 always; a later map opens once the previous map's last level cleared). */
  private mapUnlocked(mapIndex: number): boolean {
    const map = MAPS[mapIndex];
    if (!map || map.comingSoon === true) {
      return false;
    }
    return isUnlocked(mapIndex * LEVELS_PER_MAP + 1);
  }

  /** Tear down the current view's objects so the other view can be built fresh. */
  private clearView(): void {
    this.children.removeAll(true);
  }

  // ---- View 1: map select ----------------------------------------------------
  private showMapSelect(): void {
    this.clearView();
    const cx = GAME_WIDTH / 2;
    this.add
      .text(cx, 56, 'CAMPAIGN', { fontFamily: 'monospace', fontStyle: 'bold', fontSize: FONT.xl, color: COLORS.textPrimary })
      .setOrigin(0.5)
      .setResolution(2);
    this.add
      .text(cx, 108, 'choose a map · clear one to unlock the next', { fontFamily: 'monospace', fontSize: FONT.sm, color: COLORS.textDim })
      .setOrigin(0.5)
      .setResolution(2);

    const cardW = 660;
    const cardH = 84;
    const gap = 16;
    const totalH = MAPS.length * cardH + (MAPS.length - 1) * gap;
    const bandTop = 150;
    const bandBottom = GAME_HEIGHT - 110;
    const top = bandTop + Math.max(0, (bandBottom - bandTop - totalH) / 2);
    MAPS.forEach((_, i) => {
      this.makeMapCard(i, cx, top + i * (cardH + gap) + cardH / 2, cardW, cardH);
    });

    const backButton = this.makeButton(cx, GAME_HEIGHT - 52, 'BACK', FONT.lg);
    backButton.on('pointerup', () => this.scene.start('Menu'));
  }

  private makeMapCard(mapIndex: number, cx: number, cy: number, w: number, h: number): void {
    const map = MAPS[mapIndex];
    if (!map) return;
    const unlocked = this.mapUnlocked(mapIndex);
    const a = mapIndex * LEVELS_PER_MAP + 1;
    const b = (mapIndex + 1) * LEVELS_PER_MAP;

    const bg = this.add
      .rectangle(cx, cy, w, h, unlocked ? COLORS.hudButton : COLORS.hudBar)
      .setStrokeStyle(2, unlocked ? COLORS.hudButtonStroke : 0x23404f);
    const left = cx - w / 2 + 24;
    this.add
      .text(left, cy - 16, `${map.name}   ·   Levels ${String(a)}–${String(b)}`, {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.md,
        color: unlocked ? '#ffffff' : LOCKED_TEXT,
      })
      .setOrigin(0, 0.5)
      .setResolution(2);
    const sub = map.comingSoon === true ? 'coming soon' : unlocked ? map.blurb : 'locked · clear the previous map';
    this.add
      .text(left, cy + 16, sub, { fontFamily: 'monospace', fontSize: FONT.xs, color: COLORS.textDim })
      .setOrigin(0, 0.5)
      .setResolution(2);
    this.add
      .text(cx + w / 2 - 28, cy, unlocked ? '›' : '×', { fontFamily: 'monospace', fontSize: FONT.lg, color: unlocked ? COLORS.textDim : LOCKED_TEXT })
      .setOrigin(0.5)
      .setResolution(2);

    if (!unlocked) {
      bg.setAlpha(0.7);
      return;
    }
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => bg.setFillStyle(COLORS.hudButtonActive));
    bg.on('pointerout', () => bg.setFillStyle(COLORS.hudButton));
    bg.on('pointerup', () => {
      this.showLevelGrid(mapIndex);
    });
  }

  // ---- View 2: level grid for one map ----------------------------------------
  private showLevelGrid(mapIndex: number): void {
    this.clearView();
    CampaignScene.lastViewedMap = mapIndex;
    const map = MAPS[mapIndex];
    if (!map) {
      this.showMapSelect();
      return;
    }
    const cx = GAME_WIDTH / 2;
    this.add
      .text(cx, 56, map.name.toUpperCase(), { fontFamily: 'monospace', fontStyle: 'bold', fontSize: FONT.xl, color: COLORS.textPrimary })
      .setOrigin(0.5)
      .setResolution(2);
    this.add
      .text(cx, 108, 'clear to unlock the next · amber = boss · ★★★ no breach · ★★ one · ★ cleared', {
        fontFamily: 'monospace',
        fontSize: FONT.xs,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);

    this.buildGrid(mapIndex);

    const hasChoosable = CampaignScene.lastChoosableLevel !== null;
    const buttonsY = GAME_HEIGHT - 52;
    // BACK returns to the MAP LIST (not the menu) — drop the remembered map so a
    // fresh create() shows the list.
    const backButton = this.makeButton(hasChoosable ? cx - 110 : cx, buttonsY, 'MAPS', FONT.lg);
    backButton.on('pointerup', () => {
      CampaignScene.lastViewedMap = null;
      this.showMapSelect();
    });
    if (hasChoosable) {
      const changeButton = this.makeButton(cx + 110, buttonsY, 'CHANGE DECK', FONT.md);
      changeButton.on('pointerup', () => {
        this.changeDeck();
      });
    }
  }

  /** Lay out the map's 20 cells (local 1..20) in a 10x2 grid, centred + width-fit. */
  private buildGrid(mapIndex: number): void {
    const map = MAPS[mapIndex];
    if (!map) return;
    const margin = 64;
    const gap = 16;
    const cellW = Math.floor((GAME_WIDTH - 2 * margin - (COLS - 1) * gap) / COLS);
    const cellH = 84;
    const rowGap = 24;
    const gridW = COLS * cellW + (COLS - 1) * gap;
    const gridH = ROWS * cellH + (ROWS - 1) * rowGap;
    const left = (GAME_WIDTH - gridW) / 2;
    const bandTop = 150;
    const bandBottom = GAME_HEIGHT - 110;
    const top = bandTop + Math.max(0, (bandBottom - bandTop - gridH) / 2);

    for (let local = 1; local <= LEVELS_PER_MAP; local += 1) {
      const idx = local - 1;
      const col = idx % COLS;
      const rowIdx = Math.floor(idx / COLS);
      const x = left + col * (cellW + gap) + cellW / 2;
      const y = top + rowIdx * (cellH + rowGap) + cellH / 2;
      const globalN = mapIndex * LEVELS_PER_MAP + local;
      const isBossLevel = map.bosses[local] !== undefined;
      this.makeLevelButton(globalN, local, isBossLevel, x, y, cellW, cellH);
    }
  }

  /** One cell. Shows the LOCAL number; boss levels wear a warm accent. Unlocked =>
   *  interactive (launches the run); locked => dim, non-interactive. */
  private makeLevelButton(globalN: number, localLabel: number, isBossLevel: boolean, x: number, y: number, w: number, h: number): void {
    const unlocked = isUnlocked(globalN);
    const baseBg = isBossLevel ? BOSS_BG : BUTTON_BG; // boss cells read by their AMBER fill
    const hoverBg = isBossLevel ? BOSS_BG_HOVER : BUTTON_BG_HOVER;
    const label = this.add
      .text(x, y, String(localLabel), {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.md,
        color: unlocked ? '#ffffff' : LOCKED_TEXT,
        backgroundColor: unlocked ? baseBg : LOCKED_BG,
        align: 'center',
        fixedWidth: w,
        fixedHeight: h,
      })
      .setOrigin(0.5)
      .setResolution(2);
    label.setPadding(0, Math.max(0, Math.floor((h - label.height) / 2)), 0, 0);

    // Earned star rating on a cleared level (filled ★ + hollow ☆ out of 3), pinned
    // to the cell's bottom edge so it reads under the number.
    const earned = getStars(globalN);
    if (earned > 0) {
      this.add
        .text(x, y + h / 2 - 6, '★'.repeat(earned) + '☆'.repeat(Math.max(0, 3 - earned)), {
          fontFamily: 'monospace',
          fontSize: FONT.xs,
          color: '#f6e96b',
        })
        .setOrigin(0.5, 1)
        .setResolution(2)
        .setDepth(2);
    }

    if (!unlocked) {
      label.setAlpha(0.6);
      return;
    }
    label.setInteractive({ useHandCursor: true });
    label.on('pointerover', () => label.setBackgroundColor(hoverBg));
    label.on('pointerout', () => label.setBackgroundColor(baseBg));
    label.on('pointerup', () => {
      this.startLevel(globalN);
    });
  }

  /** Shared button factory (BACK / MAPS / CHANGE DECK). */
  private makeButton(x: number, y: number, text: string, size: string): Phaser.GameObjects.Text {
    const btn = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: size,
        color: '#ffffff',
        backgroundColor: BUTTON_BG,
        padding: { left: 34, right: 34, top: 12, bottom: 12 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => btn.setBackgroundColor(BUTTON_BG_HOVER));
    btn.on('pointerout', () => btn.setBackgroundColor(BUTTON_BG));
    return btn;
  }

  /**
   * Launch campaign GLOBAL level `n`. Deck routing keyed off the level's unlocked
   * roster (now accumulated across maps): roster <= cap => forced loadout; else a
   * real choice (remember it for CHANGE DECK, reuse a still-valid saved deck, else
   * open the picker). Owned shop defenders augment the choosable roster.
   */
  private startLevel(n: number): void {
    const available = [...new Set([...unlockedDefenders(n), ...getOwned()])];
    if (available.length <= DECK_MAX_SIZE) {
      this.scene.start('Game', { levelId: n, selectedDeck: available });
      return;
    }
    CampaignScene.lastChoosableLevel = n;
    const saved = getSavedDeck(keyFor(n));
    if (saved !== null && this.isDeckValid(saved, available)) {
      this.scene.start('Game', { levelId: n, selectedDeck: saved });
      return;
    }
    this.scene.start('DeckSelect', { levelId: n, available, min: DECK_MIN_SIZE, max: DECK_MAX_SIZE });
  }

  private changeDeck(): void {
    const n = CampaignScene.lastChoosableLevel;
    if (n === null) return;
    const available = [...new Set([...unlockedDefenders(n), ...getOwned()])];
    this.scene.start('DeckSelect', { levelId: n, available, min: DECK_MIN_SIZE, max: DECK_MAX_SIZE });
  }

  private isDeckValid(deck: readonly string[], available: readonly string[]): boolean {
    if (deck.length < DECK_MIN_SIZE || deck.length > DECK_MAX_SIZE) return false;
    const roster = new Set(available);
    return deck.every((id) => roster.has(id));
  }
}
