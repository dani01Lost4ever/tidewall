import type { ThemeId } from '../config/maps';

/**
 * Per-map VISUAL themes (VIEW-only). Each map skins the board cells + the ambient
 * layers without touching the pure core. A module-level ACTIVE theme is set when a
 * level starts (GameScene.create, from the level's map); palette.cellColor reads it
 * for the dry/flooded tints, and AmbientRenderer reads its `ambient` tints for the
 * water/foam/kelp/sand/horizon/reef layers (a cheap setTint re-skin — no re-baking).
 *
 * `coastal` reproduces today's look EXACTLY (current shades + identity 0xffffff
 * tints), so the seam is invisible until a map ships a different palette.
 */
export interface ThemePalette {
  /** Board cell checker tones (dry, by (row+col) parity). */
  readonly dryShades: readonly [number, number];
  /** Board cell checker tones (flooded). */
  readonly floodedShades: readonly [number, number];
  /** Multiplicative tints applied to the ambient TileSprites/images (0xffffff = none). */
  readonly ambient: {
    readonly water: number;
    readonly whitecap: number;
    readonly kelp: number;
    readonly sand: number;
    readonly horizon: number;
    readonly reef: number;
    readonly foam: number;
  };
}

const NO_TINT = 0xffffff;

/** Coastal Shallows — today's look, verbatim. */
const COASTAL: ThemePalette = {
  dryShades: [0xcbb68a, 0xc0ac80],
  floodedShades: [0x2f6f97, 0x2a6488],
  ambient: { water: NO_TINT, whitecap: NO_TINT, kelp: NO_TINT, sand: NO_TINT, horizon: NO_TINT, reef: NO_TINT, foam: NO_TINT },
};

/** Tide Pools — a warm teal-green lagoon: greener water/foam, paler greenish sand. */
const TIDEPOOLS: ThemePalette = {
  dryShades: [0xcfc59a, 0xc4ba8e],
  floodedShades: [0x2fa088, 0x2a8f7a],
  ambient: { water: 0x7fd8c8, whitecap: 0xd8f5ec, kelp: 0x9fd0b0, sand: 0xcfd8c4, horizon: 0xbfe8e0, reef: 0xb0e0d0, foam: 0xd8f5ec },
};

/** Storm Coast — an overcast, desaturated grey-blue squall: leaden water, pale
 *  whitecaps, washed-out sand. */
const STORM: ThemePalette = {
  dryShades: [0xa9a48f, 0x9e9a85],
  floodedShades: [0x3a5f7a, 0x35586f],
  ambient: { water: 0x9fb8cc, whitecap: 0xe4ecf4, kelp: 0x8a98a8, sand: 0xbcbfc2, horizon: 0xb0bdcb, reef: 0x9aa8b8, foam: 0xe4ecf4 },
};

/** Rocky Cliffs — a warm, sun-baked rocky shore: ruddy tan stone, hard light. */
const CLIFFS: ThemePalette = {
  dryShades: [0xc2a878, 0xb79d6d],
  floodedShades: [0x46688a, 0x3f5d7d],
  ambient: { water: 0xbcc8d4, whitecap: 0xeef2f6, kelp: 0x9aa48f, sand: 0xc8b48c, horizon: 0xc6cad0, reef: 0xb0a488, foam: 0xeef2f6 },
};

/** The Deep — a dark abyssal trench: inky blue-purple water, bioluminescent edges. */
const DEEP: ThemePalette = {
  dryShades: [0x7c7494, 0x706987],
  floodedShades: [0x2a3f70, 0x243a66],
  ambient: { water: 0x6a86c0, whitecap: 0xbcd0f0, kelp: 0x4a5a8a, sand: 0x8a86a4, horizon: 0x6a78b0, reef: 0x6a6a9c, foam: 0xbcd0f0 },
};

export const THEMES: Record<ThemeId, ThemePalette> = {
  coastal: COASTAL,
  tidepools: TIDEPOOLS,
  storm: STORM,
  cliffs: CLIFFS,
  deep: DEEP,
};

let active: ThemeId = 'coastal';

/** Set the active theme for the level about to render (call before building renderers). */
export function setActiveTheme(id: ThemeId): void {
  active = id;
}

/** The active theme's palette (read by palette.cellColor + AmbientRenderer). */
export function getTheme(): ThemePalette {
  return THEMES[active];
}
