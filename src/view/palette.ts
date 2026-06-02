import { Terrain } from '../core/types';
import { getTheme } from './themes';

/**
 * Placeholder colours. Terrain is encoded as a tint (sandy = dry, teal = flooded)
 * so the tide is readable without real art. Entity/defender colours are keyed by
 * id here — the core stays free of presentation.
 */
export const COLORS = {
  background: 0x07131f,
  sea: 0x0a2a40,
  sand: 0x3a2f23,
  lighthouseBody: 0xf2ead6,
  lighthouseStripe: 0xc8402f,
  lighthouseLight: 0xffe9a8,
  cellStroke: 0x05222f,
  waterEdge: 0x6fc3e8,
  projectile: 0xf6e96b,
  pearl: 0xc7f2ff,
  snared: 0x6aa9d6,
  hudBar: 0x0c1d2b,
  hudButton: 0x163a52,
  hudButtonActive: 0x1f5273,
  hudButtonStroke: 0x2f6f97,
  hudButtonSelected: 0xf6e96b,
  hudBevelLight: 0x2f6f97, // top+left highlight line for a tactile card bevel
  hudBevelDark: 0x06202c, // bottom+right shadow line for a tactile card bevel
  tideGaugeDry: 0xcbb68a, // tan — exposed (dry) span of the gauge
  tideGaugeFlooded: 0x2f6f97, // teal — flooded span of the gauge
  textPrimary: '#cdeeff',
  textDim: '#7fa6bd',
  textWarn: '#ffd0c2',
  inactiveAlpha: 0.3,
} as const;

const DEFENDER_COLORS: Record<string, number> = {
  oyster: 0xf3ead0,
  harpooner: 0xc06a2a,
  netter: 0x36b89a,
  spearguard: 0x2fa3c4, // aqua-steel
  anemone: 0xd98fb0, // coral
  reefguardian: 0x4fae8e, // mossy reef teal-green
  mortar: 0x8a7d52, // gunmetal-brass olive
  sporecloud: 0x7e6cc4, // spore-violet
  fortress: 0x9aa3ad, // cold pale stone-grey
  siphon: 0x2bb6c9, // bright cyan-aqua
  depthcharge: 0x577a80, // riveted gunmetal-teal iron
  urchinmine: 0x3a4670, // spiny blue-black urchin
  lobber: 0x4fae8e, // mossy reef teal-green (coral-clad catapult)
  slinger: 0x9be08a, // kelp-green sprout (Map 1 rapid pea)
  bulwark: 0xd8c49a, // sandbag tan (Map 1 wall)
};

const ENEMY_COLORS: Record<string, number> = {
  crab: 0xd8643c,
  scuttler: 0xe0a83c, // sandy-yellow — reads fast/light
  brute: 0x7a3f7d, // deep purple — reads heavy
  tortoise: 0x6f9a4e, // mossy reef-green — reads armoured
  diver: 0x2f8fce, // ocean-blue — reads aquatic
  gull: 0xe8edf2, // clean white plumage — reads flier
  swarm: 0xf25a3a, // hot red-orange — distinct from scuttler's sandy 0xe0a83c
  boss: 0x9c3320, // deep blood-orange — reads heavy capstone
};

export function cellColor(terrain: Terrain, row: number, col: number): number {
  const parity = (row + col) % 2 === 0 ? 0 : 1;
  // Board tones come from the ACTIVE map theme (coastal reproduces today's values).
  const theme = getTheme();
  return terrain === Terrain.Flooded ? theme.floodedShades[parity] : theme.dryShades[parity];
}

export function defenderColor(id: string): number {
  return DEFENDER_COLORS[id] ?? 0x9aa0a6;
}

export function enemyColor(id: string): number {
  return ENEMY_COLORS[id] ?? 0xcc4444;
}
