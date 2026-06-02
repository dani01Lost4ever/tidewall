import type Phaser from 'phaser';

/**
 * Hand-authored pixel-art baked into textures at load time. A sprite is a small
 * grid of characters; each maps to a palette colour (' ' / '.' = transparent).
 * We draw 1×1 rects into a Graphics and bake with generateTexture — the result
 * is a real, crisp pixel-art texture (nearest-neighbour scaled by the camera).
 *
 * Authoring at a small native size (e.g. 16×16) keeps the chunky pixel aesthetic
 * and makes future animation easy: add more frame grids, bake to keyed textures.
 */
export interface PixelSprite {
  readonly w: number;
  readonly h: number;
  readonly palette: Readonly<Record<string, number>>;
  readonly rows: readonly string[];
  /**
   * Optional thick dark rim (a 0xRRGGBB dark tone). When set, bakeSprite dilates
   * the filled silhouette by 1px into adjacent transparent cells and fills those
   * with this colour BEFORE drawing the interior pixels — so chunky hand-authored
   * sprites pop against dark water + sand (PvZ-style). Baked onto the SAME w×h
   * canvas (INSET: outline pixels only land where a transparent neighbour exists
   * within bounds, and never on the canvas border), so display sizes are unchanged.
   */
  readonly outline?: number;
  /**
   * Optional top-left key-light rim (a 0xRRGGBB lighter tone). When set, bakeSprite
   * repaints — AFTER the interior pixels are drawn — every FILLED interior pixel whose
   * UP or LEFT 4-neighbour is transparent/out-of-bounds with this colour. The result
   * is a crisp 1px lighter edge along the silhouette's own top + left, a consistent
   * upper-left key light that gives chunky sprites volume (mirroring the dark outline
   * dilation, but pointing INWARD and LIGHTER). Inset-safe: it only repaints pixels
   * the sprite already fills, so it never expands the silhouette and display sizes are
   * unchanged. Any sprite WITHOUT this field bakes byte-identical to before.
   */
  readonly rimLight?: number;
}

/** True for cells that are filled (a non-transparent palette colour) at (x,y). */
function spriteFilledAt(def: PixelSprite, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= def.w || y >= def.h) {
    return false;
  }
  const ch = def.rows[y]?.[x];
  if (ch === undefined || ch === '.' || ch === ' ') {
    return false;
  }
  return def.palette[ch] !== undefined;
}

/**
 * The set of FILLED interior cells that sit on the silhouette's TOP or LEFT edge —
 * i.e. every filled pixel whose UP or LEFT 4-neighbour is transparent or out-of-bounds.
 * This is the exact footprint bakeSprite repaints with `rimLight` (a top-left key light).
 *
 * Pure (no Phaser): reuses the private spriteFilledAt, which already treats out-of-bounds
 * as not-filled, so the silhouette's top row / left column naturally qualify. Allocation-
 * light — called once per bake. Returned as readonly [x, y] pairs in row-major order.
 */
export function rimCells(def: PixelSprite): readonly (readonly [number, number])[] {
  const cells: (readonly [number, number])[] = [];
  for (let y = 0; y < def.h; y += 1) {
    for (let x = 0; x < def.w; x += 1) {
      if (
        spriteFilledAt(def, x, y) &&
        (!spriteFilledAt(def, x, y - 1) || !spriteFilledAt(def, x - 1, y))
      ) {
        cells.push([x, y]);
      }
    }
  }
  return cells;
}

export function bakeSprite(scene: Phaser.Scene, key: string, def: PixelSprite): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const g = scene.add.graphics();
  // Outline pass FIRST: for every transparent in-bounds cell that is 4-neighbour-
  // adjacent to a filled cell, fill it with def.outline. Skip the canvas border so
  // the 1px dilation can't clip. Drawing these before the interior pixels means real
  // pixels paint on top and always win where they overlap (interiors stay intact).
  if (def.outline !== undefined) {
    g.fillStyle(def.outline, 1);
    for (let y = 1; y < def.h - 1; y += 1) {
      for (let x = 1; x < def.w - 1; x += 1) {
        if (spriteFilledAt(def, x, y)) {
          continue;
        }
        const adjacent =
          spriteFilledAt(def, x - 1, y) ||
          spriteFilledAt(def, x + 1, y) ||
          spriteFilledAt(def, x, y - 1) ||
          spriteFilledAt(def, x, y + 1);
        if (adjacent) {
          g.fillRect(x, y, 1, 1);
        }
      }
    }
  }
  for (let y = 0; y < def.h; y += 1) {
    const row = def.rows[y] ?? '';
    for (let x = 0; x < def.w; x += 1) {
      const ch = row[x];
      if (ch === undefined || ch === '.' || ch === ' ') {
        continue;
      }
      const color = def.palette[ch];
      if (color === undefined) {
        continue;
      }
      g.fillStyle(color, 1);
      g.fillRect(x, y, 1, 1);
    }
  }
  // Rim pass LAST: repaint the top/left silhouette edge with the lighter key-light
  // tone, on top of the interiors just drawn. Order is outline-dilation (outward,
  // dark) -> interiors -> rim (inward, light, top-left). Inset-safe: rimCells only
  // returns already-filled cells, so this never expands the silhouette.
  if (def.rimLight !== undefined) {
    g.fillStyle(def.rimLight, 1);
    for (const [x, y] of rimCells(def)) {
      g.fillRect(x, y, 1, 1);
    }
  }
  g.generateTexture(key, def.w, def.h);
  g.destroy();
}

/**
 * Bakes a texture by evaluating a colour function per pixel. Return a 0xRRGGBB
 * number to fill, or null for transparent. Lets us author smoothly-shaded art
 * (spheres, waves, the lighthouse) procedurally rather than by hand-typed maps.
 */
export function bakePixels(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  fn: (x: number, y: number) => number | null,
): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const g = scene.add.graphics();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const color = fn(x, y);
      if (color !== null) {
        g.fillStyle(color, 1);
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  g.generateTexture(key, w, h);
  g.destroy();
}

/** Deterministic 0..1 hash for stable tile texturing (no Math.random — stays identical across bakes). */
export function hash01(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

export interface TileOptions {
  readonly base: number;
  readonly speckleLight: number;
  readonly speckleDark: number;
  readonly seed: number;
  readonly size?: number;
}

/** Bakes a tileable square texture: a base fill scattered with fixed light/dark specks. */
export function bakeTile(scene: Phaser.Scene, key: string, opts: TileOptions): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const size = opts.size ?? 32;
  const g = scene.add.graphics();
  g.fillStyle(opts.base, 1);
  g.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n = hash01(x, y, opts.seed);
      if (n > 0.93) {
        g.fillStyle(opts.speckleLight, 1);
        g.fillRect(x, y, 1, 1);
      } else if (n < 0.06) {
        g.fillStyle(opts.speckleDark, 1);
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  g.generateTexture(key, size, size);
  g.destroy();
}
