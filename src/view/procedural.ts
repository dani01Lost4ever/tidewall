/**
 * Procedurally-shaded environment art (smooth gradients/waves that would be
 * tedious to hand-author): the animated water surface, the pearl sphere, and a
 * properly-shaped lighthouse. Pure colour functions consumed by bakePixels.
 */

import { hash01 } from './pixelArt';

const TAU = Math.PI * 2;

/**
 * Seamless 32×32 water tile with two interfering wave bands. `phase` advances
 * per animation frame; baked frames cycle to make waves drift. Spatial
 * frequencies are integer so the tile repeats cleanly.
 */
// Water tile size — larger than the old 32 so the surface tiles less obviously and
// has room for a low-frequency SWELL (1 cycle/tile) beneath the chop + ripples.
export const WATER_SIZE = 64;

/**
 * Seamless water surface combining a big rolling SWELL (1 cycle/tile), medium CHOP
 * (3 cycles) and fine RIPPLES (5) — so it reads as mixed small + big waves rather
 * than one repeating band — capped with WHITE FOAM on the tallest crests and
 * deepening to dark troughs. Every spatial frequency is an integer multiple of
 * TAU/WATER_SIZE, so the tile repeats seamlessly. `phase` advances baked frames.
 */
export function waterPixel(x: number, y: number, phase: number): number {
  const W = WATER_SIZE;
  const swell = Math.sin((TAU * y) / W + Math.sin((TAU * x * 2) / W + phase) * 0.8 + phase);
  const chop = Math.sin((TAU * y * 3) / W - (TAU * x) / W + phase * 1.3) * 0.5;
  const ripple = Math.sin((TAU * x * 5) / W + phase * 0.7) * 0.25;
  const band = swell + chop + ripple;
  if (band > 1.5) return 0xffffff; // white foam cap on the tallest crests
  if (band > 1.18) return 0xcdeeff; // bright spray
  if (band > 0.78) return 0x9fd2ee; // crest glint
  if (band > 0.32) return 0x5b9cc4; // highlight
  if (band > -0.2) return 0x3f86b3; // mid
  if (band > -0.9) return 0x2c6c93; // base
  if (band > -1.45) return 0x1f567a; // trough
  return 0x143f5c; // deep trough
}

// Drifting whitecap overlay: sparse foam patches on a mostly-TRANSPARENT tile,
// scrolled at a DIFFERENT speed from the base water (see AmbientRenderer) so the
// surface never repeats in lockstep — that's what sells "the white foam the sea
// makes". Seamless: integer-frequency sines over WHITECAP_SIZE.
export const WHITECAP_SIZE = 64;

export function whitecapPixel(x: number, y: number): number | null {
  const W = WHITECAP_SIZE;
  const a = Math.sin((TAU * x * 2) / W + 1.3) * Math.sin((TAU * y * 3) / W);
  const b = Math.sin((TAU * x) / W) * Math.sin((TAU * y) / W + 2.1) * 0.7;
  const f = a + b;
  if (f > 1.16) return 0xffffff; // bright foam crest
  if (f > 0.98) return 0xd7f1ff; // soft foam edge
  return null; // transparent — the base water shows through
}

/** A shaded pearl sphere (16×16) lit from the upper-left, transparent outside. */
export function pearlPixel(x: number, y: number): number | null {
  const cx = 7.5;
  const cy = 7.5;
  const r = 7;
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > r) return null;
  if (dist > r - 1) return 0x7e98ba; // rim
  // specular highlight up-left
  if (Math.hypot(x - (cx - 2.4), y - (cy - 2.4)) < 1.7) return 0xffffff;
  const lit = -((dx / r) * -0.6 + (dy / r) * -0.6); // dot with light dir
  if (lit > 0.4) return 0xf6fbff;
  if (lit > 0.0) return 0xe6f0fb;
  if (lit > -0.45) return 0xccdef0;
  return 0xb1c7e0; // shadow side
}

/** A round black bomb (16×16): a dark sphere lit upper-left, a short fuse, and a
 *  bright spark — the one-use consumable icon + armed-cursor ghost. */
export function bombPixel(x: number, y: number): number | null {
  // Fuse + spark rising from the top-right of the body.
  if (x >= 9 && x <= 10 && y >= 2 && y <= 4) return 0x6b5a3a; // fuse
  if (Math.hypot(x - 10.5, y - 0.8) < 1.6) return (x + y) % 2 === 0 ? 0xffd76b : 0xff8a3c; // spark
  const cx = 7.5;
  const cy = 9.5;
  const r = 6;
  const d = Math.hypot(x - cx, y - cy);
  if (d > r) return null;
  if (d > r - 1) return 0x05070b; // dark rim
  if (Math.hypot(x - (cx - 2), y - (cy - 2)) < 1.6) return 0x6b7686; // specular highlight
  const lit = (x - cx) / r + (y - cy) / r;
  if (lit < -0.6) return 0x3a4250; // lit upper-left
  if (lit < 0.2) return 0x232a36;
  return 0x141923; // shadow lower-right
}

/** A flat lily pad (28×28): a low green disc with a top notch + darker rim — the
 *  'platform' that floats on a water cell and HOSTS a land defender on top. */
export const LILYPAD_SIZE = 28;
export function lilypadPixel(x: number, y: number): number | null {
  const cx = (LILYPAD_SIZE - 1) / 2;
  const cy = LILYPAD_SIZE * 0.6; // pad sits a little low so a rider reads "on top"
  const nx = (x - cx) / (LILYPAD_SIZE * 0.46);
  const ny = (y - cy) / (LILYPAD_SIZE * 0.26);
  const d = nx * nx + ny * ny;
  if (d > 1) return null;
  if (y < cy && Math.abs(x - cx) < 1.6) return null; // top notch wedge
  if (d > 0.74) return 0x2f7a42; // dark rim
  if (d < 0.16) return 0x7fc98a; // lit centre
  return (x + y) % 5 === 0 ? 0x55a866 : 0x4a9d5a; // pad green, faint veining
}

// ---- Lighthouse + coastal outcrop (60×92) ---------------------------------
// TOP ~60 rows: the tower (finial / conical roof / lit lamp room / gallery
// overhang / banded shaft / arched door), re-centred on x=29.5 — the same
// visual tower as before but on a far larger canvas. BOTTOM ~32 rows: a wide,
// jagged rocky promontory the tower sits on, widening toward the waterline so
// the whole left strip reads as a coastal scene. The rock outline + crevices
// use the deterministic hash01 so bakes stay reproducible.
export const LIGHTHOUSE_W = 60;
export const LIGHTHOUSE_H = 92;

const LH_CENTER = 29.5; // (60 - 1) / 2

// y at which the tower ends and the rock promontory begins.
const ROCK_TOP = 60;

/** Tower silhouette half-width (top ~60 rows). Bands scaled ~×(60/46) from the
 *  original 28×46 art; gallery overhang peaks at ~10.5px (~22px wide tower). */
function towerHalfWidth(y: number): number {
  if (y <= 2) return 1.8; // finial
  if (y <= 12) return 2.4 + (y - 3) * (8 / 9); // conical roof 2.4..~10
  if (y <= 21) return 6.6; // lamp room
  if (y <= 25) return 10.5; // gallery overhang (widest)
  return 8.0 + (y - 26) * (2 / 33); // banded shaft, slight splay 8.0..~10
}

/** Rock promontory half-width (rows >= ROCK_TOP): grows ~14px -> ~27px at the
 *  waterline so it nearly fills the 60px native canvas (~54px -> ~150px on screen). */
function rockBaseHalfWidth(y: number): number {
  const t = (y - ROCK_TOP) / (LIGHTHOUSE_H - 1 - ROCK_TOP); // 0..1 down the rock
  let half = 14 + t * 13; // 14 -> 27
  // Two stepped shelf notches carved into the LEFT side for a craggy profile.
  if (y >= 68 && y <= 71) half -= 5; // upper shelf
  if (y >= 80 && y <= 83) half -= 4; // lower shelf
  return half;
}

function towerPixel(x: number, y: number): number | null {
  const dx = x - LH_CENTER;
  const ad = Math.abs(dx);
  const half = towerHalfWidth(y);
  if (ad > half) return null;
  const right = dx > 0.5;
  const edge = ad > half - 1;

  if (y <= 2) return edge ? 0x283a78 : 0x6677cc; // finial
  if (y <= 12) return edge ? 0x283a78 : right ? 0x2f3f86 : 0x3a4d9c; // conical roof

  if (y <= 21) {
    if (edge) return 0x2b2b3a;
    const r = Math.round(dx);
    if (r === -4 || r === 0 || r === 4) return 0xb38f3e; // glazing bars
    return right ? 0xe6c46f : 0xffe6a0; // lit glass
  }

  if (y <= 25) {
    if (y <= 23) return 0xcfc7b0; // deck lip
    return Math.round(dx) % 2 === 0 ? 0x33333f : 0x55556a; // railing posts / gaps
  }

  // Banded shaft with an arched door near the base.
  if (y >= 47 && ad < 3.6) {
    if (ad > 2.4 || y === 47) return 0x35251a; // door frame / arch
    return 0x5a4030; // door
  }
  const band = Math.floor((y - 26) / 5) % 2;
  if (edge) return band === 1 ? 0x7a2418 : 0x9a9078;
  if (band === 1) return right ? 0x9c2f22 : 0xc8402f; // red band
  return right ? 0xd8cfb4 : 0xf2ead6; // white band
}

function rockPixel(x: number, y: number): number | null {
  const dx = x - LH_CENTER;
  const ad = Math.abs(dx);
  // Wobble the outline +/-2px per row with a stable hash for a jagged edge.
  const half = rockBaseHalfWidth(y) + Math.round((hash01(0, y, 7) - 0.5) * 4);
  if (ad > half) return null;
  const right = dx > 0.5;
  const edge = ad > half - 1;
  const fromBottom = LIGHTHOUSE_H - 1 - y;

  if (edge) return 0x3a3a44; // rock outline
  // Warm rim where the topmost rock meets the tower, so the tower sits ON the rock.
  if (y <= ROCK_TOP + 1) return 0x8a7d6a;
  // Damp dark-teal staining near the waterline (bottom ~6 rows).
  if (fromBottom < 6 && hash01(x, y, 5) < 0.4) return 0x2f5a6e;
  // Scattered darker crevices.
  if (hash01(x, y, 3) < 0.18) return 0x44444f;
  return right ? 0x55555f : 0x6b6b78; // lit (right) / shadow (left) rock face
}

export function lighthousePixel(x: number, y: number): number | null {
  return y < ROCK_TOP ? towerPixel(x, y) : rockPixel(x, y);
}

// ---- Baked reef-bed plate (96×120) ----------------------------------------
// A damp shore "bed" stretched across the LEFT strip (x < BOARD_X) and laid just
// ABOVE the flat speckled sand (depth -2, over sand's -3, behind the lighthouse
// rock at 2 and the shore-foam wash at 4). Its TOP fades to transparent so the
// bare sand reads through up the strip; the BOTTOM is a wet-rock gradient (the
// COLORS.sea / rockPixel family via mix()) hosting a couple of rounded rock humps
// and 1-2 flooded tide-pools (water tone, ringed by a wet rim). The whole strip
// is LEFT of the board, so nothing here can touch Coords.pixelToCell / placement.
// PURITY: only hash01 + the static humps/pools below (no Math.random, no core).
export const REEF_W = 96;
export const REEF_H = 120;

/** Rounded rock humps in plate space: centre x, baseline y (hump crown), radii. */
const REEF_ROCKS = [
  { cx: 20, cy: 96, rx: 17, ry: 13 },
  { cx: 58, cy: 104, rx: 22, ry: 16 },
  { cx: 82, cy: 92, rx: 14, ry: 12 },
] as const;

/** Tide-pools: small flooded ellipses (water tone) ringed by a damp rim. */
const REEF_POOLS = [
  { cx: 40, cy: 108, rx: 9, ry: 4 },
  { cx: 74, cy: 113, rx: 6, ry: 3 },
] as const;

export function reefPixel(x: number, y: number): number | null {
  // Wobble the bed's top edge a few px so the damp band meets the dry sand with a
  // craggy, hand-shaped line rather than a ruler-straight one (deterministic).
  const bedTop = 64 + Math.round((hash01(x, 0, 11) - 0.5) * 6);

  // Tide-pools first so their flooded water + wet rim win over the rock body.
  for (const p of REEF_POOLS) {
    const dx = (x - p.cx) / p.rx;
    const dy = (y - p.cy) / p.ry;
    const e = dx * dx + dy * dy;
    if (e <= 1) {
      // Inner water (lit toward the top), darker toward the deep centre.
      if (e < 0.55) return dy < -0.1 ? 0x2f6f97 : 0x2c6c93;
      return 0x2c6c93;
    }
    if (e <= 1.6) return 0x3f5d50; // damp green-grey rim ringing the pool
  }

  // Rounded rock humps: a lit (upper) / shadow (lower) two-tone with a dark rim,
  // speckled with darker crevices — mirrors rockPixel's tone family.
  for (const r of REEF_ROCKS) {
    const dx = (x - r.cx) / r.rx;
    const dy = (y - r.cy) / r.ry;
    const e = dx * dx + dy * dy;
    if (e <= 1) {
      if (e > 0.86) return 0x3a3a44; // rock rim (matches lighthouse rock outline)
      if (hash01(x, y, 3) < 0.16) return 0x44444f; // scattered crevice
      return dy < -0.15 ? 0x6b6b78 : 0x55555f; // lit crown / shadowed flank
    }
  }

  // Bed gradient below the wobbly top edge: a damp wet-rock wash deepening down to
  // the waterline, lightly speckled. Above the edge stays transparent (dry sand).
  if (y < bedTop) return null;
  const t = (y - bedTop) / (REEF_H - 1 - bedTop); // 0 at the bed top, 1 at bottom
  const wet = mix(0x8a7d6a, 0x4a5b54, t); // warm damp sand -> cool wet rock
  if (hash01(x, y, 9) > 0.9) return mix(wet, 0x9fd2ee, 0.25); // faint wet glint
  if (hash01(x, y, 13) < 0.08) return mix(wet, 0x2f5a6e, 0.5); // dark damp fleck
  return wet;
}

// ---- Distant horizon / shore plate (64×180) -------------------------------
// A fully-OPAQUE backdrop baked once and stretched across the sea x-region far
// BEHIND the water (depth -6 in AmbientRenderer). Three vertical bands: a hazy
// sky gradient at top, a thin warm horizon glow line, then a flat dark distant
// sea silhouette filling the rest. Tones stay in the COLORS.sea / water-trough
// family so it reads as far ocean sitting tonally behind the live waves. Sky
// speckle uses the deterministic hash01 (never Math.random) so bakes repeat.
export const HORIZON_W = 64;
export const HORIZON_H = 180;

/** Linear blend between two 0xRRGGBB colours at t in [0,1]. */
function mix(a: number, b: number, t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * c);
  const g = Math.round(ag + (bg - ag) * c);
  const bl = Math.round(ab + (bb - ab) * c);
  return (r << 16) | (g << 8) | bl;
}

export function horizonPixel(x: number, y: number): number | null {
  // Sky-haze top band (deepening downward), with sparse light speckle.
  if (y < 70) {
    const sky = mix(0x10324a, 0x16465f, y / 70);
    if (hash01(x, y, 41) > 0.985) return mix(sky, 0x9fd2ee, 0.5); // ~1-2% faint glint
    return sky;
  }
  // Thin warm horizon glow line, brightest near y=88.
  if (y < 96) {
    const up = (y - 70) / 18; // 0 at 70, 1 at ~88
    return mix(0x2f6f8a, 0x6f9bb0, up);
  }
  // Flat distant-sea silhouette, darkening toward the bottom.
  return mix(0x0c2436, 0x0a1f30, (y - 96) / (HORIZON_H - 1 - 96));
}

// ---- Seamless kelp / cloud silhouette tile (96×180) -----------------------
// A horizontally-SEAMLESS sparse silhouette layer (period KELP_W) drawn as a
// TileSprite BETWEEN the horizon and the water (depth -4). MOST pixels are null
// so the live water shows through; only a few tall translucent kelp fronds rise
// from the bottom (dark teal, the NETTER / SPEARGUARD family) and a couple of
// soft cloud smudges sit near the top. Authored against (x % KELP_W) so fronds
// and clouds wrap cleanly with no visible seam as the tile scrolls.
export const KELP_W = 96;
export const KELP_H = 180;

/** Frond definitions: base column (in tile space), height, and sway amplitude. */
const KELP_FRONDS = [
  { base: 14, height: 132, sway: 5 },
  { base: 47, height: 168, sway: 7 },
  { base: 78, height: 110, sway: 4 },
] as const;

/** Cloud smudges near the top: centre, vertical centre, and radii. */
const KELP_CLOUDS = [
  { cx: 30, cy: 26, rx: 20, ry: 7 },
  { cx: 72, cy: 40, rx: 16, ry: 6 },
] as const;

export function kelpPixel(x: number, y: number): number | null {
  const xm = ((x % KELP_W) + KELP_W) % KELP_W; // seamless wrap

  // Tall kelp fronds rising from the bottom, swaying as a function of height.
  for (const f of KELP_FRONDS) {
    const fromBottom = KELP_H - 1 - y;
    if (fromBottom < 0 || fromBottom > f.height) continue;
    const up = fromBottom / f.height; // 0 at base, 1 at tip
    const sway = Math.sin(up * Math.PI * 1.5) * f.sway; // gentle S-curve lean
    const halfW = 2.4 * (1 - up * 0.6); // tapers toward the tip
    const cx = f.base + sway;
    // Distance accounting for horizontal wrap (period KELP_W).
    let dx = xm - cx;
    if (dx > KELP_W / 2) dx -= KELP_W;
    if (dx < -KELP_W / 2) dx += KELP_W;
    if (Math.abs(dx) <= halfW) {
      return Math.abs(dx) > halfW - 1 ? 0x0d2f33 : 0x123f36; // rim / body
    }
  }

  // Soft cloud smudges near the top (elliptical, wrap-aware).
  for (const c of KELP_CLOUDS) {
    let dx = xm - c.cx;
    if (dx > KELP_W / 2) dx -= KELP_W;
    if (dx < -KELP_W / 2) dx += KELP_W;
    const dy = y - c.cy;
    const e = (dx * dx) / (c.rx * c.rx) + (dy * dy) / (c.ry * c.ry);
    // Hash on the WRAPPED column (xm, not x) so the broken edge stays seamless.
    if (e <= 1 && hash01(xm, y, 23) > 0.45) return 0x274a60; // soft, broken edge
  }

  return null; // water shows through everywhere else
}

// ---- Seamless baked foam strip (64×16) ------------------------------------
// A WIDE, horizontally-SEAMLESS waterline strip (period FOAM_W) tiled by
// AmbientRenderer for BOTH the board waterline (TEX.foam) and the lighthouse
// rock wash (TEX.shoreFoam, 150px ≈ 2.3×). Replaces the old 8×12 sparse-
// transparent FOAM PixelSprite whose ~70%-transparent cell, repeated ~19×, read
// as a CHECKERBOARD. Here alpha is baked INTO the tone choice: a fully-OPAQUE
// crest band (COLORS.waterEdge family) at the top fades down to transparent
// (null) toward the bottom, with wrap-aware bubble clusters so the tiled line is
// a clean rolling foam edge with NO grid artifact and NO repeating seam.
//
// Seamlessness mirrors kelpPixel's contract: the crest's wavy top edge and the
// bubble cluster positions are functions of (x % FOAM_W) using only INTEGER
// spatial frequencies over FOAM_W, and cluster distance is computed wrap-aware
// (±FOAM_W/2). hash01 (deterministic — never Math.random) speckles the body so
// bakes repeat. `frame` (0|1) phase-shifts the bubbles for the 2-frame shimmer.
export const FOAM_W = 64;
export const FOAM_H = 16;

/** Bubble clusters in strip space: centre column, vertical centre, radii. The
 *  per-frame phase nudges each centre so the 2-frame swap shimmers (no flicker). */
const FOAM_BUBBLES = [
  { cx: 9, cy: 6, rx: 3.2, ry: 2.4 },
  { cx: 26, cy: 8, rx: 2.6, ry: 2.0 },
  { cx: 41, cy: 5, rx: 3.0, ry: 2.6 },
  { cx: 56, cy: 9, rx: 2.4, ry: 2.0 },
] as const;

export function foamPixel(x: number, y: number, frame: number): number | null {
  const xm = ((x % FOAM_W) + FOAM_W) % FOAM_W; // seamless wrap (period FOAM_W)

  // Wavy crest TOP edge: two integer-period sine bands over FOAM_W (k=2,3) so the
  // crest line wraps EXACTLY at the tile boundary. Amplitude ~2.5px around y≈2.5.
  const wave =
    Math.sin((TAU * xm * 2) / FOAM_W) * 1.6 + Math.sin((TAU * xm * 3) / FOAM_W + 0.9) * 1.0;
  const crestTop = 2.5 + wave; // top of the opaque crest at this column

  // Soft, wrap-aware bubble clusters. Each contributes a 0..1 "foaminess" by
  // distance; the per-frame phase shifts the centre to animate the shimmer.
  let bubble = 0;
  const phase = frame === 0 ? 0 : 1;
  for (const b of FOAM_BUBBLES) {
    let dx = xm - (b.cx + phase * 2); // shift bubbles between frames
    if (dx > FOAM_W / 2) dx -= FOAM_W; // wrap-aware distance (period FOAM_W)
    if (dx < -FOAM_W / 2) dx += FOAM_W;
    const dy = y - b.cy;
    const e = (dx * dx) / (b.rx * b.rx) + (dy * dy) / (b.ry * b.ry);
    if (e < 1) bubble = Math.max(bubble, 1 - e);
  }

  // Above the wavy crest line: transparent sky/air over the water.
  if (y < crestTop) {
    // A bright bubble bobbing just above the crest reads as spray (still seamless).
    if (bubble > 0.55) return 0xffffff;
    return null;
  }

  // Opaque crest band: 1px white lip, then pale-cyan, then the waterEdge tone.
  const depth = y - crestTop; // 0 at the crest line, growing downward
  if (depth < 1) return 0xffffff; // crisp white crest lip
  if (depth < 2) return bubble > 0.25 ? 0xffffff : 0xbfe9ff; // bright sub-lip
  if (depth < 3.5) return bubble > 0.4 ? 0xffffff : 0x6fc3e8; // waterEdge body

  // Lower body: thins into bubbly streaks, then fades to transparent. Speckle is
  // hashed on the WRAPPED column (xm) so the broken trailing edge stays seamless.
  if (depth < 6) {
    if (bubble > 0.55) return 0xbfe9ff; // trailing bubble
    if (hash01(xm, y, 17 + frame) > 0.72) return 0x6fc3e8; // sparse foam fleck
    return null;
  }
  return null; // transparent toward the bottom of the strip
}

// ---- Soft radial glow (48×48) ---------------------------------------------
// A baked pearly-cyan halo (COLORS.pearl family) pooled UNDER pearls and pearl-
// producing defenders (oyster/anemone/siphon) in EntityRenderer. bakePixels
// fills at alpha 1, so the softness is a STEPPED radial falloff (three concentric
// tone bands) baked into the texture; the gentle bloom + sim-clock pulse comes
// from the LOW runtime sprite alpha set per-frame (the same 'flat baked shape +
// low runtime alpha' idiom the drop-shadow uses). Transparent outside the disc.
export const GLOW_SIZE = 48;

export function glowPixel(x: number, y: number): number | null {
  const c = (GLOW_SIZE - 1) / 2;
  const d = Math.hypot(x - c, y - c) / c;
  if (d > 1) {
    return null;
  }
  if (d < 0.45) {
    return 0xeafaff; // hot core
  }
  if (d < 0.72) {
    return 0xcdeeff; // mid bloom
  }
  return 0x9fd2ee; // soft outer edge (pearly-cyan)
}
