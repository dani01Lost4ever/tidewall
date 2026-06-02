/** Board, layout, and pacing constants. All pixel values are in the fixed internal resolution. */

export const TILE = 96;
export const BOARD_ROWS = 5;
export const BOARD_COLS = 9;

/** Fixed simulation step (~60 Hz). The view pumps this via a delta accumulator. */
export const STEP_MS = 16;

// Layout (internal resolution): lighthouse strip | board | sea strip, with HUD top + palette bottom.
export const BOARD_X = 192; // left margin (lighthouse)
// Board top offset. DECOUPLED from the HUD bar height (HUD_TOP_H below): BOARD_Y
// is now larger than the bar so the per-row perspective lift can raise the back
// rows clear of the bar. INVARIANT: BOARD_Y - (BOARD_ROWS - 1) * ROW_LIFT_STEP
// >= HUD_TOP_H, i.e. the lifted top of row 0 sits at or below the bar's bottom.
// Currently 188 - 4*18 = 116 >= 108, giving +8px of clearance under the bar.
export const BOARD_Y = 188; // board top offset (NOT the HUD bar height — see HUD_TOP_H)
/** Solid top-bar (HUD) height. Was implicitly BOARD_Y (132); now decoupled. */
export const HUD_TOP_H = 108;
export const GAME_WIDTH = BOARD_X + BOARD_COLS * TILE + 96; // 1152
/** Height of the bottom palette strip (solid HUD bar). */
export const PALETTE_H = 124;
export const GAME_HEIGHT = BOARD_Y + BOARD_ROWS * TILE + PALETTE_H; // 188 + 480 + 124 = 792

export const STARTING_PEARLS = 150;
export const PEARL_LIFETIME_MS = 9000;

/**
 * Deck (loadout) size bounds — the single source of truth shared by
 * DeckSelectScene and the menu wiring. DECK_MAX_SIZE is a deliberate tunable
 * (6, not 3) so quick-play (5 defenders today, 10 later) and the campaign
 * forced-choice auto-skip both behave sensibly.
 */
export const DECK_MIN_SIZE = 1;
export const DECK_MAX_SIZE = 6;

/** Shared font sizes (internal-resolution px). */
export const FONT = {
  xs: '18px',
  sm: '24px',
  md: '30px',
  lg: '40px',
  xl: '52px',
  title: '92px',
} as const;
