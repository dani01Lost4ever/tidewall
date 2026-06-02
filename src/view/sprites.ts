import type Phaser from 'phaser';
import { type PixelSprite, bakePixels, bakeSprite, bakeTile } from './pixelArt';
import {
  FOAM_H,
  FOAM_W,
  GLOW_SIZE,
  HORIZON_H,
  HORIZON_W,
  KELP_H,
  KELP_W,
  LIGHTHOUSE_H,
  LIGHTHOUSE_W,
  REEF_H,
  REEF_W,
  foamPixel,
  glowPixel,
  bombPixel,
  lilypadPixel,
  LILYPAD_SIZE,
  horizonPixel,
  kelpPixel,
  lighthousePixel,
  pearlPixel,
  reefPixel,
  waterPixel,
  whitecapPixel,
  WATER_SIZE,
  WHITECAP_SIZE,
} from './procedural';

/** Texture keys (single source of truth for view lookups). */
export const TEX = {
  crab: 'spr-crab',
  crabB: 'spr-crab-b',
  crabC: 'spr-crab-c',
  crabMid: 'spr-crab-mid',
  crabHeavy: 'spr-crab-heavy',
  scuttler: 'spr-scuttler',
  scuttlerB: 'spr-scuttler-b',
  scuttlerC: 'spr-scuttler-c',
  scuttlerMid: 'spr-scuttler-mid',
  scuttlerHeavy: 'spr-scuttler-heavy',
  brute: 'spr-brute',
  bruteB: 'spr-brute-b',
  bruteC: 'spr-brute-c',
  bruteMid: 'spr-brute-mid',
  bruteHeavy: 'spr-brute-heavy',
  // New enemies WITH damage frames (base/B/C walk + MID/HEAVY damage):
  tortoise: 'spr-tortoise',
  tortoiseB: 'spr-tortoise-b',
  tortoiseC: 'spr-tortoise-c',
  tortoiseMid: 'spr-tortoise-mid',
  tortoiseHeavy: 'spr-tortoise-heavy',
  diver: 'spr-diver',
  diverB: 'spr-diver-b',
  diverC: 'spr-diver-c',
  diverMid: 'spr-diver-mid',
  diverHeavy: 'spr-diver-heavy',
  boss: 'spr-boss',
  bossB: 'spr-boss-b',
  bossC: 'spr-boss-c',
  bossMid: 'spr-boss-mid',
  bossHeavy: 'spr-boss-heavy',
  // Small / flying enemies: base + walk only (no damage frames).
  gull: 'spr-gull',
  gullB: 'spr-gull-b',
  gullC: 'spr-gull-c',
  swarm: 'spr-swarm',
  swarmB: 'spr-swarm-b',
  oyster: 'spr-oyster',
  harpooner: 'spr-harpooner',
  netter: 'spr-netter',
  spearguard: 'spr-spearguard',
  anemone: 'spr-anemone',
  reefguardian: 'spr-reefguardian',
  mortar: 'spr-mortar',
  sporecloud: 'spr-sporecloud',
  fortress: 'spr-fortress',
  siphon: 'spr-siphon',
  // New defenders (AoE / trap / lobber roster):
  depthcharge: 'spr-depthcharge',
  urchinmine: 'spr-urchinmine',
  lobber: 'spr-lobber',
  pearl: 'spr-pearl',
  coin: 'spr-coin', // 16×16 gold coin icon (HUD/Menu/Shop currency badge)
  bomb: 'spr-bomb', // 16×16 one-use bomb icon (shop item + HUD button + armed ghost)
  lilypad: 'spr-lilypad', // 28×28 lily pad platform (hosts a land defender on water)
  mower: 'spr-mower', // compact metal lawnmower at each row's lighthouse edge (I5 last-ditch save)
  harpoon: 'spr-harpoon',
  lighthouse: 'spr-lighthouse',
  reef: 'spr-reef', // baked reef-bed plate (left shore, behind the lighthouse)
  coral: 'spr-coral', // foreground reef accent (coral clump)
  reefRock: 'spr-reef-rock', // foreground reef accent (rock cluster)
  sand: 'tile-sand',
  water: 'tile-water',
  whitecap: 'tile-whitecap',
  horizon: 'spr-horizon',
  kelp: 'spr-kelp',
  foam: 'spr-foam',
  foamB: 'spr-foam-b',
  shadow: 'spr-shadow',
  glow: 'spr-glow',
} as const;

/** Mirror an N-char (ASCII) left half into a 2N-wide symmetric row. */
const m = (left: string): string => {
  let right = '';
  for (let i = left.length - 1; i >= 0; i -= 1) {
    right += left.charAt(i);
  }
  return left + right;
};

// ---- Crab (32×32, shaded carapace, raised claws, eyes, legs) ----------------
const CRAB: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a1d10, // darkest carapace tone (K) — crisp rim on sand + water
  rimLight: 0xffc89a, // top-left key light, one step over the brightest body tone (B)
  palette: {
    K: 0x5a1d10, D: 0x9c3320, O: 0xcf4a26, L: 0xe86c3c, B: 0xf59c63, E: 0x1c1622, W: 0xf2e6d6, m: 0x6e2415,
  },
  rows: [
    '................',
    '.....KKKK.......',
    '....KDDDOK......',
    '....KDOOLOK.....',
    '...KDOOLLLK.....',
    '...KDOLLBBLK....',
    '...KDOLLLLLK....',
    '...KDOOLLLLK....',
    '...KKDOOOLLK....',
    '....KKDOOOK..KK.',
    '.....KKDOK..KEEK',
    '......KDOK.KDEWK',
    '......KDOKKDOOOO',
    '.....KDOODOOOOOL',
    '....KDOOOOOOOOLL',
    '...KDOOOOOOOLLLB',
    '..KDOOOOOOOLLLLL',
    '..KDOOOOmOOOLLLL',
    '.KDOOOOOOOOOOOLL',
    '.KDOOOOOOOmOOOOO',
    '.KDDOOOOOOOOOOOO',
    'KKDDOOOOOOOOOOOO',
    '..KKDDDOOOOOOOOO',
    'K..KKDDDDOOOOOOO',
    '.KK..KKDDDDDDDOO',
    'K..KK...KKDDDDDm',
    '.KK..KK....KKDDm',
    'K..KK..KK....KKD',
    '..KK....KK....KK',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Crab walk frame B: WIDE leg/claw swing (carapace + eyes identical) -----
// Rows 0-21 (dome, eyes E/W, body) are byte-identical to CRAB; ONLY the lower
// leg rows (22-28) are redrawn so the legs sweep ~4-6px wider/forward — the
// front leg reaches the outer edge (col 0) and the mid legs splay out. The
// carapace tail pixels (D/O/m) inside those rows are preserved exactly, so only
// the limbs move frame-to-frame, which is what makes the 4fps cycle read as a
// scuttle.
const CRAB_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a1d10, // matches CRAB (darkest carapace tone K)
  rimLight: 0xffc89a, // matches CRAB (top-left key light)
  palette: CRAB.palette,
  rows: [
    '................',
    '.....KKKK.......',
    '....KDDDOK......',
    '....KDOOLOK.....',
    '...KDOOLLLK.....',
    '...KDOLLBBLK....',
    '...KDOLLLLLK....',
    '...KDOOLLLLK....',
    '...KKDOOOLLK....',
    '....KKDOOOK..KK.',
    '.....KKDOK..KEEK',
    '......KDOK.KDEWK',
    '......KDOKKDOOOO',
    '.....KDOODOOOOOL',
    '....KDOOOOOOOOLL',
    '...KDOOOOOOOLLLB',
    '..KDOOOOOOOLLLLL',
    '..KDOOOOmOOOLLLL',
    '.KDOOOOOOOOOOOLL',
    '.KDOOOOOOOmOOOOO',
    '.KDDOOOOOOOOOOOO',
    'KKDDOOOOOOOOOOOO',
    '.KK.DDDOOOOOOOOO',
    'KK...DDDDOOOOOOO',
    'K..KK.KDDDDDDDOO',
    '.KK.KK..KKDDDDDm',
    'K..KK.KK...KKDDm',
    '.KK.KK.KK....KKD',
    'K..KK.KK....KK..',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Crab walk frame C: NEUTRAL leg pose (legs tucked/centred) --------------
// The mid-step pose between CRAB and CRAB_B: rows 0-21 are again byte-identical
// to CRAB (same dome/eyes/body), and the legs hang straighter and pulled inward
// (a narrower footprint than either CRAB or CRAB_B). Sequencing this between the
// wide poses (neutral -> wide -> neutral) gives the 3-step cycle a snappier bob.
const CRAB_C: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a1d10, // matches CRAB (darkest carapace tone K)
  rimLight: 0xffc89a, // matches CRAB (top-left key light)
  palette: CRAB.palette,
  rows: [
    '................',
    '.....KKKK.......',
    '....KDDDOK......',
    '....KDOOLOK.....',
    '...KDOOLLLK.....',
    '...KDOLLBBLK....',
    '...KDOLLLLLK....',
    '...KDOOLLLLK....',
    '...KKDOOOLLK....',
    '....KKDOOOK..KK.',
    '.....KKDOK..KEEK',
    '......KDOK.KDEWK',
    '......KDOKKDOOOO',
    '.....KDOODOOOOOL',
    '....KDOOOOOOOOLL',
    '...KDOOOOOOOLLLB',
    '..KDOOOOOOOLLLLL',
    '..KDOOOOmOOOLLLL',
    '.KDOOOOOOOOOOOLL',
    '.KDOOOOOOOmOOOOO',
    '.KDDOOOOOOOOOOOO',
    'KKDDOOOOOOOOOOOO',
    '..KKDDDOOOOOOOOO',
    '..KK.DDDDOOOOOOO',
    '...KK..DDDDDDDOO',
    '...KK.KK..DDDDDm',
    '...KK..KK..KKDDm',
    '....KK..KK..KK.D',
    '....KK..KK..KK..',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Crab damaged _MID (~33-66% hp): ONE claw torn off + carapace cracks -----
// A static damage pose (the walk anim is frozen below 66% hp in EntityRenderer,
// so this single frame stands in for the moving crab). Reuses CRAB.palette. The
// LEFT raised claw / eye-stalk (rows 9-12) is gone and two K crack pixels are
// bitten out of the dome highlight. Legs (rows 22-28) are identical to CRAB so
// only the upper body visibly degrades. Authored as full 32-char rows (NOT m())
// because the damage is asymmetric — one claw lost, the other intact.
const CRAB_MID: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a1d10, // matches CRAB (darkest carapace tone K)
  rimLight: 0xffc89a, // matches CRAB (top-left key light)
  palette: CRAB.palette,
  rows: [
    '................................',
    '.....KKKK..............KKKK.....',
    '....KDDDOK............KODDDK....',
    '....KDOOLOK..........KOLOODK....',
    '...KDOOLLLK..........KLLLOODK...',
    '...KDOLLBBKK........KLBBLLODK...',
    '...KDOLLLLLK........KLLLLLODK...',
    '...KDOOLLLLK........KKLLLOODK...',
    '...KKDOOOLLK........KLLOOODKK...',
    '....KKDOOOK......KK..KOOODKK....',
    '.....KKDOK......KEEK..KODKK.....',
    '......KDOK......KWEDK.KODK......',
    '......KDOK......OOOODKKODK......',
    '.....KDOODOOOOOLLOOOOODOODK.....',
    '....KDOOOOOOOOLLLLOOOOOOOODK....',
    '...KDOOOOOOOLLLBBLLLOOOOOOODK...',
    '..KDOOOOOOOLLLLLLLLLLOOOOOOODK..',
    '..KDOOOOmOOOLLLLLLLLOOOmOOOODK..',
    '.KDOOOOOOOOOOOLLLLOOOOOOOOOOODK.',
    '.KDOOOOOOOmOOOOOOOOOOmOOOOOOODK.',
    '.KDDOOOOOOOOOOOOOOOOOOOOOOOODDK.',
    'KKDDOOOOOOOOOOOOOOOOOOOOOOOODDKK',
    '..KKDDDOOOOOOOOOOOOOOOOOODDDKK..',
    'K..KKDDDDOOOOOOOOOOOOOODDDDKK..K',
    '.KK..KKDDDDDDDOOOODDDDDDDKK..KK.',
    'K..KK...KKDDDDDmmDDDDDKK...KK..K',
    '.KK..KK....KKDDmmDDKK....KK..KK.',
    'K..KK..KK....KKDDKK....KK..KK..K',
    '..KK....KK....KKKK....KK....KK..',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Crab damaged _HEAVY (<33% hp): BOTH claws gone, dome chipped + cracked ---
// The most-broken static pose. BOTH eye-stalks/claws (rows 9-12) are torn away,
// the dome crown (row 1) is chipped to stubs, and several K cracks fracture the
// carapace. Same CRAB.palette + identical legs; only the body silhouette decays.
const CRAB_HEAVY: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a1d10, // matches CRAB (darkest carapace tone K)
  rimLight: 0xffc89a, // matches CRAB (top-left key light)
  palette: CRAB.palette,
  rows: [
    '................................',
    '.......KK..............K..K.....',
    '....KDDDOK............KODDDK....',
    '....KDOOLOK..........KOLOODK....',
    '...KDOOLLKK..........KLLLOODK...',
    '...KDOLLBBLK........KLBBLLODK...',
    '...KDOLLLLLK........KLLLLLODK...',
    '...KDOOLLLLK........KLKLLOODK...',
    '...KKDOOOLLK........KLLOOODKK...',
    '....KKDOOOK..........KOOODKK....',
    '.....KKDOK............KODKK.....',
    '......KDOK............KODK......',
    '......KDOK............KODK......',
    '.....KDOODOOOOOLLOOOOODOODK.....',
    '....KDOOOOOOOOLLLLOOOOOOOODK....',
    '...KDOOOOOOOLLKBBLLLOOOOOOODK...',
    '..KDOOOOOOOLLLLLLKLLLOOOOOOODK..',
    '..KDOOOOmOOOLLLLLLLLOOOmOOOODK..',
    '.KDOOOOOOOOOOOLLLLOOOOOOOOOOODK.',
    '.KDOOOOOOOmOOOOOOOOOOmOOOOOOODK.',
    '.KDDOOOOOOOOOOOOOOOOOOOOOOOODDK.',
    'KKDDOOOOOOOOOOOOOOOOOOOOOOOODDKK',
    '..KKDDDOOOOOOOOOOOOOOOOOODDDKK..',
    'K..KKDDDDOOOOOOOOOOOOOODDDDKK..K',
    '.KK..KKDDDDDDDOOOODDDDDDDKK..KK.',
    'K..KK...KKDDDDDmmDDDDDKK...KK..K',
    '.KK..KK....KKDDmmDDKK....KK..KK.',
    'K..KK..KK....KKDDKK....KK..KK..K',
    '..KK....KK....KKKK....KK....KK..',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Scuttler (32×32, lean sandy crab; smaller carapace, long thin legs) ----
// A fast/fragile enemy. Authored exactly like CRAB via the mirror helper m()
// (each literal is the left 16 cols), and following the same 3-frame convention:
// rows 0-21 (a SMALLER, lighter sandy dome + eyes + slim body) are byte-identical
// across SCUTTLER / SCUTTLER_B / SCUTTLER_C; only the lower leg rows (22-28) are
// redrawn so the long thin legs sweep. Palette keys off ENEMY_COLORS.scuttler
// (0xe0a83c) — sandy O with lighter L/B highlights — so it reads light and quick.
const SCUTTLER: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x6b4f12, // darkest sandy shell tone (K)
  rimLight: 0xfff0c0, // top-left key light, one step over the brightest body tone (B)
  palette: {
    K: 0x6b4f12, D: 0xb88a26, O: 0xe0a83c, L: 0xf0c869, B: 0xfbe39a, E: 0x1c1622, W: 0xf2e6d6, m: 0x8a6418,
  },
  rows: [
    '................',
    '................',
    '......KKK.......',
    '.....KDDOK......',
    '.....KDOLOK.....',
    '.....KDOLLK.....',
    '.....KDOLBLK....',
    '......KDOLLK....',
    '......KKDOLK....',
    '.......KKDOK.KK.',
    '........KDOK.KEK',
    '........KDOKKDEW',
    '........KDOKDOOO',
    '.......KDOODOOOL',
    '......KDOOOOOOLL',
    '.....KDOOOOOLLLB',
    '.....KDOOOOOLLLL',
    '....KDOOOmOOOLLL',
    '....KDOOOOOOOOLL',
    '....KDOOOOmOOOOO',
    '....KDDOOOOOOOOO',
    '...KKDDOOOOOOOOO',
    '.KKK.KDDOOOOOOOO',
    'K....KK.DDDOOOOO',
    '.KKK...KK.DDDDDO',
    'K...KKK..KK.DDDm',
    '.KKK...KKK..KKDm',
    'K...KKK...KKK..K',
    '.KKK...KKK...KK.',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Scuttler walk frame B: WIDE splayed leg sweep (carapace identical) ------
// Rows 0-21 byte-identical to SCUTTLER; ONLY leg rows 22-28 redrawn so the long
// thin legs splay out wider/forward (the leading leg reaches the outer edge),
// preserving the carapace tail pixels (D/O/m) exactly — same intent as CRAB_B.
const SCUTTLER_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x6b4f12, // matches SCUTTLER (darkest sandy shell tone K)
  rimLight: 0xfff0c0, // matches SCUTTLER (top-left key light)
  palette: SCUTTLER.palette,
  rows: [
    '................',
    '................',
    '......KKK.......',
    '.....KDDOK......',
    '.....KDOLOK.....',
    '.....KDOLLK.....',
    '.....KDOLBLK....',
    '......KDOLLK....',
    '......KKDOLK....',
    '.......KKDOK.KK.',
    '........KDOK.KEK',
    '........KDOKKDEW',
    '........KDOKDOOO',
    '.......KDOODOOOL',
    '......KDOOOOOOLL',
    '.....KDOOOOOLLLB',
    '.....KDOOOOOLLLL',
    '....KDOOOmOOOLLL',
    '....KDOOOOOOOOLL',
    '....KDOOOOmOOOOO',
    '....KDDOOOOOOOOO',
    '...KKDDOOOOOOOOO',
    'KK...DDOOOOOOOOO',
    '.KKK..K.DDDOOOOO',
    'K...KK.KK.DDDDDO',
    '.KKK.KK..KK.DDDm',
    'K...KK.KKK..KKDm',
    '.KKK.KK...KKK..K',
    'K...KK.KKK...KK.',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Scuttler walk frame C: NEUTRAL tucked legs (narrow footprint) ----------
// Mid-step pose between SCUTTLER and SCUTTLER_B: rows 0-21 byte-identical, legs
// pulled straighter/inward for a narrower footprint, mirroring the CRAB_C role.
const SCUTTLER_C: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x6b4f12, // matches SCUTTLER (darkest sandy shell tone K)
  rimLight: 0xfff0c0, // matches SCUTTLER (top-left key light)
  palette: SCUTTLER.palette,
  rows: [
    '................',
    '................',
    '......KKK.......',
    '.....KDDOK......',
    '.....KDOLOK.....',
    '.....KDOLLK.....',
    '.....KDOLBLK....',
    '......KDOLLK....',
    '......KKDOLK....',
    '.......KKDOK.KK.',
    '........KDOK.KEK',
    '........KDOKKDEW',
    '........KDOKDOOO',
    '.......KDOODOOOL',
    '......KDOOOOOOLL',
    '.....KDOOOOOLLLB',
    '.....KDOOOOOLLLL',
    '....KDOOOmOOOLLL',
    '....KDOOOOOOOOLL',
    '....KDOOOOmOOOOO',
    '....KDDOOOOOOOOO',
    '...KKDDOOOOOOOOO',
    '..KK.KDDOOOOOOOO',
    '..KK..KK.DDDOOOO',
    '...KK..KK.DDDDDO',
    '...KK.KK..KKDDDm',
    '...KK..KKK..KKDm',
    '....KK..KKK..KK.',
    '....KK..KKK..KK.',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Scuttler damaged _MID (~33-66% hp): ONE thin claw lost + shell cracks ---
// Static damage pose (walk frozen below 66% hp). Reuses SCUTTLER.palette. The
// LEFT slim eye-stalk/claw (rows 9-12) is snapped off and two K crack pixels bite
// the sandy dome. Legs (rows 22-28) match SCUTTLER. Full 32-char asymmetric rows.
const SCUTTLER_MID: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x6b4f12, // matches SCUTTLER (darkest sandy shell tone K)
  rimLight: 0xfff0c0, // matches SCUTTLER (top-left key light)
  palette: SCUTTLER.palette,
  rows: [
    '................................',
    '................................',
    '......KKK..............KKK......',
    '.....KDDOK............KODDK.....',
    '.....KDOLOK..........KOLODK.....',
    '.....KDOLLK..........KLLODK.....',
    '.....KDOKBLK........KLBLODK.....',
    '......KDOLLK........KLLODK......',
    '......KKDOLK........KLODKK......',
    '.......KKDOK.....KK.KODKK.......',
    '........KDOK....KEK.KODK........',
    '........KDOK....WEDKKODK........',
    '........KDO......OODKODK........',
    '.......KDOODOOOLLOOODOODK.......',
    '......KDOOOOOOLLLLOOOOOODK......',
    '.....KDOOOOOLLLBBLLLOOOOODK.....',
    '.....KDOOOOOLLLLLLLLOOKOODK.....',
    '....KDOOOmOOOLLLLLLOOOmOOODK....',
    '....KDOOOOOOOOLLLLOOOOOOOODK....',
    '....KDOOOOmOOOOOOOOOOmOOOODK....',
    '....KDDOOOOOOOOOOOOOOOOOODDK....',
    '...KKDDOOOOOOOOOOOOOOOOOODDKK...',
    '.KKK.KDDOOOOOOOOOOOOOOOODDK.KKK.',
    'K....KK.DDDOOOOOOOOOODDD.KK....K',
    '.KKK...KK.DDDDDOODDDDD.KK...KKK.',
    'K...KKK..KK.DDDmmDDD.KK..KKK...K',
    '.KKK...KKK..KKDmmDKK..KKK...KKK.',
    'K...KKK...KKK..KK..KKK...KKK...K',
    '.KKK...KKK...KK..KK...KKK...KKK.',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Scuttler damaged _HEAVY (<33% hp): both claws gone, dome chipped/cracked -
// Most-broken static pose. BOTH eye-stalks/claws (rows 9-12) torn off, the dome
// crown (row 2) chipped to nubs, several K cracks. Same SCUTTLER.palette + legs.
const SCUTTLER_HEAVY: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x6b4f12, // matches SCUTTLER (darkest sandy shell tone K)
  rimLight: 0xfff0c0, // matches SCUTTLER (top-left key light)
  palette: SCUTTLER.palette,
  rows: [
    '................................',
    '................................',
    '.......K................K.......',
    '.....KDDOK............KODDK.....',
    '.....KDOLOK..........KOLODK.....',
    '.....KDOKLK..........KLLODK.....',
    '.....KDOLBLK........KLKLODK.....',
    '......KDOLLK........KLLODK......',
    '......KKDOLK........KLODKK......',
    '.......KKDOK........KODKK.......',
    '........KDOK........KODK........',
    '........KDO..........ODK........',
    '........KDO..........ODK........',
    '.......KDOODOOOLLOOODOODK.......',
    '......KDOOOOKOLLLLOOOOOODK......',
    '.....KDOOOOOLLLBBLLLOOOOODK.....',
    '.....KDOOOOOLLLLLLLKOOOOODK.....',
    '....KDOOOmOOOLLLLLLOOOmOOODK....',
    '....KDOOOOOOOOLLLLOOOOOOOODK....',
    '....KDOOOOmOOOOOOOOOOmOOOODK....',
    '....KDDOOOOOOOOOOOOOOOOOODDK....',
    '...KKDDOOOOOOOOOOOOOOOOOODDKK...',
    '.KKK.KDDOOOOOOOOOOOOOOOODDK.KKK.',
    'K....KK.DDDOOOOOOOOOODDD.KK....K',
    '.KKK...KK.DDDDDOODDDDD.KK...KKK.',
    'K...KKK..KK.DDDmmDDD.KK..KKK...K',
    '.KKK...KKK..KKDmmDKK..KKK...KKK.',
    'K...KKK...KKK..KK..KKK...KKK...K',
    '.KKK...KKK...KK..KK...KKK...KKK.',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Brute (32×32, wide armored carapace, spiked ridge; deep-purple) --------
// A slow, tanky wall-breaker. Authored like CRAB via m() (left 16 cols) and the
// same 3-frame convention: rows 0-21 (a WIDE heavy dome with a spiked top ridge
// 'S', eyes, and a broad armoured body) are byte-identical across BRUTE /
// BRUTE_B / BRUTE_C; only leg rows (22-28) are redrawn so the thick legs trudge.
// Palette keys off ENEMY_COLORS.brute (0x7a3f7d) — deep purple O with violet L/B
// highlights and a near-white spike tip — so it reads heavy and armoured.
const BRUTE: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2a1330, // darkest armoured carapace tone (K)
  rimLight: 0xe6d2ea, // top-left key light, one step over the brightest body tone (B/S)
  palette: {
    K: 0x2a1330, D: 0x55265a, O: 0x7a3f7d, L: 0xa566a8, B: 0xc99fcb, E: 0x140a18, W: 0xf2e6f4, m: 0x3d1c42, S: 0xe6d2ea,
  },
  rows: [
    '......S.S.S.....',
    '.....SDSDSDK....',
    '....KDDDDDDOK...',
    '...KDDOOOOLDOK..',
    '...KDOOLLLLLOK..',
    '..KDOLLLBBLLLK..',
    '..KDOLLLLLLLLK..',
    '..KDOOLLLLLLOK..',
    '..KKDOOOOOOLLK..',
    '...KKDOOOOOOK.KK',
    '....KKDOOOOK.KEE',
    '.....KDOOK.KDEEW',
    '.....KDOOKKDOOOO',
    '....KDOOODOOOOOL',
    '...KDOOOOOOOOOLL',
    '..KDOOOOOOOOLLLB',
    '.KDOOOOOOOOLLLLL',
    '.KDOOOOmOOOOLLLL',
    'KDOOOOOOOOOOOOLL',
    'KDOOOOOOOmOOOOOO',
    'KDDOOOOOOOOOOOOO',
    'KDDOOOOOOOOOOOOO',
    'KKDDDOOOOOOOOOOO',
    'K.KKDDDDOOOOOOOO',
    'KK..KKDDDDDDDOOO',
    '.KK...KKDDDDDDDm',
    'KK.KK...KKKDDDDm',
    '.KK.KK....KKKDDm',
    'KK..KK......KKDD',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Brute walk frame B: WIDE heavy leg stomp (carapace + ridge identical) ---
// Rows 0-21 byte-identical to BRUTE; ONLY leg rows 22-28 redrawn so the thick
// legs stomp wider/forward, carapace tail (D/O/m) preserved — like CRAB_B.
const BRUTE_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2a1330, // matches BRUTE (darkest armoured carapace tone K)
  rimLight: 0xe6d2ea, // matches BRUTE (top-left key light)
  palette: BRUTE.palette,
  rows: [
    '......S.S.S.....',
    '.....SDSDSDK....',
    '....KDDDDDDOK...',
    '...KDDOOOOLDOK..',
    '...KDOOLLLLLOK..',
    '..KDOLLLBBLLLK..',
    '..KDOLLLLLLLLK..',
    '..KDOOLLLLLLOK..',
    '..KKDOOOOOOLLK..',
    '...KKDOOOOOOK.KK',
    '....KKDOOOOK.KEE',
    '.....KDOOK.KDEEW',
    '.....KDOOKKDOOOO',
    '....KDOOODOOOOOL',
    '...KDOOOOOOOOOLL',
    '..KDOOOOOOOOLLLB',
    '.KDOOOOOOOOLLLLL',
    '.KDOOOOmOOOOLLLL',
    'KDOOOOOOOOOOOOLL',
    'KDOOOOOOOmOOOOOO',
    'KDDOOOOOOOOOOOOO',
    'KDDOOOOOOOOOOOOO',
    '.KKDDDOOOOOOOOOO',
    'KK..DDDDOOOOOOOO',
    '.KK..KKDDDDDDDOO',
    'KK.KK...KKDDDDDm',
    '.KK.KK.KK..KDDDm',
    'KK..KK.KK...KKDm',
    '.KK.KK.KK....KKD',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Brute walk frame C: NEUTRAL planted legs (narrow footprint) ------------
// Mid-step pose between BRUTE and BRUTE_B: rows 0-21 byte-identical, legs pulled
// straighter/inward for a narrower planted footprint, mirroring CRAB_C's role.
const BRUTE_C: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2a1330, // matches BRUTE (darkest armoured carapace tone K)
  rimLight: 0xe6d2ea, // matches BRUTE (top-left key light)
  palette: BRUTE.palette,
  rows: [
    '......S.S.S.....',
    '.....SDSDSDK....',
    '....KDDDDDDOK...',
    '...KDDOOOOLDOK..',
    '...KDOOLLLLLOK..',
    '..KDOLLLBBLLLK..',
    '..KDOLLLLLLLLK..',
    '..KDOOLLLLLLOK..',
    '..KKDOOOOOOLLK..',
    '...KKDOOOOOOK.KK',
    '....KKDOOOOK.KEE',
    '.....KDOOK.KDEEW',
    '.....KDOOKKDOOOO',
    '....KDOOODOOOOOL',
    '...KDOOOOOOOOOLL',
    '..KDOOOOOOOOLLLB',
    '.KDOOOOOOOOLLLLL',
    '.KDOOOOmOOOOLLLL',
    'KDOOOOOOOOOOOOLL',
    'KDOOOOOOOmOOOOOO',
    'KDDOOOOOOOOOOOOO',
    'KDDOOOOOOOOOOOOO',
    'KKDDDOOOOOOOOOOO',
    'K.KKDDDDOOOOOOOO',
    '.KK..KDDDDDDDOOO',
    '.KK..KK.KDDDDDDm',
    '..KK.KK.KK.KDDDm',
    '..KK.KK.KK..KKDm',
    '..KK.KK.KK...KKD',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Brute damaged _MID (~33-66% hp): ONE heavy claw torn off + cracks -------
// Static damage pose (walk frozen below 66% hp). Reuses BRUTE.palette. The LEFT
// thick claw / eye-stalk (rows 9-12) is ripped away while the spiked top ridge
// still stands, and two K crack pixels split the armoured dome. Legs (rows 22-28)
// match BRUTE. Full 32-char asymmetric rows (one claw lost, the other intact).
const BRUTE_MID: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2a1330, // matches BRUTE (darkest armoured carapace tone K)
  rimLight: 0xe6d2ea, // matches BRUTE (top-left key light)
  palette: BRUTE.palette,
  rows: [
    '......S.S.S..........S.S.S......',
    '.....SDSDSDK........KDSDSDS.....',
    '....KDDDDDDOK......KODDDDDDK....',
    '...KDDOOOOLDOK....KODLOOOODDK...',
    '...KDOOLLLLLOK....KOLLLLLOODK...',
    '..KDOLLLBBLLLK....KLLLBBLLLODK..',
    '..KDOLLLKLLLLK....KLLLLLLLLODK..',
    '..KDOOLLLLLLOK....KOLLLLLLOODK..',
    '..KKDOOOOOOLLK....KLLOOOOOODKK..',
    '...KKDOOOOOOK....K.KOOOOOODKK...',
    '....KKDOOOOK......K.KOOOODKK....',
    '.....KDOOK..........K.KOODK.....',
    '.....KDOOK..........DKKOODK.....',
    '....KDOOODOOOOOLLOOOOODOOODK....',
    '...KDOOOOOOOOOLLLLOOOOOOOOODK...',
    '..KDOOOOOOOOLLLBBLLLOOOOKOOODK..',
    '.KDOOOOOOOOLLLLLLLLLLOOOOOOOODK.',
    '.KDOOOOmOOOOLLLLLLLLOOOOmOOOODK.',
    'KDOOOOOOOOOOOOLLLLOOOOOOOOOOOODK',
    'KDOOOOOOOmOOOOOOOOOOOOmOOOOOOODK',
    'KDDOOOOOOOOOOOOOOOOOOOOOOOOOODDK',
    'KDDOOOOOOOOOOOOOOOOOOOOOOOOOODDK',
    'KKDDDOOOOOOOOOOOOOOOOOOOOOODDDKK',
    'K.KKDDDDOOOOOOOOOOOOOOOODDDDKK.K',
    'KK..KKDDDDDDDOOOOOODDDDDDDKK..KK',
    '.KK...KKDDDDDDDmmDDDDDDDKK...KK.',
    'KK.KK...KKKDDDDmmDDDDKKK...KK.KK',
    '.KK.KK....KKKDDmmDDKKK....KK.KK.',
    'KK..KK......KKDDDDKK......KK..KK',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Brute damaged _HEAVY (<33% hp): both claws gone, ridge + dome shattered --
// Most-broken static pose. BOTH thick claws/eye-stalks (rows 9-12) torn off, the
// spiked top ridge (rows 0-1) snapped down to a couple stubs, and several K cracks
// fracture the armour. Same BRUTE.palette + identical legs; body silhouette decays.
const BRUTE_HEAVY: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2a1330, // matches BRUTE (darkest armoured carapace tone K)
  rimLight: 0xe6d2ea, // matches BRUTE (top-left key light)
  palette: BRUTE.palette,
  rows: [
    '........S..............S........',
    '......DSDSDK........KDSDSD......',
    '....KDDDDDDOK......KODDDDDDK....',
    '...KDDOOOOLDOK....KODLOOOODDK...',
    '...KDOOLLLLLOK....KOLLLLLOODK...',
    '..KDOLLLBKLLLK....KLLLBBLLLODK..',
    '..KDOLLLLLLLLK....KLLLKLLLLODK..',
    '..KDOOLLLLLKOK....KOLLLLLLOODK..',
    '..KKDOOOOOOLLK....KLLOOOOOODKK..',
    '...KKDOOOOOOK......KOOOOOODKK...',
    '....KKDOOOOK........KOOOODKK....',
    '.....KDOOK............KOODK.....',
    '.....KDOOK............KOODK.....',
    '....KDOOODOOOOOLLOOOOODOOODK....',
    '...KDOOOOOOOOOLLLLOOOOOOOOODK...',
    '..KDOOOOOOOOLLLBKLLLOOOOOOOODK..',
    '.KDOOOOOOOOLLLKLLLLLLOOOOOOOODK.',
    '.KDOOOOmOOOOLLLLLLLLOOOOmOOOODK.',
    'KDOOOOOOOOOOOOLLLLOOOOOOOOOOOODK',
    'KDOOOOOOOmOOOOOOOOOOOOmOOOOOOODK',
    'KDDOOOOOOOOOOOOOOOOOOOOOOOOOODDK',
    'KDDOOOOOOOOOOOOOOOOOOOOOOOOOODDK',
    'KKDDDOOOOOOOOOOOOOOOOOOOOOODDDKK',
    'K.KKDDDDOOOOOOOOOOOOOOOODDDDKK.K',
    'KK..KKDDDDDDDOOOOOODDDDDDDKK..KK',
    '.KK...KKDDDDDDDmmDDDDDDDKK...KK.',
    'KK.KK...KKKDDDDmmDDDDKKK...KK.KK',
    '.KK.KK....KKKDDmmDDKKK....KK.KK.',
    'KK..KK......KKDDDDKK......KK..KK',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Tortoise (32×32, armoured shell + plodding legs; mossy reef-green) -----
// A slow, armoured enemy (EnemyDef.armor). Authored like CRAB via the mirror
// helper m() (each literal is the left 16 cols), same 3-frame convention: rows
// 0-21 (a high domed shell with plated ridges P + a small head poking forward)
// are byte-identical across TORTOISE / _B / _C; only the lower leg rows (22-28)
// redraw so the stumpy legs plod. Palette keys off ENEMY_COLORS.tortoise
// (0x6f9a4e) — mossy green O with pale plate highlights — so it reads armoured.
const TORTOISE: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x243318, // darkest shell tone (K)
  rimLight: 0xe2f2c8, // top-left key light, one step over the brightest body tone (B)
  palette: {
    K: 0x243318, D: 0x415a28, O: 0x6f9a4e, L: 0x9cc274, B: 0xc8e2a4, E: 0x12180a, W: 0xf2f6e6, m: 0x33491f, P: 0x52753a,
  },
  rows: [
    '................',
    '......KKKKK.....',
    '.....KDPDDPDK...',
    '....KDOOOOOPDK..',
    '...KDOOLLLLOPDK.',
    '...KDOLLBBLLOOK.',
    '..KDOPLLLLLLPOK.',
    '..KDOOLLLLLLLOK.',
    '..KDPOLLLLLLPOK.',
    '..KDOOLLLLLLOOKK',
    '..KDOPLLLLLPOKEK',
    '..KDOOLLLLLOODEW',
    '..KKDOPLLLPOKDOO',
    '...KDOOLLLOOKDOO',
    '...KKDOOOOOOKKDO',
    '....KDOOOOOODK.K',
    '....KKDDOOODDK..',
    '.....KKDDDDDKK..',
    '......KDOOODK...',
    '......KDOOODK...',
    '......KDOOLDK...',
    '......KDOOLDK...',
    '.....KDOOOLODK..',
    '.....KK.DDD.KK..',
    '....KK...K...KK.',
    '...KK....K....KK',
    '...K.....K....mK',
    '..KK.....K....KK',
    '..K......K.....K',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Tortoise walk frame B: legs plod forward (shell identical) -------------
// Rows 0-21 byte-identical to TORTOISE; only the stumpy leg rows (22-28) redraw
// so the legs step forward/wider, the shell skirt (D/O) preserved — like CRAB_B.
const TORTOISE_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x243318, // matches TORTOISE (darkest shell tone K)
  rimLight: 0xe2f2c8, // matches TORTOISE (top-left key light)
  palette: TORTOISE.palette,
  rows: [
    '................',
    '......KKKKK.....',
    '.....KDPDDPDK...',
    '....KDOOOOOPDK..',
    '...KDOOLLLLOPDK.',
    '...KDOLLBBLLOOK.',
    '..KDOPLLLLLLPOK.',
    '..KDOOLLLLLLLOK.',
    '..KDPOLLLLLLPOK.',
    '..KDOOLLLLLLOOKK',
    '..KDOPLLLLLPOKEK',
    '..KDOOLLLLLOODEW',
    '..KKDOPLLLPOKDOO',
    '...KDOOLLLOOKDOO',
    '...KKDOOOOOOKKDO',
    '....KDOOOOOODK.K',
    '....KKDDOOODDK..',
    '.....KKDDDDDKK..',
    '......KDOOODK...',
    '......KDOOODK...',
    '......KDOOLDK...',
    '......KDOOLDK...',
    '....KDOOOOLOODK.',
    '...KK.DDD.DDD.KK',
    '..KK..K....K...K',
    '.KK...K....K..KK',
    '.K....K....K..mK',
    'KK....K....K..KK',
    'K.....K....K...K',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Tortoise walk frame C: NEUTRAL planted legs (narrow footprint) ---------
// Mid-step pose between TORTOISE and TORTOISE_B: rows 0-21 byte-identical, legs
// pulled straight/inward for a narrow planted footprint, mirroring CRAB_C's role.
const TORTOISE_C: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x243318, // matches TORTOISE (darkest shell tone K)
  rimLight: 0xe2f2c8, // matches TORTOISE (top-left key light)
  palette: TORTOISE.palette,
  rows: [
    '................',
    '......KKKKK.....',
    '.....KDPDDPDK...',
    '....KDOOOOOPDK..',
    '...KDOOLLLLOPDK.',
    '...KDOLLBBLLOOK.',
    '..KDOPLLLLLLPOK.',
    '..KDOOLLLLLLLOK.',
    '..KDPOLLLLLLPOK.',
    '..KDOOLLLLLLOOKK',
    '..KDOPLLLLLPOKEK',
    '..KDOOLLLLLOODEW',
    '..KKDOPLLLPOKDOO',
    '...KDOOLLLOOKDOO',
    '...KKDOOOOOOKKDO',
    '....KDOOOOOODK.K',
    '....KKDDOOODDK..',
    '.....KKDDDDDKK..',
    '......KDOOODK...',
    '......KDOOODK...',
    '......KDOOLDK...',
    '......KDOOLDK...',
    '.....KDOOOLODK..',
    '.....KKDDDDDKK..',
    '....KK.K...K.KK.',
    '....K..K...K..K.',
    '....K..K...K.mK.',
    '....KK.K...K.KK.',
    '.......K...K....',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Tortoise damaged _MID (~33-66% hp): shell cracked, one rear leg lost ----
// Static damage pose (walk frozen below 66% hp). Reuses TORTOISE.palette. A
// jagged K crack splits the right dome and the rear-left leg is gone. Authored
// as full 32-char rows (NOT m()) because the crack + missing leg are asymmetric.
const TORTOISE_MID: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x243318, // matches TORTOISE (darkest shell tone K)
  rimLight: 0xe2f2c8, // matches TORTOISE (top-left key light)
  palette: TORTOISE.palette,
  rows: [
    '................................',
    '......KKKKKKKKKKKKKKKKKKK.......',
    '.....KDPDDPDKDPDDPDKKDDDDK......',
    '....KDOOOOOPDOOOOPDOOOOPDK......',
    '...KDOOLLLLOPLLLLOPLLLOOPDK.....',
    '...KDOLLBBLLOLLBBLLOLLBBLOOK....',
    '..KDOPLLLLLLPLLLLLLPLLKLLPOK....',
    '..KDOOLLLLLLLLLLLLLLLLLLLLOK....',
    '..KDPOLLLLLLPLLLLLLPLLLLLPOK....',
    '..KDOOLLLLLLOLLLLLLOLLLLLOOKK...',
    '..KDOPLLLLLPOLLLLLPOLLLLPOKEK...',
    '..KDOOLLLLLOOLLLLLOOLLLLOODEW...',
    '..KKDOPLLLPOOLLLPOOLLLLPOKDOO...',
    '...KDOOLLLOOOLLLOOOLLLOOKDOO....',
    '...KKDOOOOOOOOOOOOOOOOOKKDO.....',
    '....KDOOOOOOOOOOOOOOOODK.K......',
    '....KKDDOOOOOOOOOOOODDK.........',
    '.....KKDDDDDDDDDDDDDKK..........',
    '......KDOOODKKDOOODK............',
    '......KDOOODKKDOOODK............',
    '......KDOOLDKKDOOLDK............',
    '......KDOOLDK.KDOLDK............',
    '.....KDOOOLODKDOOLODK...........',
    '.....KK.DDD.KKDDD.KK............',
    '....KK...K...K....KK............',
    '...KK....K....K..K..............',
    '...K.....K....mK................',
    '..KK.....K....KK................',
    '..K......K.....K................',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Tortoise damaged _HEAVY (<33% hp): shell shattered, two legs gone -------
// Most-broken static pose. Several K fractures split the dome down to the skirt,
// the head retracts to a stub, and two legs are torn off. Same TORTOISE.palette.
const TORTOISE_HEAVY: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x243318, // matches TORTOISE (darkest shell tone K)
  rimLight: 0xe2f2c8, // matches TORTOISE (top-left key light)
  palette: TORTOISE.palette,
  rows: [
    '................................',
    '......KKKKKK...KKKKKKKK.........',
    '.....KDPDDKK...KKDDPDKKDDDDK....',
    '....KDOOOKDPD.KODOOPDOOOOPDK....',
    '...KDOOLLKOPLLLKLOPLLLOOPDK.....',
    '...KDOLLBKLOLLBBLKLLBBLOOK......',
    '..KDOPLLLKLPLLLLLLPKLLLPOK......',
    '..KDOOLLLLKLLLLLLLLLKLLLOK......',
    '..KDPOLLLLLKLLLLLLPLKLLPOK......',
    '..KDOOLLLLLKLLLLLLOLLKLOOKK.....',
    '..KDOPLLLLLPKLLLLPOLLKPOKEK.....',
    '..KDOOLLLLLOOKLLLOOLLLKDEW......',
    '..KKDOPLLLPOOLKLPOOLLLKDOO......',
    '...KDOOLLLOOOLLKOOOLLOKDOO......',
    '...KKDOOOOOOOOOOKOOOOKKDO.......',
    '....KDOOOOOOOOOOOKOOODK.K.......',
    '....KKDDOOOOOOOOODDK.DDK........',
    '.....KKDDDDDDDDDDDKK............',
    '......KDOOODKKDOOODK............',
    '......KDOOODK.KDOODK............',
    '......KDOOLDK..KOOLDK...........',
    '......KKDOLDK...KDOLK...........',
    '.......KDDDKK....DDDK...........',
    '.......KK.KK.....K.KK...........',
    '........K.........K.............',
    '........K.........K.............',
    '.......KK........mKK............',
    '.......K..........K.............',
    '................................',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Diver (32×32, sleek aquatic raider; mask, fins, harpoon arm) -----------
// A fast aquatic enemy (EnemyDef.aquatic: only moves on flooded cells). Authored
// like CRAB via m() (left 16 cols), same 3-frame convention: rows 0-21 (a sleek
// finned diver with a goggled head facing seaward and a slim body) are identical
// across DIVER / _B / _C; only the lower fin/leg rows (22-28) sweep. Palette keys
// off ENEMY_COLORS.diver (0x2f8fce) — ocean-blue O with pale-cyan highlights.
const DIVER: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0d2c46, // darkest wetsuit tone (K)
  rimLight: 0xdff2fb, // top-left key light, one step over the brightest body tone (B)
  palette: {
    K: 0x0d2c46, D: 0x1c5a86, O: 0x2f8fce, L: 0x6fc0e8, B: 0xbfe6f6, E: 0x0a1018, W: 0xf2f8fe, m: 0x14405f, S: 0xd4dae4,
  },
  rows: [
    '................',
    '.......KKKK.....',
    '......KDOOODK...',
    '.....KDOLLLODK..',
    '.....KDLBBWLODK.', // goggle band (W lens glint)
    '.....KDOLLLLODKK',
    '.....KKDOOOLODEK',
    '......KDOOOOODEW',
    '......KDOOOOODOO',
    '.....KDOOLLLOOOO',
    '....KDOOLBBLOOOL',
    '...KDOOLLLLLLOOL',
    '..KDOOOLLLLLLOOL',
    '..KDOOOLLLLLOOOO',
    '..KDOOOOLLLOOOOO',
    '..KDOOOOOOOOOOOO',
    '..KKDOOOOOOOOOOO',
    '...KDOOOOOOOOOOO',
    '...KDOOOOOOOOmOO',
    '...KKDOOOOOOOOOO',
    '....KDOOOOOOOOOK',
    '....KDOOOOOOOOK.',
    '....KKDOOOOOKK..',
    '.....KKDOOODK...',
    '......KDOOLDKK..',
    '.....KDOOLLODKK.',
    '....KDOOLLLLOODK',
    '...KDOLLLLBBLLOO',
    '..KKDLLLBBBBBLLD',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Diver walk frame B: WIDE fin kick (head + body identical) --------------
// Rows 0-21 byte-identical to DIVER; only the fin rows (22-28) redraw so the
// fins kick wider/back, the body taper (D/O/m) preserved — like CRAB_B's swing.
const DIVER_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0d2c46, // matches DIVER (darkest wetsuit tone K)
  rimLight: 0xdff2fb, // matches DIVER (top-left key light)
  palette: DIVER.palette,
  rows: [
    '................',
    '.......KKKK.....',
    '......KDOOODK...',
    '.....KDOLLLODK..',
    '.....KDLBBWLODK.',
    '.....KDOLLLLODKK',
    '.....KKDOOOLODEK',
    '......KDOOOOODEW',
    '......KDOOOOODOO',
    '.....KDOOLLLOOOO',
    '....KDOOLBBLOOOL',
    '...KDOOLLLLLLOOL',
    '..KDOOOLLLLLLOOL',
    '..KDOOOLLLLLOOOO',
    '..KDOOOOLLLOOOOO',
    '..KDOOOOOOOOOOOO',
    '..KKDOOOOOOOOOOO',
    '...KDOOOOOOOOOOO',
    '...KDOOOOOOOOmOO',
    '...KKDOOOOOOOOOO',
    '....KDOOOOOOOOOK',
    '....KDOOOOOOOOK.',
    '...KKDOOOOOOKK..',
    '..KKDOOOOODK....',
    '.KKDOOOLLODK....',
    'KKDOOLLLLODKK...',
    'KDOOLLLLLLOODK..',
    '.KDLLLBBLLLLLOO.',
    '..KDLLLBBBBBLLD.',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Diver walk frame C: NEUTRAL fins (streamlined glide) -------------------
// Mid-step pose between DIVER and DIVER_B: rows 0-21 byte-identical, fins pulled
// straight/inward for a streamlined narrow footprint, mirroring CRAB_C's role.
const DIVER_C: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0d2c46, // matches DIVER (darkest wetsuit tone K)
  rimLight: 0xdff2fb, // matches DIVER (top-left key light)
  palette: DIVER.palette,
  rows: [
    '................',
    '.......KKKK.....',
    '......KDOOODK...',
    '.....KDOLLLODK..',
    '.....KDLBBWLODK.',
    '.....KDOLLLLODKK',
    '.....KKDOOOLODEK',
    '......KDOOOOODEW',
    '......KDOOOOODOO',
    '.....KDOOLLLOOOO',
    '....KDOOLBBLOOOL',
    '...KDOOLLLLLLOOL',
    '..KDOOOLLLLLLOOL',
    '..KDOOOLLLLLOOOO',
    '..KDOOOOLLLOOOOO',
    '..KDOOOOOOOOOOOO',
    '..KKDOOOOOOOOOOO',
    '...KDOOOOOOOOOOO',
    '...KDOOOOOOOOmOO',
    '...KKDOOOOOOOOOO',
    '....KDOOOOOOOOOK',
    '....KDOOOOOOOOK.',
    '....KKDOOOOOKK..',
    '.....KKDOOODKK..',
    '.....KDOOOLLODK.',
    '....KDOOLLLLODK.',
    '....KDOLLLBBLOOK',
    '...KDOLLLBBBLLOO',
    '...KKDLLLLLLLLLD',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Diver damaged _MID (~33-66% hp): mask cracked, one fin shredded ---------
// Static damage pose (walk frozen below 66% hp). Reuses DIVER.palette. The goggle
// lens is cracked (K through the W) and the rear-left fin is torn. Authored as
// full 32-char rows (NOT m()) because the cracked lens + lost fin are asymmetric.
const DIVER_MID: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0d2c46, // matches DIVER (darkest wetsuit tone K)
  rimLight: 0xdff2fb, // matches DIVER (top-left key light)
  palette: DIVER.palette,
  rows: [
    '................................',
    '.......KKKK........KKKK.........',
    '......KDOOODK....KDOOODK........',
    '.....KDOLLLODK..KDOLLLODK.......',
    '.....KDLBKWLODKKDOLWBBLODK......',
    '.....KDOLLLLODOOLLLLLLLODKK.....',
    '.....KKDOOOLOOLLOOOOOOOLODEK....',
    '......KDOOOOOOOLLOOOOOOOODEW....',
    '......KDOOOOOOLLLLOOOOOOODOO....',
    '.....KDOOLLLOOLLLLOOOLLLOOOO....',
    '....KDOOLBBLOOOOOOOOOOLBBLOOL...',
    '...KDOOLLLLLLOOOOOOLLLLLLLOOL...',
    '..KDOOOLLLLLLLOOOOLLLLLLLLOOL...',
    '..KDOOOLLLLLOOOOOOOOLLLLLOOOO...',
    '..KDOOOOLLLOOOOOOOOOOLLLOOOOO...',
    '..KDOOOOOOOOOOOOOOOOOOOOOOOOO...',
    '..KKDOOOOOOOOOOOOOOOOOOOOOOOO...',
    '...KDOOOOOOOOOOOOOOOOOOOOOOOO...',
    '...KDOOOOOOOOmOOOOOOmOOOOOOOO...',
    '...KKDOOOOOOOOOOOOOOOOOOOOOOO...',
    '....KDOOOOOOOOOOOOOOOOOOOOOOK...',
    '....KDOOOOOOOOOOOOOOOOOOOOOK....',
    '...KKDOOOOOKK....KKDOOOOOKK.....',
    '..KKDOOOODK........KKDOOODK.....',
    '.KKDOOOLODK.........KDOOLDKK....',
    'KKDOOLLODKK........KDOOLLODKK...',
    'KDOOLLLOODK.......KDOOLLLLOODK..',
    '.KDLLLBLLOO......KDOLLLLBBLLOO..',
    '..KDLLBBBLLD....KKDLLLBBBBBLLD..',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Diver damaged _HEAVY (<33% hp): mask shattered, both fins gone ----------
// Most-broken static pose. The goggle band is smashed (K cracks across the lens),
// the body is gashed, and BOTH fins are torn off. Same DIVER.palette.
const DIVER_HEAVY: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0d2c46, // matches DIVER (darkest wetsuit tone K)
  rimLight: 0xdff2fb, // matches DIVER (top-left key light)
  palette: DIVER.palette,
  rows: [
    '................................',
    '.......KKKK........KKKK.........',
    '......KDOOODK....KDOOODK........',
    '.....KDOLKLODK..KDOLKLODK.......',
    '.....KDLKKKLODKKDOLKKBLODK......',
    '.....KDOLKLLODOOLLLKLLLODKK.....',
    '.....KKDOOOLOOLLOOOOOOOLODEK....',
    '......KDOOOOOOOLLOOOOOOOODEW....',
    '......KDOOOKOOLLLLOOOKOOODOO....',
    '.....KDOOLLLOOLLLLOOOLLLOOOO....',
    '....KDOOLBKLOOOOOOOOOOKBBLOOL...',
    '...KDOOLLLLLLOOOOOOLLLKLLLOOL...',
    '..KDOOOLLKLLLOOOOOLLLLLLLLOOL...',
    '..KDOOOLLLLLOOKOOOOOLLLLLOOOO...',
    '..KDOOOOLLLOOOOOOKOOOLLLOOOOO...',
    '..KDOOOOOOOOOOOOOOOOOOKOOOOOO...',
    '..KKDOOOKOOOOOOOOOOOOOOOOOOOO...',
    '...KDOOOOOOOOOOOOOOKOOOOOOOOO...',
    '...KDOOOOOOOOmOOOOOOmOOOOOOOO...',
    '...KKDOOOKOOOOOOOOOOOOOOOOOOO...',
    '....KDOOOOOOOOOOOKOOOOOOOOOOK...',
    '....KKDOOOOOOOOOOOOOOOOOOOKK....',
    '.....KKDDOOOOOOOOOOOOOODDKK.....',
    '.......KKDDDOOOOOODDDKKK........',
    '.........KKKDDDDDDKKK...........',
    '............KKKKKK..............',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Boss / Giant Crab (32×32, hulking armoured crab; rendered 1.5x in view) -
// The capstone wall-breaker (high hp/dmg). Drawn at the same native 32×32 as the
// other enemies; EntityRenderer scales it 1.5x via ENEMY_DISPLAY_SCALE (a pure
// view concern). Authored like CRAB via m() (left 16 cols): a massive spiked
// carapace 'S' ridge, big eyes, huge claws, broad legs — identical body across
// BOSS / _B / _C, only the leg rows (22-28) sweeping. Palette keys off
// ENEMY_COLORS.boss (0x9c3320) — deep blood-orange O with hot highlights.
const BOSS: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x3a0f08, // darkest carapace tone (K)
  rimLight: 0xffe6c2, // top-left key light, one step over the brightest body tone (W/B)
  palette: {
    K: 0x3a0f08, D: 0x6e1d10, O: 0x9c3320, L: 0xce5a30, B: 0xf2935a, E: 0x140606, W: 0xffe6c2, m: 0x4f150b, S: 0xffd0a0,
  },
  rows: [
    '....S.SS.SS.S...',
    '...KSDSDSDSDSK..',
    '..KDDDDDDDDDDOK.',
    '..KDDOOOOOOLDOK.',
    '.KDDOOLLLLLLLOK.',
    '.KDOOLLLBBLLLLK.',
    '.KDOLLLLLLLLLLK.',
    'KDOOLLLLLLLLLOOK',
    'KDOOOLLLLLLLOOOK',
    'KKDOOOOOOOOOOOKK',
    'EKKDOOOOOOOOKKKE', // big dark eyes E flanking the dome
    'WEKDOOOOOOOOKKEW',
    'OODKKDOOOOKKDOOO',
    'OOODOOOKKOOODOOO',
    'OOOOOOOOOOOOOOOO',
    'LOOOOOmOOOOmOOOL',
    'LLOOOOOOOOOOOOLL',
    'BLLOOOOOOOOOOLLB',
    'OOOLLLOOOOLLLOOO',
    'OOOOOOmOOOOmOOOO',
    'OOOOOOOOOOOOOOOO',
    'KDOOOOOOOOOOOODK',
    'KKDDDOOOOOOODDKK',
    '.KKDDDDOOODDDDKK',
    'KK.KKDDDDDDDKK.K',
    '.KK...KKDDDKK..K',
    'KK.KK...KKK..KK.',
    '.KK.KK.....KK..K',
    'KK..KK.....KK.KK',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Boss walk frame B: WIDE leg stomp (carapace + ridge identical) ---------
// Rows 0-21 byte-identical to BOSS; only leg rows (22-28) redraw so the massive
// legs stomp wider/forward, carapace skirt (D/O/m) preserved — like BRUTE_B.
const BOSS_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x3a0f08, // matches BOSS (darkest carapace tone K)
  rimLight: 0xffe6c2, // matches BOSS (top-left key light)
  palette: BOSS.palette,
  rows: [
    '....S.SS.SS.S...',
    '...KSDSDSDSDSK..',
    '..KDDDDDDDDDDOK.',
    '..KDDOOOOOOLDOK.',
    '.KDDOOLLLLLLLOK.',
    '.KDOOLLLBBLLLLK.',
    '.KDOLLLLLLLLLLK.',
    'KDOOLLLLLLLLLOOK',
    'KDOOOLLLLLLLOOOK',
    'KKDOOOOOOOOOOOKK',
    'EKKDOOOOOOOOKKKE',
    'WEKDOOOOOOOOKKEW',
    'OODKKDOOOOKKDOOO',
    'OOODOOOKKOOODOOO',
    'OOOOOOOOOOOOOOOO',
    'LOOOOOmOOOOmOOOL',
    'LLOOOOOOOOOOOOLL',
    'BLLOOOOOOOOOOLLB',
    'OOOLLLOOOOLLLOOO',
    'OOOOOOmOOOOmOOOO',
    'OOOOOOOOOOOOOOOO',
    'KDOOOOOOOOOOOODK',
    'KKDDDOOOOOOODDKK',
    'KKDDDDOOODDDDKK.',
    '.KK.KKDDDDDKK..K',
    'KK.KK..KKDKK..KK',
    '.KK.KK...KK..KK.',
    'KK..KK.....KK.KK',
    '.KK.KK.....KK..K',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Boss walk frame C: NEUTRAL planted legs (narrow footprint) -------------
// Mid-step pose between BOSS and BOSS_B: rows 0-21 byte-identical, legs pulled
// straight/inward for a narrow planted footprint, mirroring BRUTE_C's role.
const BOSS_C: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x3a0f08, // matches BOSS (darkest carapace tone K)
  rimLight: 0xffe6c2, // matches BOSS (top-left key light)
  palette: BOSS.palette,
  rows: [
    '....S.SS.SS.S...',
    '...KSDSDSDSDSK..',
    '..KDDDDDDDDDDOK.',
    '..KDDOOOOOOLDOK.',
    '.KDDOOLLLLLLLOK.',
    '.KDOOLLLBBLLLLK.',
    '.KDOLLLLLLLLLLK.',
    'KDOOLLLLLLLLLOOK',
    'KDOOOLLLLLLLOOOK',
    'KKDOOOOOOOOOOOKK',
    'EKKDOOOOOOOOKKKE',
    'WEKDOOOOOOOOKKEW',
    'OODKKDOOOOKKDOOO',
    'OOODOOOKKOOODOOO',
    'OOOOOOOOOOOOOOOO',
    'LOOOOOmOOOOmOOOL',
    'LLOOOOOOOOOOOOLL',
    'BLLOOOOOOOOOOLLB',
    'OOOLLLOOOOLLLOOO',
    'OOOOOOmOOOOmOOOO',
    'OOOOOOOOOOOOOOOO',
    'KDOOOOOOOOOOOODK',
    'KKDDDOOOOOOODDKK',
    'K.KKDDDOOODDDKK.',
    '.KK.KKDDDDDKK..K',
    '.KK..KKDDDKK...K',
    '..KK.KKDKK..KK..',
    '..KK.KK.KK..KK..',
    '..KK.KK.KK..KK..',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Boss damaged _MID (~33-66% hp): one huge claw torn, carapace cracked ----
// Static damage pose (walk frozen below 66% hp). Reuses BOSS.palette. The LEFT
// great claw / eye is ripped away while the spiked ridge stands, and K fractures
// split the dome. Full 32-char asymmetric rows (one claw lost, other intact).
const BOSS_MID: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x3a0f08, // matches BOSS (darkest carapace tone K)
  rimLight: 0xffe6c2, // matches BOSS (top-left key light)
  palette: BOSS.palette,
  rows: [
    '....S.SS.SS.S...................',
    '...KSDSDSDSDSK..................',
    '..KDDDDDDDDDDOK.................',
    '..KDDOOOOOOLDOK.................',
    '.KDDOOLLLLLLLOK.................',
    '.KDOOLLLBBLLLLK.................',
    '.KDOLLLLLKLLLLK.................',
    'KDOOLLLLLLLLLOOK................',
    'KDOOOLLLLKLLLOOOK...............',
    'KKDOOOOOOOOOOOOKK...............',
    'EKKDOOOOOOOOOOOOKKK.............',
    'WEKDOOOOOOOOOOOOKKEW............',
    'OODKKDOOOOOOOKKDOOO.............',
    'OOODOOOKKOOOOOODOOO.............',
    'OOOOOOOOOOOOOOOOOOO.............',
    'LOOOOOmOOOOmOOOOOOL.............',
    'LLOOOOOOOKOOOOOOOLL.............',
    'BLLOOOOOOOOOOOOOLLB.............',
    'OOOLLLOOOOLLLOOOOOO.............',
    'OOOOOOmOOOOmOOOOOOO.............',
    'OOOOOOOOOOOOOOOOOOO.............',
    'KDOOOOOOOOOOOOOOODK.............',
    'KKDDDOOOOOOOOOODDKK.............',
    '.KKDDDDOOOOOODDDDKK.............',
    'KK.KKDDDDDDDDDDKK.K.............',
    '.KK...KKDDDDDDKK..K.............',
    'KK.KK...KKKDDKK..KK.............',
    '.KK.KK....KKKK..KK..............',
    'KK..KK........KKKK..............',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Boss damaged _HEAVY (<33% hp): both claws gone, ridge + dome shattered ---
// Most-broken static pose. BOTH great claws/eyes torn off, the spiked ridge
// snapped to stubs, the carapace fractured by K cracks. Same BOSS.palette.
const BOSS_HEAVY: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x3a0f08, // matches BOSS (darkest carapace tone K)
  rimLight: 0xffe6c2, // matches BOSS (top-left key light)
  palette: BOSS.palette,
  rows: [
    '......S....SS....S..............',
    '...KSDSDK......KDSDSK...........',
    '..KDDDDDDDDDDDDDDDDDDOK.........',
    '..KDDOOOOOOOLLOOOOOODOK.........',
    '.KDDOOLLLLKLLLLLLLLLLOK.........',
    '.KDOOLLLBBLLLLBKLLLLLLK.........',
    '.KDOLLLLLLLKLLLLLLLLLLK.........',
    'KDOOLLLLLLLLLLLLLKLLLOOK........',
    'KDOOOLLLKLLLLLLLLLLLOOOK........',
    'KKDOOOOOOOOOOOOKOOOOOOKK........',
    'EKKDOOOOOOOOOOOOOOOOKKKE........',
    'WEKDOOOOOKOOOOOOOOOOKKEW........',
    'OODKKDOOOOOOKKOOOOKKDOOO........',
    'OOODOOOOOKKOOOOKKOOODOOO........',
    'OOOOOOOOOOOOOOOOOOOOOOOO........',
    'LOOOOOmOOOOOOOOmOOOOmOOL........',
    'LLOOOOOOOOOKOOOOOOOOOOLL........',
    'BLLOOOOOOOOOOOOOOOOOOLLB........',
    'OOOLLLOOOOOOOOOOOOLLLOOO........',
    'OOOOOOmOOOOKOOOOmOOOmOOO........',
    'OOOOOOOOOOOOOOOOOOOOOOOO........',
    'KDOOOOOOOOOOOOOOOOOOOODK........',
    'KKDDDOOOOOOOOOOOOOOODDKK........',
    '.KKDDDDOOOOOOOOOODDDDKK.........',
    'KK.KKDDDDDDDDDDDDDDKK.K.........',
    '.KK...KKDDDDDDDDDKK..K..........',
    'KK.KK...KKKDDDKKK..KK...........',
    '.KK.KK....KKKKK...KK............',
    'KK..KK.........KKKK.............',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Gull (32×32, white seabird; sky-drop flier; base + wing flap only) -----
// A fragile sky-dropping flier (no damage frames — renders base at all hp). The
// sky-drop fall-in is per-spawn in EntityRenderer; here we author the flight
// flap as base/B/C wing poses. Authored via m() (left 16 cols) so the bird is
// symmetric. Palette keys off ENEMY_COLORS.gull (0xe8edf2) — clean white plumage
// with grey wingtips and an orange beak.
const GULL: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5b6b7a, // darkest wing/grey tone (K)
  rimLight: 0xffffff, // top-left key light, the brightest plumage tone (L white)
  palette: {
    K: 0x5b6b7a, D: 0x9aa7b4, O: 0xe8edf2, L: 0xffffff, E: 0x14181d, B: 0xf0a93c, b: 0xc97d22, s: 0xb9c4cf,
  },
  // wings level (mid-flap): a streamlined body with both wings held out flat.
  rows: [
    '................',
    '................',
    '................',
    '................',
    '...KK...........',
    '..KDDK..........', // wingtip (left)
    '.KDDDDK.........',
    'KDDOOODK........',
    'KDOOLLODKK......',
    '.KOOLLLOODKK....',
    '..KOLLLLLOODKK..',
    '...KOLLLLLLOODKK',
    '....KOLLLLLLLLOO', // body core (L) reaching toward the head
    '....KOOLLLLLLOOO',
    '.....KOOLLLLOEEB', // eye E + beak B at the seaward (right) head
    '.....KOOLLLLOEbB',
    '......KOOLLLOOOB',
    '......KOOLLLLOO.',
    '.......KOLLLOOK.',
    '.......KOOLLOK..',
    '........KOOLOK..',
    '........KOOOK...',
    '.........KOK....',
    '.........KK.....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Gull wing frame B: wings UP (upstroke) ---------------------------------
// Body identical to GULL; the wings sweep UP above the body (the upstroke of the
// flap). Authored via m() so both wings rise symmetrically.
const GULL_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5b6b7a, // matches GULL (darkest wing/grey tone K)
  rimLight: 0xffffff, // matches GULL (top-left key light)
  palette: GULL.palette,
  rows: [
    '...KK...........',
    '..KDDK..........',
    '..KDDDK.........',
    '...KDDDK........',
    '....KDDDK.......',
    '.....KDDDK......',
    '......KDDOK.....',
    '......KDOODK....',
    '......KDOOODKK..',
    '......KOOLLOODKK',
    '......KOLLLLLOOK',
    '......KOLLLLLLOO',
    '......KOLLLLLLLO',
    '.....KOOLLLLLOEE', // eye E + beak at the seaward head
    '.....KOOLLLLOEbB',
    '......KOOLLLOOOB',
    '......KOOLLLLOO.',
    '.......KOLLLOOK.',
    '.......KOOLLOK..',
    '........KOOLOK..',
    '........KOOOK...',
    '.........KOK....',
    '.........KK.....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Gull wing frame C: wings DOWN (downstroke) -----------------------------
// Body identical to GULL; the wings sweep DOWN below the body (the downstroke).
// Sequencing base(level) -> B(up) -> base(level) gives a smooth 3-pose flap, and
// EntityRenderer's gull-fly anim cycles [base, B, base]. Authored via m().
const GULL_C: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5b6b7a, // matches GULL (darkest wing/grey tone K)
  rimLight: 0xffffff, // matches GULL (top-left key light)
  palette: GULL.palette,
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '......KDOODKK...',
    '......KOOLLOODK.',
    '......KOLLLLLOOD',
    '.....KOOLLLLLLOO',
    '.....KOOLLLLLOEE', // eye + beak at the head
    '.....KOOLLLLOEbB',
    '......KOOLLLOOOB',
    '......KOLLLLLOO.',
    '......KOLLLLLOK.',
    '......KDOLLLOOK.',
    '......KDOOLOOK..',
    '.......KDOOOK...',
    '.......KDDDK....',
    '......KDDDK.....',
    '.....KDDDK......',
    '....KDDDK.......',
    '...KDDDK........',
    '..KDDDK.........',
    '..KDDK..........',
    '...KK...........',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Swarm (32×32, tiny darting larva/shrimp; base + flick only) ------------
// The smallest/fastest/frailest rusher (spawned in packs; no damage frames —
// renders base at all hp). A small curled crustacean with antennae and tiny legs,
// occupying the centre of the canvas so a pack reads as little darting motes.
// Authored via m() so the body is symmetric. Palette keys off ENEMY_COLORS.swarm
// (0xf25a3a) — a hot red-orange, deliberately distinct from the scuttler's sand.
const SWARM: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a160c, // darkest shell tone (K)
  rimLight: 0xffd8bc, // top-left key light, one step over the brightest body tone (B)
  palette: {
    K: 0x5a160c, D: 0x9c2a16, O: 0xf25a3a, L: 0xff8a64, B: 0xffc4a4, E: 0x140606, m: 0x6e1c0e,
  },
  rows: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..........K.....', // antenna
    '.........K......',
    '........K..KK...',
    '.......K..KDDK..',
    '.........KDOOLK.',
    '........KDOLLLDK', // head (eye E at the seaward tip)
    '.......KDOOLLLDE',
    '......KDOOLLLLOE',
    '......KDOOLLLLOO',
    '.....KDOOLLLLLOO',
    '.....KDOmOOOLLOO',
    '.....KDOOLLLLLOK',
    '.....KKDOOLLLOK.',
    '......KDOOLLOK..',
    '.......KDOOLK...',
    '...K....KDOOK...',
    '....K....KKDK...',
    '.....KK...KK....',
    '......KK........', // tiny trailing legs
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Swarm flick frame B: body curls / legs flick (2-frame skitter) ---------
// A second pose where the tail curls tighter and the legs/antennae flick to the
// other side — sequencing base <-> B at a fast frameRate reads as a frantic
// skitter. Authored via m() so the body stays symmetric.
const SWARM_B: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a160c, // matches SWARM (darkest shell tone K)
  rimLight: 0xffd8bc, // matches SWARM (top-left key light)
  palette: SWARM.palette,
  rows: [
    '................',
    '................',
    '................',
    '................',
    '........K.......', // antenna flicked the other way
    '.........K......',
    '..........K.KK..',
    '.........K.KDDK.',
    '..........KDOOLK',
    '........KKDOLLLD',
    '.......KDOOLLLDE', // head + eye E
    '......KDOOLLLLDE',
    '......KDOOLLLLOE',
    '.....KDOOLLLLLOO',
    '.....KDOmOOLLLOO',
    '.....KDOOLLLLLOO',
    '.....KKDOOLLLLOK',
    '......KDOOLLLOK.',
    '......KKDOOLOK..',
    '....K..KDOOLK...',
    '.....K..KDOOK...',
    '......KK.KKDK...',
    '.......KK.KK....',
    '........KK......', // legs flicked
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Oyster (32×32, OPEN parted shell cradling a glowing pearl) -------------
// Authored via the mirror helper m(): each literal is the left 16 cols; col 15
// is the top-centre seam. The shell is parted at the seam (a faint 'g' glow rim)
// and the pearl carries a 2×2 brightest-H crown with a 'g' halo above it.
const OYSTER: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2c2348, // darkest shell tone (K)
  rimLight: 0xeafcff, // top-left key light, reusing the pearl-glow hue (g)
  palette: {
    K: 0x2c2348, D: 0x4a3e74, P: 0x7a6cae, L: 0xa99ed6, c: 0xd9e4f5, W: 0xffffff, H: 0xffffff, S: 0xc0d0ea,
    g: 0xeafcff,
  },
  rows: [
    '................',
    '................',
    '..........KKK..g', // top-centre seam parted (g glow at the open lip)
    '........KKDPPDKg',
    '.......KDPLPLPcg', // c highlight along the freshly-parted open rim
    '......KDPLPLPLcc',
    '.....KDPLPLPLccg', // g halo floating just above the pearl crown
    '....KDPLPLPLcgHH', // 2×2 brightest-H crown (rows 7-8), glow to its left
    '...KDPLPLPLccgHH',
    '..KDPLPLPLPLcccW',
    '..KDPLPLPLPLcccW',
    '.KDPLPLPLP.cWWWW',
    '.KDPLPLP..cWWWWW',
    'KDPLPLP..cWWWHHW',
    'KDPLPL..cWWWHHWW',
    'KDPLP..cWWWWWWWW',
    'KDPL..cWWWWWWWWW',
    'KDP..cWWWWWWWWWW',
    'KDP.cWWWWWWWWWSS',
    'KDPL.cWWWWWWSSSS',
    'KDPLP.cWWWSSSSSS',
    '.KDPLP.ccSSSSSSS',
    '.KDPLPL..cccSSSS',
    '..KDPLPLP...cccc',
    '..KDPLPLPLP.....',
    '...KDPLPLPLPL...',
    '....KDPLPLPLPLPL',
    '.....KDPLPLPLPLP',
    '......KDPLPLPLDP',
    '.......KKDDPDDK.',
    '.........KKKKK..',
    '................',
  ].map(m),
};

// ---- Netter (32×32, hand-tied knotted mesh, frayed lower edge) --------------
// Most rows use the mirror helper m() for a symmetric weave, but the knot colour
// 'k' is scattered so no two knot rows are identical, and the alternating mesh
// rows are offset by one char so the lattice interlocks like a real net rather
// than graph-paper. The BOTTOM 3 mesh rows are authored as full 32-char literals
// (no m()) so they fray: '.' gaps tear holes and the rows end unevenly.
const NETTER: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x123f36, // darkest weave tone (D, dark teal)
  rimLight: 0xeef4fb, // top-left key light (neutral steel)
  palette: {
    D: 0x123f36, T: 0x2f9e86, t: 0x6fd0b6, N: 0xeefbf5, F: 0xd8c08a, K: 0x7a5a2a, k: 0x1f6b5a,
  },
  rows: [
    m('................'),
    m('.....KF.........'),
    m('....FDDDDDDDDDDD'),
    m('....DTtTtktTtTtk'), // knot row (k scattered among T knots)
    m('....DNtNtNtNtNtN'), // float row, offset by one char
    m('....DkTtTtTtkTtT'), // knot row (different k placement)
    m('....DtNtNtNtNtNt'),
    m('....DTtktTtTtTtk'), // knot row
    m('....DNtNtNtNtNtN'), // offset float row
    m('....DkTtTtTtkTtT'),
    m('....DtNtNtNtNtNt'),
    m('....DTtTtktTtTtk'),
    m('....DNtNtNtNtNtN'),
    m('....DkTtTtTtkTtT'),
    m('....DtNtNtNtNtNt'),
    // --- bottom three mesh rows: hand-frayed, asymmetric (no mirror) ---
    '....DTtkt.tTtk.tTt.TtktTtTt.k...',
    '....DtN.NtNt.NtN..tNtNt.NtN.t...',
    '....DkTt..tk.t.Tt...tk..tT.t....',
    m('....FDDDDDDDDDDD'),
    m('.....KF.........'),
    m('................'),
    m('................'),
    m('................'),
    m('................'),
    m('................'),
    m('................'),
    m('................'),
    m('................'),
    m('................'),
    m('................'),
  ],
};

// ---- Harpooner (32×32, wooden ballista launching a barbed steel harpoon) ----
const HARPOONER: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2a1a0f, // darkest wood tone (K)
  rimLight: 0xe8dcc0, // top-left key light (warm wood)
  palette: { K: 0x2a1a0f, W: 0x6b3f1d, w: 0xc06a2a, S: 0xd4dae4, s: 0x8a93a3, o: 0x4a4a56 },
  rows: [
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '..........KKKK..................',
    '.........KwwwwK.................',
    '.........KwWWwK.........sS......',
    '.........KwWWwK........sSSs.....',
    '......KKKKwWWwKKsSSSSSSSSSSs....',
    '...KKwwwwwwWWwwwsSSSSSSSSSSSSSSS',
    '...KwwwwwwwwwwwwsSSSSSSSSSSSSSSS',
    '...KKwwwwwwWWwwwsSSSSSSSSSSSSSSS',
    '......KKKKwWWwKKsSSSSSSSSSSs....',
    '.........KwWWwK........sSSs.....',
    '.........KwWWwK.........sS......',
    '.........KwwwwK.................',
    '.........KwwwwK.................',
    '........KKwwwwKK................',
    '.......KwwwwwwwwK...............',
    '.......KwwwwwwwwK...............',
    '......KKwwwwwwwwKK..............',
    '......KwwooowwooowK.............',
    '.....KKwwwwwwwwwwKK.............',
    '.....KKKKKKKKKKKKKK.............',
    '................................',
    '................................',
  ],
};

// ---- Spear Guard (32×32, steel harpoon lashed to a teal reed; flooded-cell) -
// A flooded-cell shooter: a teal/steel "harpoon-on-a-reed" so it reads aquatic.
// The body is a teal reed stalk (B/G/g) rising from a dark base (K); a barbed
// steel head + shaft (reusing the HARPOONER S/s steel palette) is lashed across
// it pointing seaward (+x, right), echoing the Harpooner's bolt but underwater.
const SPEARGUARD: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0d2f33, // darkest reed-base tone (K)
  rimLight: 0xeef4fb, // top-left key light (neutral steel)
  palette: {
    K: 0x0d2f33, B: 0x176f7a, G: 0x2fa3c4, g: 0x76d2e6, S: 0xd4dae4, s: 0x8a93a3, l: 0x123f36,
  },
  rows: [
    '................................',
    '................................',
    '..........KK....................',
    '.........KGgK...................',
    '.........KGGK..........sS.......',
    '.........KGGK.........sSSs......',
    '.........KGGK........sSSSSs.....',
    '.........KBGK.......sSSSSSSs....',
    '......KKKBGGBKKsSSSSSSSSSSSSSSS.',
    '....KKGGGGGGGGGGsSSSSSSSSSSSSSSS',
    '...KGgGGGGGGGGGGsSSSSSSSSSSSSSSS',
    '...KGGGGGGGGGGGGsSSSSSSSSSSSSSSS',
    '....KKGGGGGGGGGGsSSSSSSSSSSSSSSS',
    '......KKKBGGBKKsSSSSSSSSSSSSSSS.',
    '.........KBGK.......sSSSSSSs....',
    '.........KGGK........sSSSSs.....',
    '.........KGGK.........sSSs......',
    '.........KGGK..........sS.......',
    '.........KGGK...................',
    '.........KGgK...................',
    '.........KBGK...................',
    '........KKBGBKK.................',
    '.......KGGGGGGGK................',
    '.......KGGGGGGGK................',
    '......KKGGGGGGGKK...............',
    '......KGgGGGGgGGgK..............',
    '.....KKGGGGGGGGGGKK.............',
    '.....KlllllllllllllK...........',
    '....KllllllllllllllllK.........',
    '.....KKllllllllllllKK..........',
    '................................',
    '................................',
  ],
};

// ---- Anemone (32×32, soft tentacled producer; coral/lavender, pearl-glow) ---
// A flood-proof economy piece (active dry OR flooded). A radial crown of soft
// coral/lavender tentacles (P/L/C) splays from a stout column; at its heart sits
// a glowing pearl — reusing the OYSTER glow approach (a 'g' halo around a 2×2
// brightest-H/W core) so it reads as the thing that produces pearls. Authored
// via the mirror helper m() so the tentacle crown is symmetric.
const ANEMONE: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x5a2740, // darkest column-base tone (K)
  rimLight: 0xfff2fb, // top-left key light, reusing the pearl-glow hue (g)
  palette: {
    K: 0x5a2740, D: 0x8a3f63, P: 0xb86388, C: 0xd98fb0, L: 0xeec0d6, c: 0xf7e0ec, H: 0xffffff, W: 0xffffff, g: 0xfff2fb,
  },
  rows: [
    '................',
    '.....C....L....C', // tentacle tips
    '....CL...CLC...L',
    '....CP..CPLPC..P',
    '...CPL.CPLLLPC.L',
    '...CPL.PLLcLLP.P', // glow begins to read through the crown
    '...CPLPLLcgcLLPC',
    '..CPLPLLcgHHgcLL', // 2×2 brightest-H pearl core (rows 7-8), g halo around it
    '..CPLPLLcgHHgcLL',
    '..CPLPLLLcggcLLP',
    '...CPLPLLLccLLPC',
    '...CPLPPLLLLLPPC',
    '....CPPPLLLLPPPC',
    '.....CPPPLLPPPC.',
    '......CPPPPPPC..',
    '.......CPPPPC...',
    '.......DPPPPD...', // column begins (darker base)
    '.......DPCCPD...',
    '......KDPCCPDK..',
    '......KDPCCPDK..',
    '......KDPCCPDK..',
    '......KDPCCPDK..',
    '.....KDPCLLCPDK.',
    '.....KDPCLLCPDK.',
    '.....KKDPCCPDKK.',
    '....KKDPCCCCPDKK',
    '....KDPPCCCCPPDK',
    '...KKDDPPCCPPDDK',
    '...KDDDPPPPPPDDD',
    '..KKDDDDPPPPDDDD',
    '..KKKDDDDDDDDDDD',
    '................',
  ].map(m),
};

// ---- Reef Guardian (32×32, coral-encrusted stone boulder + stubby stone gun) -
// A dry-land high-HP wall+gun. A squat rounded boulder (stone D/O/L with mossy
// reef-green M/m crusting and a few coral pink dabs c) fills the left/centre; a
// short thick stone barrel pokes seaward (+x, right) at the firing row. Authored
// as full 32-char rows (NOT m()) because the gun barrel is asymmetric (right).
const REEFGUARDIAN: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x20302b, // darkest stone/moss tone (K)
  rimLight: 0xd8f0e2, // top-left key light (mossy)
  palette: {
    K: 0x20302b, D: 0x3f5a4e, O: 0x4fae8e, L: 0x7fccb0, B: 0xbfe6d6, M: 0x2f7d5e, m: 0x265f49, c: 0xe79bb2, s: 0x8a93a3, S: 0xd4dae4,
  },
  rows: [
    '................................',
    '................................',
    '................................',
    '........KKKKKK..................',
    '......KKDDOOOODK................',
    '.....KDDOOLLLODMK...............',
    '....KDOOLLLLLOOMMK..............',
    '....KDOLLBBLLLOMMMK.............',
    '...KMOOLLLLLLLOODMMK............',
    '...KMmOOLLLLOOOOLDMK..ss........',
    '...KDOOOLLLOOOOLLODMK.sSs.......',
    '..KDOOcOOOOOOOLLLOODMKsSSs......',
    '..KDOOOOOOOOOOLLLLOOMKsSSss.....',
    '..KMOOOOOOcOOOOOLLLOODsSSSSSSSSS',
    '..KMmOOOOOOOOOOOOLLOODsSSSSSSSSS',
    '..KDOOOOOOOOOOOOOLLOMDsSSSSSSSSS',
    '..KDOOOOOOOOOOOOOOOOMKsSSSSSSSSS',
    '..KDOOcOOOOOOOOOOOOODMKsSSSSSSSS',
    '..KMOOOOOOOOOOOOOOOOODMKsSSSs...',
    '..KMmOOOOOOOOOOcOOOOOODMKsSss...',
    '...KDOOOOOOOOOOOOOOOOODMK.ss....',
    '...KDDOOOOOOOOOOOOOOOODMK.......',
    '....KMOOOOOOOOOOOOOOODMK........',
    '....KMmDOOOOOOOOOOOODMMK........',
    '.....KDDOOOOOOOOOODDMK..........',
    '......KKDDOOOOOODDDMK...........',
    '.......KKDDDDDDDDDKK............',
    '........KKKDDDDDKKK.............',
    '..........KKKKKKK...............',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Mortar (32×32, stout iron mortar tube angled up-right on a carriage) ----
// Slow heavy artillery. A stout dark-iron tube (I/i highlights) angled up toward
// the seaward sky (+x, up-right), seated on a wooden carriage (W wood, w grain)
// with two dark wheels (o rim, K hub). Authored as full 32-char rows (NOT m())
// because the tube leans to the right — strongly asymmetric.
const MORTAR: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x1c1a12, // darkest iron/wood tone (K)
  rimLight: 0xe8dcc0, // top-left key light (warm wood)
  palette: {
    K: 0x1c1a12, I: 0x5a533a, i: 0x8a7d52, H: 0xb7a974, B: 0xd8cda0, W: 0x6b3f1d, w: 0x9c6a34, o: 0x2a2620,
  },
  rows: [
    '................................',
    '........................KKKK....',
    '.......................KIiiIK...',
    '......................KIiHHiIK..',
    '.....................KIiHBHiIK..',
    '....................KIiHBBHiK...',
    '...................KIiHBBHiIK...',
    '..................KIiHBBHiIK....',
    '.........KKK......KIiHBBHiIK....',
    '........KIiiIK...KIiHBBHiIK.....',
    '.......KIiHHiIK.KIiHBBHiIK......',
    '.......KIiHBHiIKIiHBBHiIK.......',
    '......KIiHBBHiIIiHBBHiIK........',
    '......KIiHBBHiIiHBBHiIK.........',
    '......KIiHBBHiIHBBHiIK..........',
    '......KIiHBBHiHBBHiIK...........',
    '.......KIiHBBHBBHiIK............',
    '.......KIiHBBBBHiIK.............',
    '........KIiHBBHiIK..............',
    '........KKIiiiIKK...............',
    '......KKKKKIIKKKKKK.............',
    '....KKWWWWWWWWWWWWWWKK..........',
    '...KWwwwwwwwwwwwwwwwwWK.........',
    '...KWwWWwwWWwwWWwwWWwwWK........',
    '..KKWwwwwwwwwwwwwwwwwwWKK.......',
    '.KKoooKWwwwwwwwwwwwWKoooK.......',
    '.KoooooKKWWWWWWWWKKKooooK.......',
    '.KooKooK........KooKooK.........',
    '.KoooooK........KoooooK.........',
    '..KoooK..........KoooK..........',
    '...KKK............KKK...........',
    '................................',
  ],
};

// ---- Spore Cloud (32×32, bulbous fungal pod + cap, drifting spore motes) ----
// A flooded-cell wide-lane snarer. A bulbous fungal pod/stalk (D/O/L flesh) caps
// in a mushroom dome (P/p violet) speckled with pale gills B; drifting spore
// motes (s, brightest g sparks) rise upward to read as the area slow. Authored
// via the mirror helper m() so the pod + cap are symmetric (left 16 cols).
const SPORECLOUD: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2a2342, // darkest spore-violet base tone (K)
  rimLight: 0xf2ecff, // top-left key light (one step over the brightest spore tone g)
  palette: {
    K: 0x2a2342, D: 0x4a3f66, O: 0x7e6cc4, L: 0xa899dc, B: 0xd8cef2, P: 0x6a4fae, p: 0x8a6fce, s: 0xc9bbe8, g: 0xf2ecff,
  },
  rows: [
    '..g..........s..',
    '.......s........',
    '....s......g....',
    '.........s......',
    '..s....g.......s',
    '.......PPPP.....',
    '.....PPpppPP....',
    '....PppBBpppP...',
    '...PppBBBBppP...',
    '..PppBpBpBpppP..',
    '..PpBpBpBpBppP..',
    '.PppBpBpBpBpppP.',
    '.PpppppppppppP..',
    '..KPPPpppppPPK..',
    '....KKDOOOODKK..',
    '......KDOOLDK...',
    '......KDOOLDK...',
    '......KDOLLDK...',
    '.....KDOOLLLDK..',
    '.....KDOLLLLDK..',
    '.....KDOOLLLDK..',
    '.....KDOLLLLDK..',
    '....KDOOLLLLLDK.',
    '....KDOOLLLLLDK.',
    '....KDOOOLLLLDK.',
    '...KDOOOLLLLLLDK',
    '...KDDOOLLLLLDDK',
    '...KKDDOOOLLDDKK',
    '....KKDDDDDDDKK.',
    '......KKKDKKK...',
    '................',
    '................',
  ].map(m),
};

// ---- Fortress (32×32, solid crenellated stone block w/ battlements + mortar) -
// A pure Amphibious wall (always active, never produces). A solid stone block
// (D/O/L shading, l mortar-joint lines) fills the canvas with crenellated
// battlements (merlons + gaps) along the top and an arched dark gate g/G at the
// base. Authored via the mirror helper m() so the masonry is symmetric.
const FORTRESS: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x2c3138, // darkest stone tone (K)
  rimLight: 0xeef4fb, // top-left key light (neutral steel)
  palette: {
    K: 0x2c3138, D: 0x4e555d, O: 0x9aa3ad, L: 0xc3ccd4, l: 0x394049, g: 0x1a1d22, G: 0x2e333a,
  },
  rows: [
    '................',
    '.KKKK..KKKK..KKK',
    '.KOOK..KOOK..KOO',
    '.KOOK..KOOK..KOO',
    '.KOOKKKKOOKKKKOO',
    '.KOOOOOOOOOOOOOO',
    '.KOLOOLOOLOOLOOL',
    '.KOOOOOOOOOOOOOO',
    '.Kllllllllllllll',
    '.KOOOOOOOOOOOOOO',
    '.KOOLOOLOOLOOLOO',
    '.KOOOOOOOOOOOOOO',
    '.Kllllllllllllll',
    '.KOOOOOOOOOOOOOO',
    '.KOLOOLOOLOOLOOL',
    '.KOOOOOOOOOOOOOO',
    '.Kllllllllllllll',
    '.KOOOOOOOOOOOOOO',
    '.KOOLOOLOOLOOLOO',
    '.KOOOOOOOOOggggg',
    '.KlllllllGggggg.',
    '.KOOOOOOOGggggg.',
    '.KOLOOLOOGggggg.',
    '.KOOOOOOOGggggg.',
    '.KllllllOGggggg.',
    '.KOOOOOOOGggggg.',
    '.KOOLOOLOGggggg.',
    '.KOOOOOOOGggggg.',
    '.KDDDDDDDGggggg.',
    'KKKKKKKKKGggggg.',
    '................',
    '................',
  ].map(m),
};

// ---- Siphon (32×32, coral/brass funnel-pump w/ a glowing pearl in its throat) -
// A flooded-cell economy producer. A wide brass/coral funnel (D/O/L metal, c
// coral lip) narrows into a throat where a glowing pearl sits — reusing the
// OYSTER/ANEMONE glow idiom (a 'g' halo around a 2×2 brightest-H/W core) so the
// visible pearl reads as economy. Authored via m() so the funnel is symmetric.
const SIPHON: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0d3a40, // darkest brass-base tone (K)
  rimLight: 0xeafdff, // top-left key light, reusing the pearl-glow hue (g)
  palette: {
    K: 0x0d3a40, D: 0x176b76, O: 0x2bb6c9, L: 0x7fe0ec, B: 0xbff2f8, c: 0xe79bb2, H: 0xffffff, W: 0xffffff, g: 0xeafdff,
  },
  rows: [
    'KccKccKccKccKccK',
    'KDOLDOLDOLDOLDOL',
    '.KDOOLLLLLLLLLOO',
    '..KDOOLLLLLLLLOO',
    '...KDOOLLLLLLLOO',
    '....KDOOLLLLLLOO',
    '.....KDOOLLLLLOO',
    '......KDOOLLLLLO',
    '.......KDOOLLLLO',
    '.......KDOcgcLLO',
    '.......KDOgHHgLO',
    '.......KDOgHHgLO',
    '.......KDOcgcLLO',
    '.......KDOOLLLLO',
    '.......KDOOLLLLO',
    '.......KDOOLLLLO',
    '.......KDOOLLLLO',
    '.......KDOBLLLLO',
    '......KDOOLLLLLO',
    '......KDOOLLLLLO',
    '......KDOOOLLLLO',
    '.....KDDOOOLLLLL',
    '.....KKDOOOLLLDK',
    '....KKDDOOOLLDDK',
    '....KDDDOOOLDDDK',
    '...KKDDDOOOLDDDK',
    '...KDDDDDOODDDDD',
    '...KDDDDDDDDDDDD',
    '..KKDDDDDDDDDDDD',
    '..KKKKDDDDDDDDDD',
    '................',
    '................',
  ].map(m),
};

// ---- Depth Charge (32×32, riveted iron barrel-mortar lobbing a finned charge) -
// An explosive shooter (its shot bursts on impact). A squat riveted iron drum
// (D/O/L steel, r rivets) on a low base, with a short fat muzzle pointing seaward
// (+x, right) and a finned depth-charge B nosing out of it. Authored as full
// 32-char rows (NOT m()) because the muzzle + charge lean right (asymmetric).
const DEPTHCHARGE: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x16201c, // darkest iron tone (K)
  rimLight: 0xeef4fb, // top-left key light (neutral steel)
  palette: {
    K: 0x16201c, D: 0x33474a, O: 0x577a80, L: 0x86b0b6, B: 0xd0e6ea, r: 0x1f2e2c, Y: 0xe8c24a, s: 0x8a93a3,
  },
  rows: [
    '................................',
    '................................',
    '................................',
    '.........KKKKKKKK...............',
    '.......KKDDOOOOOODKK............',
    '......KDDOOLLLLLLOODK...........',
    '.....KDOOLLLLLLLLLOODK..........',
    '.....KDOrLLLLLLLLrLOODK.........',
    '....KDOOLLLLLLLLLLLOOODK........',
    '....KDOOLLLLLLLLLLLLOODKsBBs....',
    '....KDOrLLLLLLLLLLrLOODsBBBBs...',
    '....KDOOLLLLLLLLLLLOODKsBBBBBs..',
    '....KDOOLLLLLLLLLLLOODKKBBYBBBs.', // finned charge nosing from the muzzle (Y band)
    '....KDOrLLLLLLLLLLrLOODsBBBBBs..',
    '....KDOOLLLLLLLLLLLOODKsBBBBs...',
    '....KDOOLLLLLLLLLLLOODKsBBs.....',
    '....KDOrLLLLLLLLLLrLOODK........',
    '.....KDOOLLLLLLLLLOODK..........',
    '.....KDDOOLLLLLLOOODK...........',
    '......KKDDOOOOOOODKK............',
    '.......KKDDDDDDDDKK.............',
    '.......KDOOOOOOOODK.............',
    '......KDOOOOOOOOOODK............',
    '......KDOrOOOOOOrOODK...........',
    '.....KDOOOOOOOOOOOODK...........',
    '.....KKDDDDDDDDDDDDKK...........',
    '......KKKKKKKKKKKKKK............',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
  ],
};

// ---- Urchin Mine (32×32, spiny black urchin armed in a cell; single-use trap) -
// A trap (triggers when an enemy enters its cell, then is consumed). A round
// blue-black urchin body with radiating spines (m/D), a faint glowing core c, and
// a couple of warning sparks g so it reads "armed". Authored via the mirror
// helper m() so the radial spines are symmetric (left 16 cols).
const URCHINMINE: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x0a0e1c, // darkest spine tone (K)
  rimLight: 0xffd24a, // top-left key light (warning spark)
  palette: {
    K: 0x0a0e1c, D: 0x222a44, O: 0x3a4670, L: 0x5e6da0, m: 0x141a30, c: 0xff5a3a, g: 0xffd24a,
  },
  rows: [
    '.......K.....g..',
    '.......K....K...',
    '...g...K...K....',
    '....K..K..K..K..',
    '.....K.K.K.K....',
    '......KKKKK.....',
    '...K...mmm...K..',
    '....KKmDDDOm.K..',
    '.....mDOOLOmK...',
    'KKKKmDOLLLLOmKKK', // radiating spines from a round body
    '....mDOLLcLLOm..', // glowing core c
    '....mDOLcccLOm..',
    '....mDOLLcLLOm..',
    'KKKKmDOLLLLOmKKK',
    '.....mDOOLOOm...',
    '....KKmDOOOm.K..',
    '...K...mmm...K..',
    '......KKKKK.....',
    '.....K.K.K.K....',
    '....K..K..K..K..',
    '...g...K...K....',
    '.......K....K...',
    '.......K.....g..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ].map(m),
};

// ---- Reef Lobber (32×32, coral-clad catapult arm hurling an arcing boulder) --
// A lobber (arcs a projectile over blockers, AoE on landing). A coral-encrusted
// stone base (D/O/L stone, M moss, c coral dabs) with a raised throwing arm to
// the right cradling a mossy boulder, poised to fling it seaward in an arc.
// Authored as full 32-char rows (NOT m()) because the arm + boulder lean right.
const LOBBER: PixelSprite = {
  w: 32,
  h: 32,
  outline: 0x20302b, // darkest stone/moss tone (K)
  rimLight: 0xd8f0e2, // top-left key light (mossy)
  palette: {
    K: 0x20302b, D: 0x3f5a4e, O: 0x4fae8e, L: 0x7fccb0, B: 0xbfe6d6, M: 0x2f7d5e, m: 0x265f49, c: 0xe79bb2, W: 0x9c6a34, w: 0x6b3f1d,
  },
  rows: [
    '................................',
    '......................KKKK......',
    '.....................KMOOMK.....',
    '....................KMOLLOMK....', // mossy boulder cradled in the arm
    '....................KOLBBLOMK...',
    '....................KMOLLOOMK...',
    '.................KKKKKMOOMKKK...',
    '...............KKwwWWwwwK.......', // raised throwing arm (W wood, w grain)
    '.............KKwWWwwwWWK........',
    '...........KKwWWwwwwwWK.........',
    '..........KwWWwwwwwWWK..........',
    '.........KwWWwwwwwWWK...........',
    '........KKKKKKKKKKKK............',
    '......KKDDOOOOOODDK.............',
    '.....KDDOOLLLLOOMDK.............',
    '....KDOOLLLLLLOOMMK.............',
    '...KMOOLLLBBLLLOODMK............',
    '...KMmOOLLLLLLOOOLDMK...........',
    '..KDOOcOOOLLLOOOLLODMK..........',
    '..KDOOOOOOOOOLLLLOOMDK..........',
    '..KMOOOOOcOOOOOLLLOODMK.........',
    '..KMmOOOOOOOOOOOOLLOODMK........',
    '..KDOOOOOOOcOOOOOOLOOMDK........',
    '..KDOOcOOOOOOOOOOOOOODMK........',
    '...KMOOOOOOOOOOcOOOOODMK........',
    '...KMmDOOOOOOOOOOOOODMMK........',
    '....KDDOOOOOOOOOOOODDMK.........',
    '.....KKDDOOOOOOOODDDMK..........',
    '......KKDDDDDDDDDDKK............',
    '........KKKDDDDDKKK.............',
    '..........KKKKKKK...............',
    '................................',
  ],
};

// ---- Harpoon projectile (18×9, chunky gold-and-steel bolt, points seaward) --
// Bright gold shaft (G) for contrast against the dark sea, steel barbed head (S)
// flaring wider than the shaft to a point at the far +x tip, and dark fletching
// (K) feathers at the tail. 18/9 = 2:1, matching the renderer's PROJECTILE_W/H.
const HARPOON: PixelSprite = {
  w: 18,
  h: 9,
  palette: { G: 0xffd34d, g: 0xc9962a, S: 0xeaf0f8, s: 0x9aa6b6, K: 0x2a1a0f },
  rows: [
    '.........s........',
    '.K......sSs..S....',
    '.KK....sSSSs.SS...',
    'KKGgGGGGGGGSSSSSs.',
    'KGGGGGGGGGGGSSSSSS',
    'KKGgGGGGGGGSSSSSs.',
    '.KK....sSSSs.SS...',
    '.K......sSs..S....',
    '.........s........',
  ],
};

// ---- Reef accent: Coral / anemone clump (16×16) ----------------------------
// A small foreground decoration flanking the lighthouse base (NOT a unit). A
// reef-teal branching coral (0x4fae8e family) with coral-pink tips (0xd98fb0
// family, the ANEMONE hue), grounded at the bottom. m()-mirrored from an 8-char
// half so it reads symmetric; outline+rimLight give it the same chunky pop as
// the roster sprites. Displayed small (~56px) so it stays a tasteful accent.
const CORAL: PixelSprite = {
  w: 16,
  h: 16,
  outline: 0x5a2740, // deep plum rim (the ANEMONE darkest tone)
  rimLight: 0xeec0d6, // pale top-left key light (coral)
  palette: {
    t: 0x2f7d5e, T: 0x4fae8e, L: 0x7fccb0, p: 0xb86388, P: 0xd98fb0,
  },
  rows: [
    '........',
    '......P.',
    '.....pT.',
    '..P..TT.',
    '..pT.TTL',
    '.PTtTTTL',
    '.pTtTTTL',
    '..tTTTTL',
    '..tTTTTt',
    '...tTTTt',
    '...tTTTt',
    '..ttTTTt',
    '..ttttTt',
    '...ttttt',
    '........',
    '........',
  ].map(m),
};

// ---- Reef accent: Rock cluster (16×16) -------------------------------------
// A small grey boulder huddle flanking the lighthouse base, in the SAME tone
// family as the lighthouse rock (lit 0x55555f / shadow 0x6b6b78, rim 0x3a3a44)
// so it reads as broken-off pieces of the same outcrop. m()-mirrored, grounded
// at the bottom, displayed small so it stays an accent.
const REEF_ROCK: PixelSprite = {
  w: 16,
  h: 16,
  outline: 0x3a3a44, // matches the lighthouse rock outline
  rimLight: 0x8a93a3, // cool top-left key light on stone
  palette: {
    D: 0x44444f, S: 0x55555f, L: 0x6b6b78,
  },
  rows: [
    '........',
    '........',
    '......LL',
    '.....LLL',
    '....LSSL',
    '...LSSSS',
    '..LLSSSD',
    '.LLSSSSD',
    '.LSSSSDD',
    'LSSSSSDD',
    'LSSSDSDD',
    'LSSSSSDD',
    'DSSSDSDD',
    'DDSSDDDD',
    'DDDDDDDD',
    '........',
  ].map(m),
};

// ---- Lawnmower (28×20, side-view metal mower; last-ditch lane save, I5) ------
// One sits at each row's LIGHTHOUSE edge (col 0) and is consumed when an enemy
// breaches a row that still has a mower (GameScene drains mowerTriggered). A
// classic side-view push mower: a steel handle bar rising toward the upper-LEFT
// (the lighthouse side it's parked against), a red-orange cutting deck/cowl on
// the lower-RIGHT (facing seaward, where enemies arrive), and two dark rubber
// wheels grounded at the bottom. Authored DIRECTLY (not m()-mirrored) because a
// mower is asymmetric — handle one way, deck the other. outline+rimLight give it
// the same chunky pop as the roster sprites; displayed small + row-scaled so back
// rows read farther (mirrors EntityRenderer sizing).
const MOWER: PixelSprite = {
  w: 28,
  h: 20,
  outline: 0x301a16, // darkest tone (deck shadow / rubber) — crisp rim on sand
  rimLight: 0xffd0a8, // warm top-left key light, one step over the brightest deck tone (B)
  palette: {
    K: 0x301a16, D: 0x8a2f1c, O: 0xd14a26, L: 0xf07a44, B: 0xffb27a, S: 0xeaf0f8, s: 0x9aa6b6, E: 0x16110f, W: 0x55606e,
  },
  rows: [
    '....S.......................',
    '...SsS......................',
    '...SsS......................',
    '....Ss......................',
    '.....Ss.....................',
    '......Ss....................',
    '.......Ss...................',
    '........Ss..........DDDD....',
    '.........Ss.......DDOOOOODD.',
    '..........Ss....DDOLLLLLLOOD',
    '...........SsDDDOOLBBLLLLLOO',
    '........DDDDOOOOOOLLLLLLLLOO',
    '......DDOOOOOOOOOOOOLLLLLOOO',
    '.....DOOOOOOOOOOOOOOOOOOOOOO',
    '.....DOOOOOOOOOOOOOOOOOOOOOO',
    '.....DKKKDOOOOOOOOOOOOOKKKDD',
    '....KKEEEKKDOOOOOOOOOKKEEEKK',
    '....KEWWWEKKDOOOOOODKKEWWWEK',
    '....KEWWWEK.........KEWWWEK.',
    '.....KEEEK..........KEEEK...',
  ],
};

/** Bakes every sprite + tile texture. Call once in Preload. Idempotent. */
export function bakeAll(scene: Phaser.Scene): void {
  bakeSprite(scene, TEX.crab, CRAB);
  bakeSprite(scene, TEX.crabB, CRAB_B);
  bakeSprite(scene, TEX.crabC, CRAB_C);
  bakeSprite(scene, TEX.crabMid, CRAB_MID);
  bakeSprite(scene, TEX.crabHeavy, CRAB_HEAVY);
  bakeSprite(scene, TEX.scuttler, SCUTTLER);
  bakeSprite(scene, TEX.scuttlerB, SCUTTLER_B);
  bakeSprite(scene, TEX.scuttlerC, SCUTTLER_C);
  bakeSprite(scene, TEX.scuttlerMid, SCUTTLER_MID);
  bakeSprite(scene, TEX.scuttlerHeavy, SCUTTLER_HEAVY);
  bakeSprite(scene, TEX.brute, BRUTE);
  bakeSprite(scene, TEX.bruteB, BRUTE_B);
  bakeSprite(scene, TEX.bruteC, BRUTE_C);
  bakeSprite(scene, TEX.bruteMid, BRUTE_MID);
  bakeSprite(scene, TEX.bruteHeavy, BRUTE_HEAVY);
  bakeSprite(scene, TEX.tortoise, TORTOISE);
  bakeSprite(scene, TEX.tortoiseB, TORTOISE_B);
  bakeSprite(scene, TEX.tortoiseC, TORTOISE_C);
  bakeSprite(scene, TEX.tortoiseMid, TORTOISE_MID);
  bakeSprite(scene, TEX.tortoiseHeavy, TORTOISE_HEAVY);
  bakeSprite(scene, TEX.diver, DIVER);
  bakeSprite(scene, TEX.diverB, DIVER_B);
  bakeSprite(scene, TEX.diverC, DIVER_C);
  bakeSprite(scene, TEX.diverMid, DIVER_MID);
  bakeSprite(scene, TEX.diverHeavy, DIVER_HEAVY);
  bakeSprite(scene, TEX.boss, BOSS);
  bakeSprite(scene, TEX.bossB, BOSS_B);
  bakeSprite(scene, TEX.bossC, BOSS_C);
  bakeSprite(scene, TEX.bossMid, BOSS_MID);
  bakeSprite(scene, TEX.bossHeavy, BOSS_HEAVY);
  bakeSprite(scene, TEX.gull, GULL);
  bakeSprite(scene, TEX.gullB, GULL_B);
  bakeSprite(scene, TEX.gullC, GULL_C);
  bakeSprite(scene, TEX.swarm, SWARM);
  bakeSprite(scene, TEX.swarmB, SWARM_B);
  bakeSprite(scene, TEX.oyster, OYSTER);
  bakeSprite(scene, TEX.netter, NETTER);
  bakeSprite(scene, TEX.harpooner, HARPOONER);
  bakeSprite(scene, TEX.spearguard, SPEARGUARD);
  bakeSprite(scene, TEX.anemone, ANEMONE);
  bakeSprite(scene, TEX.reefguardian, REEFGUARDIAN);
  bakeSprite(scene, TEX.mortar, MORTAR);
  bakeSprite(scene, TEX.sporecloud, SPORECLOUD);
  bakeSprite(scene, TEX.fortress, FORTRESS);
  bakeSprite(scene, TEX.siphon, SIPHON);
  bakeSprite(scene, TEX.depthcharge, DEPTHCHARGE);
  bakeSprite(scene, TEX.urchinmine, URCHINMINE);
  bakeSprite(scene, TEX.lobber, LOBBER);
  bakeSprite(scene, TEX.harpoon, HARPOON);
  // Foam waterline: a wide, horizontally-seamless baked strip (2 frames for the
  // shimmer). Replaces the old 8×12 sparse-transparent FOAM map whose ~19× tiling
  // read as a checkerboard; the seamless strip tiles cleanly for both the board
  // waterline and the 150px lighthouse wash.
  bakePixels(scene, TEX.foam, FOAM_W, FOAM_H, (x, y) => foamPixel(x, y, 0));
  bakePixels(scene, TEX.foamB, FOAM_W, FOAM_H, (x, y) => foamPixel(x, y, 1));

  // Procedurally shaded environment art.
  bakePixels(scene, TEX.pearl, 16, 16, pearlPixel);
  // 16×16 gold coin icon (currency badge for HUD/Menu/Shop). A filled gold disc
  // with a darker outline ring + an upper-left rim highlight — procedural (like
  // glow/shadow) so there's no new ASCII art. Consumers add it via this.add.image
  // and may recolour with setTint (it's an Image, not a Shape).
  bakePixels(scene, TEX.bomb, 16, 16, bombPixel);
  bakePixels(scene, TEX.lilypad, LILYPAD_SIZE, LILYPAD_SIZE, lilypadPixel);
  bakePixels(scene, TEX.coin, 16, 16, (x, y) => {
    const c = 7.5; // (16 - 1) / 2
    const r = 7.5;
    const dx = x - c;
    const dy = y - c;
    const dist = Math.hypot(dx, dy);
    if (dist > r) {
      return null; // transparent outside the disc
    }
    if (dist > r - 1.2) {
      return 0x6b4d12; // dark outline ring (K)
    }
    // Upper-left specular rim highlight.
    if (Math.hypot(x - (c - 2.2), y - (c - 2.2)) < 1.8) {
      return 0xfff0c0; // rimLight
    }
    // Stepped radial shading: brighter toward the lit upper-left.
    const lit = -((dx / r) * -0.6 + (dy / r) * -0.6); // dot with up-left light dir
    if (lit > 0.45) {
      return 0xfbe39a; // B (brightest body)
    }
    if (lit > 0.05) {
      return 0xf0c869; // L
    }
    if (lit > -0.4) {
      return 0xe0a83c; // O
    }
    return 0xb8861f; // D (shadow side)
  });
  bakePixels(scene, TEX.lighthouse, LIGHTHOUSE_W, LIGHTHOUSE_H, lighthousePixel);
  // Baked reef-bed plate stretched across the LEFT shore strip behind the
  // lighthouse (depth -2 in AmbientRenderer), plus the two small foreground reef
  // accents (coral + rock cluster) that GameScene.drawReef flanks the base with.
  bakePixels(scene, TEX.reef, REEF_W, REEF_H, reefPixel);
  bakeSprite(scene, TEX.coral, CORAL);
  bakeSprite(scene, TEX.reefRock, REEF_ROCK);
  // Per-row lawnmower (I5): one parked at each lane's lighthouse edge, consumed on
  // a breach. Baked once here so GameScene can add it via this.add.image.
  bakeSprite(scene, TEX.mower, MOWER);
  bakePixels(scene, TEX.water, WATER_SIZE, WATER_SIZE, (x, y) => waterPixel(x, y, 0));
  bakePixels(scene, TEX.whitecap, WHITECAP_SIZE, WHITECAP_SIZE, (x, y) => whitecapPixel(x, y));
  // Parallax/atmosphere plates that live BEHIND the water (negative depth in
  // AmbientRenderer): a baked distant horizon plate and a seamless kelp/cloud tile.
  bakePixels(scene, TEX.horizon, HORIZON_W, HORIZON_H, horizonPixel);
  bakePixels(scene, TEX.kelp, KELP_W, KELP_H, kelpPixel);

  // Soft radial glow (48×48) pooled UNDER pearls + pearl-producers. bakePixels
  // fills at alpha 1 (a stepped pearly-cyan disc); the gentle bloom comes from
  // the LOW runtime sprite alpha set per-frame in EntityRenderer.
  bakePixels(scene, TEX.glow, GLOW_SIZE, GLOW_SIZE, glowPixel);

  // Soft dark drop-shadow ellipse (32×16). bakePixels fills at alpha 1, so the
  // ellipse is a flat near-board dark teal; the per-entity sprite ALPHA (0.32)
  // is set at runtime in EntityRenderer to make it read as a soft shadow.
  bakePixels(scene, TEX.shadow, 32, 16, (x, y) => {
    const dx = (x - 15.5) / 15.5;
    const dy = (y - 7.5) / 7.5;
    const d = dx * dx + dy * dy;
    if (d > 1) {
      return null;
    }
    return 0x04222e;
  });

  bakeTile(scene, TEX.sand, {
    base: 0xc8b487,
    speckleLight: 0xd9c79e,
    speckleDark: 0xb29a68,
    seed: 1,
  });
}

/** defId -> defender texture key. */
export function defenderTexture(defId: string): string {
  switch (defId) {
    case 'oyster':
      return TEX.oyster;
    case 'harpooner':
      return TEX.harpooner;
    case 'netter':
      return TEX.netter;
    case 'spearguard':
      return TEX.spearguard;
    case 'anemone':
      return TEX.anemone;
    case 'reefguardian':
      return TEX.reefguardian;
    case 'mortar':
      return TEX.mortar;
    case 'sporecloud':
      return TEX.sporecloud;
    case 'fortress':
      return TEX.fortress;
    case 'siphon':
      return TEX.siphon;
    case 'depthcharge':
      return TEX.depthcharge;
    case 'urchinmine':
      return TEX.urchinmine;
    case 'depthmine':
      return TEX.urchinmine; // shares the armed-urchin silhouette (AoE mine variant)
    case 'lobber':
      return TEX.lobber;
    // Reused silhouettes — the DEFENDER_TINTS recolor below is what visually
    // distinguishes them. Fusion results reuse their base unit; the Map 1 coastal
    // extras reuse the closest archetype (slinger=harpooner shooter, bulwark=fortress wall).
    case 'twinharpoon':
      return TEX.harpooner;
    case 'tidaloyster':
      return TEX.oyster;
    case 'slinger':
      return TEX.harpooner;
    case 'bulwark':
      return TEX.fortress;
    case 'lilypad':
      return TEX.lilypad;
    case 'skylance':
      return TEX.harpooner; // a harpoon/flak turret silhouette + steely DEFENDER_TINTS tint

    default:
      return TEX.oyster;
  }
}

/**
 * Per-id defender RECOLOR tints, applied by EntityRenderer over a reused base
 * silhouette so units that share a texture still read distinctly. Fusion results
 * wear gold (a clear "upgraded" marker); the Map 1 coastal extras get an accent
 * that sets them apart from the archetype they borrow (slinger from harpooner,
 * bulwark from fortress). Ids absent here render untinted (their own baked art).
 */
export const DEFENDER_TINTS: Readonly<Record<string, number>> = {
  twinharpoon: 0xffd24a, // gold — fused upgrade
  tidaloyster: 0xffd24a, // gold — fused upgrade
  slinger: 0x9be08a, // kelp-green sprout (vs the harpooner's wood-brown)
  bulwark: 0xd8c49a, // sandbag tan (vs the fortress's cold stone-grey)
  skylance: 0x8fb6e0, // steely sky-blue flak turret (reuses the harpooner silhouette)
};

/**
 * Per-id ENEMY recolor tints, applied by EntityRenderer (when not flashing/snared)
 * over a reused base silhouette — the enemy counterpart of DEFENDER_TINTS. Lets a
 * new enemy borrow an existing walk-cycle texture yet read distinctly. Ids absent
 * here render their own baked art untinted.
 */
export const ENEMY_TINTS: Readonly<Record<string, number>> = {
  stormray: 0x6f7e92, // storm-grey heavy flier (reuses the gull silhouette)
  vaulter: 0xc59a6a, // cliff-tan jumper (reuses the scuttler silhouette)
  sprinter: 0xf2e85c, // hot-yellow sprinter (reuses the scuttler silhouette)
  leviathan: 0x7a5aa8, // abyssal purple final boss (reuses the Giant Crab silhouette)
};

// Each enemy type has its own baked silhouette + walk frames; the per-id
// ENEMY_COLORS flash/snare tint still applies on top in EntityRenderer.
const ENEMY_TEX: Readonly<Record<string, string>> = {
  crab: TEX.crab,
  scuttler: TEX.scuttler,
  brute: TEX.brute,
  tortoise: TEX.tortoise,
  diver: TEX.diver,
  gull: TEX.gull,
  stormray: TEX.gull, // reuses the gull silhouette + the storm-grey ENEMY_TINTS tint
  vaulter: TEX.scuttler, // reuses the scuttler silhouette + cliff-tan tint
  sprinter: TEX.scuttler, // reuses the scuttler silhouette + hot-yellow tint
  swarm: TEX.swarm,
  boss: TEX.boss,
  leviathan: TEX.boss, // reuses the Giant Crab silhouette (1.7x) + abyssal-purple tint
};

/** enemy defId -> texture key. */
export function enemyTexture(defId: string): string {
  return ENEMY_TEX[defId] ?? TEX.crab;
}
