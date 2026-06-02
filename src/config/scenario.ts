import type { ScenarioContent, WaveDef } from '../core/content';
import type { TideConfig } from '../core/tide/TideSystem';
import type { CellModifierOverride } from '../core/grid/Grid';
import { CellModifier } from '../core/types';
import { BOARD_COLS, BOARD_ROWS, PEARL_LIFETIME_MS, STARTING_PEARLS } from './game';
import { tideConfig } from './tide';
import { defenderDefs } from './defenders';
import { fusionRecipes } from './fusion';
import { enemyDefs } from './enemies';
import { generateEndlessWave } from './endless';
import { generateLevel, CAMPAIGN_LEVELS } from './levels';
import { resolveLevel, type ThemeId } from './maps';

/** The three hand-authored quick-play levels. Grid dims are FIXED at 9x5 (the
 *  view hard-codes them); only tide, per-cell modifiers, the wave, and starting
 *  pearls vary between levels. */
export type QuickPlayLevelId = 'normal' | 'reef' | 'surge';

/** A level id is either a numeric campaign level (1..CAMPAIGN_LEVELS, clamped)
 *  or one of the hand-authored quick-play ids. buildScenario is the SINGLE funnel
 *  for both — numbers route through the generator, strings through LEVELS. */
export type LevelId = number | QuickPlayLevelId;

/** A level is a data bundle: a tide, an optional modifier layout, a wave, an
 *  economy seed, and an optional endless flag. The three quick-play tides are now
 *  ENDLESS survival (escalating storm waves from config/endless); the campaign
 *  stays fixed-length. Everything else (defenders/enemies/grid dims) is shared. */
interface LevelBundle {
  readonly tide: TideConfig;
  readonly modifiers?: readonly CellModifierOverride[];
  readonly wave: WaveDef;
  readonly startingPearls: number;
  readonly endless?: boolean;
}

export const LEVELS: Record<QuickPlayLevelId, LevelBundle> = {
  // Normal: a gentle shallow tide — the easiest endless ramp.
  normal: {
    tide: tideConfig,
    startingPearls: STARTING_PEARLS,
    endless: true,
    wave: generateEndlessWave('normal'),
  },

  // Reef: dry rock havens + a permanent tide pool refuge, a deeper tide (highTideCol
  // 5), and a brisker endless ramp than Normal.
  reef: {
    tide: { lowTideCol: 9, highTideCol: 5, periodMs: 60_000, phaseMs: 0, waveform: 'sine' },
    modifiers: [
      { row: 1, col: 6, modifier: CellModifier.Rock },
      { row: 3, col: 6, modifier: CellModifier.Rock },
      { row: 2, col: 7, modifier: CellModifier.Pool },
    ],
    startingPearls: STARTING_PEARLS,
    endless: true,
    wave: generateEndlessWave('reef'),
  },

  // Surge: the fastest, deepest tide (45s period, highTideCol 4) and the HARDEST
  // endless ramp — storms grow + arrive fastest here.
  surge: {
    tide: { lowTideCol: 9, highTideCol: 4, periodMs: 45_000, phaseMs: 0, waveform: 'sine' },
    startingPearls: 175,
    endless: true,
    wave: generateEndlessWave('surge'),
  },
};

/** A numeric level id selects the generated campaign; a string id selects a
 *  hand-authored quick-play bundle. */
function isCampaignLevel(id: LevelId): id is number {
  return typeof id === 'number';
}

/** Resolve a level id to its data bundle. Numbers route through the generator
 *  (clamped to [1, CAMPAIGN_LEVELS] — out-of-range never throws); the three
 *  quick-play strings index LEVELS. CampaignBundle is structurally identical to
 *  LevelBundle, so structural typing unifies them here. */
function bundleFor(id: LevelId): LevelBundle {
  if (isCampaignLevel(id)) {
    const n = Math.max(1, Math.min(CAMPAIGN_LEVELS, Math.trunc(id)));
    return generateLevel(n);
  }
  return LEVELS[id];
}

/** Assembles the data-driven content bundle injected into a fresh World — the
 *  SINGLE funnel into `new World(content)`. With no arguments it reproduces
 *  today's scenario (the 'normal' level, with no modifiers and no deck keys).
 *  A numeric levelId routes a generated campaign bundle; an optional deck
 *  restricts placement (via the World filter) and drives the HUD palette without
 *  changing which defs exist. */
export function buildScenario(
  levelId: LevelId = 'normal',
  deckDefenderIds?: readonly string[],
): ScenarioContent {
  const level = bundleFor(levelId);
  return {
    // Only attach `modifiers` when the level defines them, so 'normal' reproduces
    // today's grid config exactly (no key) under exactOptionalPropertyTypes.
    grid: { rows: BOARD_ROWS, cols: BOARD_COLS, ...(level.modifiers ? { modifiers: level.modifiers } : {}) },
    tide: level.tide,
    startingPearls: level.startingPearls,
    pearlLifetimeMs: PEARL_LIFETIME_MS,
    defenders: defenderDefs,
    enemies: enemyDefs,
    wave: level.wave,
    fusions: fusionRecipes,
    // Quick-play tides are endless survival; the campaign is fixed-length (no key).
    ...(level.endless ? { endless: true } : {}),
    // Attach the deck only when one is given (mirrors the `modifiers` spread
    // above so `buildScenario()` stays byte-identical under exactOptionalPropertyTypes).
    ...(deckDefenderIds && deckDefenderIds.length > 0 ? { deckDefenderIds } : {}),
  };
}

/** The VIEW theme for a level id — a numeric campaign level uses its map's theme;
 *  the hand-authored quick-play levels are coastal. The core never sees this; only
 *  GameScene reads it (setActiveTheme) to skin the board + ambient. */
export function themeForLevel(levelId: LevelId): ThemeId {
  return typeof levelId === 'number' ? resolveLevel(levelId).map.theme : 'coastal';
}
