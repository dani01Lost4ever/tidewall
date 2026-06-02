import type Phaser from 'phaser';
import type { World } from '../../core/World';
import type { EntityId } from '../../core/types';
import { TILE } from '../../config/game';
import { Coords } from '../coords';
import { SpritePool } from '../SpritePool';
import { TEX, defenderTexture, enemyTexture, DEFENDER_TINTS, ENEMY_TINTS } from '../sprites';

type Scene = Phaser.Scene;
type Spr = Phaser.GameObjects.Sprite;

// enemy defId -> walk-cycle animation key (mirrors ENEMY_TEX in sprites.ts).
const ENEMY_ANIM: Record<string, string> = {
  crab: 'crab-walk',
  scuttler: 'scuttler-walk',
  brute: 'brute-walk',
  tortoise: 'tortoise-walk',
  diver: 'diver-walk',
  gull: 'gull-fly',
  swarm: 'swarm-walk',
  boss: 'boss-walk',
  // Reused-silhouette enemies MUST point at their base anim — else the full-health
  // anims.play() fallback ('crab-walk') would override their borrowed texture.
  stormray: 'gull-fly', // flier on the gull frames
  vaulter: 'scuttler-walk', // jumper on the scuttler frames
  sprinter: 'scuttler-walk', // sprinter on the scuttler frames
  leviathan: 'boss-walk', // final boss on the boss frames
};

// Per-enemy display-size multiplier applied to ENEMY_SIZE (a PURE view concern —
// core never references it). Bosses render large; everything else stays 1.0.
const ENEMY_DISPLAY_SCALE: Readonly<Record<string, number>> = { boss: 1.5, leviathan: 1.7 };

// hp-ratio thresholds at which an enemy swaps to a more-damaged static frame.
const MID_RATIO = 0.66; // ratio <= 0.66 -> _MID frame (and walk anim frozen)
const HEAVY_RATIO = 0.33; // ratio < 0.33 -> _HEAVY frame

// enemy defId -> its damaged frame texture keys. Enemies absent here (or unknown
// at runtime) fall back to their base texture at every ratio.
const ENEMY_DAMAGE_TEX: Readonly<Record<string, { mid: string; heavy: string }>> = {
  crab: { mid: TEX.crabMid, heavy: TEX.crabHeavy },
  scuttler: { mid: TEX.scuttlerMid, heavy: TEX.scuttlerHeavy },
  brute: { mid: TEX.bruteMid, heavy: TEX.bruteHeavy },
  tortoise: { mid: TEX.tortoiseMid, heavy: TEX.tortoiseHeavy },
  diver: { mid: TEX.diverMid, heavy: TEX.diverHeavy },
  boss: { mid: TEX.bossMid, heavy: TEX.bossHeavy },
  // NOTE: gull/swarm are intentionally omitted — they have no damage art and so
  // render their base texture at every hp ratio (pickEnemyTexture falls back).
};

/**
 * Pure helper: picks the enemy texture for an hp ratio (hp / maxHp). Above 66%
 * shows the base art (and the caller keeps the walk anim playing); 33-66% shows
 * the one-claw _MID frame; below 33% shows the both-claws-gone _HEAVY frame.
 * Unknown defIds (no damage art) always return their base texture.
 */
export function pickEnemyTexture(defId: string, ratio: number): string {
  const damaged = ENEMY_DAMAGE_TEX[defId];
  if (damaged === undefined || ratio > MID_RATIO) {
    return enemyTexture(defId);
  }
  return ratio < HEAVY_RATIO ? damaged.heavy : damaged.mid;
}

const INERT_TINT = 0x5d6b78;
const SNARED_TINT = 0x8fc4ec;
const FLASH_TINT = 0xffffff;
// Per-id defender recolor tints (fusion results + reused-silhouette coastal extras)
// live in sprites.DEFENDER_TINTS, applied only while ACTIVE — when inert (drowned)
// the standard INERT_TINT wins so the habitat gate stays readable.
const FLASH_MS = 90;

// Pearl-producing defenders that emit a soft pearly halo while active. These are
// the glowing-pearl shells (oyster/anemone/siphon); all other defenders never
// acquire a glow, so the pooled glow auto-releases theirs (no flicker).
const PRODUCER_GLOW: ReadonlySet<string> = new Set(['oyster', 'anemone', 'siphon']);

// Sky-drop entry: a sky-dropped enemy's sprite falls in from above the board
// over DROP_MS, lerping y from (baseline - TILE*DROP_RISE) down to the baseline.
// Progress is clock-based (world.clockMs - dropFromMs) so it stays replay-clean.
const DROP_MS = 350;
const DROP_RISE = 2.2; // start this many tiles above the row baseline

// Display sizes derived from the tile so they scale with the internal resolution.
const DEFENDER_SIZE = Math.round(TILE * 0.92);
const ENEMY_SIZE = TILE;
const PEARL_SIZE = Math.round(TILE * 0.5);
// Drop-shadow ellipse: a squat oval pinned to the cell baseline beneath each
// entity. Offset down from the cell centre so it reads as ground contact.
const SHADOW_W = Math.round(TILE * 0.62);
const SHADOW_H = Math.round(TILE * 0.3);
const SHADOW_DY = Math.round(TILE * 0.34);
const SHADOW_ALPHA = 0.32;
// Soft baked glow pooled UNDER pearls + producers. Like the drop-shadow, the
// flat baked disc rides a LOW runtime alpha (GLOW_BASE_ALPHA) that pulses on the
// sim clock so it never washes out the board. Plain alpha (no setBlendMode) for
// WebGL+Canvas parity; the WebGL-only ADD blend is an optional enhancement.
const PEARL_GLOW_SIZE = Math.round(TILE * 0.85);
const PRODUCER_GLOW_SIZE = Math.round(TILE * 1.05);
const GLOW_BASE_ALPHA = 0.22;
// Harpoon sprite is 18×9 (2:1). Lock the display box to that ratio so the chunky
// gold bolt isn't squashed: H is derived from W as W * (9/18).
const PROJECTILE_W = Math.round(TILE * 0.62);
const PROJECTILE_H = Math.round(PROJECTILE_W * (9 / 18));

// Shooter-fire recoil (P5 motion juice): on the projectileFired event the firing
// defender briefly kicks back toward the lighthouse (negative X, since defenders
// shoot +col seaward) and stretch-then-squashes vertically, easing to neutral.
// Clock-agnostic countdown in ms; eased by remaining/RECOIL_MS so it lands soft.
const RECOIL_MS = 150;
const RECOIL_KICK_PX = Math.round(TILE * 0.1);
const RECOIL_STRETCH = 0.12;

// Placement pop (P7 motion juice): on the defenderPlaced event a freshly placed
// defender springs in with a brief uniform scale OVERSHOOT then settles. The
// overshoot is a half-sine of the elapsed fraction so the scale lands EXACTLY at
// 1 at t=1 (sin(PI)=0, no residual scale). Clock-agnostic countdown in ms.
const POP_MS = 220;
const POP_OVERSHOOT = 0.18;

/** Per-entity bob phase derived from its id (so they don't all bob in unison). */
function phaseOf(id: EntityId): number {
  return (Number(id) % 16) * 0.7;
}

/**
 * Per-row depth bump for the fake-3/4 read: a front row (higher index) draws
 * over a same-column back row. Kept to 0..(BOARD_ROWS-1) so it stays inside each
 * type's sub-band and never crosses a type boundary (shadow 8 < def 10 < enemy
 * 20 < proj 30 < pearl 40), preserving the type ordering. Applied every frame.
 */
const rowDepth = (row: number): number => row;

/** Reconciles defenders, enemies, projectiles, and pearls to sprites, with idle/
 *  walk/float bobs, a walk-cycle animation on crabs, and a hit flash. */
export class EntityRenderer {
  // Shared shadow pool for BOTH defenders and enemies (core ids are globally
  // unique, so their ids never collide). Depth 8 sits below defenders (10) and
  // enemies (20) but above the grid sand (0) and foam (5).
  private readonly shadows: SpritePool;
  private readonly defenders: SpritePool;
  // Producer glow sits at depth 9: under defenders (10..14 with P1 row-keyed
  // depth) and above shadows (8..12). A soft halo, not a hard sprite, so sitting
  // just below its own defender for the common case reads correctly.
  private readonly glows: SpritePool;
  private readonly enemies: SpritePool;
  private readonly projectiles: SpritePool;
  private readonly pearls: SpritePool;
  // Pearl glow at depth 39: just under the pearls (40..44).
  private readonly pearlGlows: SpritePool;
  private readonly flash = new Map<EntityId, number>();
  // Shooter-fire recoil countdown per firing defender id (ms remaining). Seeded
  // by recoilDefender() on the projectileFired event; drained in the defender
  // loop and deleted on expiry so no sprite ever retains a scale/offset.
  private readonly recoil = new Map<EntityId, number>();
  // Placement-pop countdown per just-placed defender id (ms remaining). Seeded by
  // popDefender() on the defenderPlaced event; drained in the defender loop and
  // deleted on expiry. Mutually exclusive with recoil per frame (pop wins).
  private readonly pop = new Map<EntityId, number>();

  constructor(scene: Scene) {
    const make = (texture: string, depth: number) => () =>
      scene.add.sprite(0, 0, texture).setDepth(depth);
    this.shadows = new SpritePool(make(TEX.shadow, 8));
    this.defenders = new SpritePool(make(TEX.oyster, 10));
    this.glows = new SpritePool(make(TEX.glow, 9));
    this.enemies = new SpritePool(make(TEX.crab, 20));
    this.projectiles = new SpritePool(make(TEX.harpoon, 30));
    this.pearls = new SpritePool(make(TEX.pearl, 40));
    this.pearlGlows = new SpritePool(make(TEX.glow, 39));
  }

  /** Marks an enemy to flash white briefly (call on the enemyHit event). */
  flashEnemy(id: EntityId): void {
    this.flash.set(id, FLASH_MS);
  }

  /** Kicks a defender into a brief fire-recoil (call on the projectileFired
   *  event for the firing defender). Re-seeding mid-recoil just restarts it. */
  recoilDefender(id: EntityId): void {
    this.recoil.set(id, RECOIL_MS);
  }

  /** Springs a freshly placed defender into a brief scale-overshoot pop (call on
   *  the defenderPlaced event). Only fires on the ok path — denied placements
   *  emit no event, so a failed placement never pops. */
  popDefender(id: EntityId): void {
    this.pop.set(id, POP_MS);
  }

  /**
   * Shared baseline-anchored squash/stretch (P5/P6/P7). Sprites are center-origin,
   * so scaling alone would float them off the ground. Given a desired width/height
   * scale (sx, sy) relative to baseSize and the cell's UN-squashed center Y, this
   * keeps the sprite's BOTTOM edge fixed at baselineCenterY + baseSize/2: a stretch
   * (sy>1) rises, a squash (sy<1) sinks, both stay planted. dx nudges X (e.g. kick).
   */
  private setSquashed(
    sprite: Spr,
    cx: number,
    baselineCenterY: number,
    baseSize: number,
    sx: number,
    sy: number,
    dx = 0,
  ): void {
    const h = baseSize * sy;
    sprite.setDisplaySize(baseSize * sx, h);
    sprite.setPosition(cx + dx, baselineCenterY + (baseSize - h) / 2);
  }

  /**
   * Reconciles all entity sprites to the World. `dropFromMs` maps a sky-dropped
   * enemy id -> the clockMs at which its drop-in began; while an entry is fresh
   * (< DROP_MS old) the enemy sprite is rendered falling from above the board.
   * The scene owns the map (fed on the enemySpawned event) and prunes stale ids.
   */
  reconcile(world: World, dtMs: number, dropFromMs?: ReadonlyMap<EntityId, number>): void {
    const clock = world.clockMs;

    // One shared shadow pool spans both the defender and enemy loops; begin it
    // before either loop and end it once after both (just before projectiles).
    this.shadows.beginFrame();

    this.defenders.beginFrame();
    this.glows.beginFrame();
    for (const defender of world.defenders.values()) {
      const sprite = this.defenders.acquire(defender.id);
      // Trapezoid perspective: scale this defender (and its shadow/glow/FX) by its
      // row so back-row units read smaller/farther (PvZ lawn depth).
      const scale = Coords.rowScale(defender.row);
      const ds = DEFENDER_SIZE * scale;
      sprite.setTexture(defenderTexture(defender.def.id));
      sprite.setDisplaySize(ds, ds);
      // A lilypad RIDER (passenger) sits raised + one depth above the pad it shares
      // the cell with, so the stack reads as "defender on top of lilypad".
      const lift = defender.onPlatform ? TILE * 0.22 * scale : 0;
      sprite.setDepth(10 + rowDepth(defender.row) + (defender.onPlatform ? 1 : 0));
      const bob = defender.active ? Math.sin(clock / 380 + phaseOf(defender.id)) : 0;
      const spriteX = Coords.cellCenterX(defender.col, defender.row);
      sprite.setPosition(spriteX, Coords.cellCenterY(defender.row) + bob - lift);
      // Pearl-producer halo: only ACTIVE producers acquire a glow, so inactive /
      // non-producer defenders auto-release theirs (no flicker). Pinned to the
      // lifted cell centre (no bob); slow sim-clock pulse keeps it replay-clean.
      if (defender.active && PRODUCER_GLOW.has(defender.def.id)) {
        const glow = this.glows.acquire(defender.id);
        glow.setPosition(spriteX, Coords.cellCenterY(defender.row));
        glow.setDisplaySize(PRODUCER_GLOW_SIZE * scale, PRODUCER_GLOW_SIZE * scale);
        const pulse = 0.5 + 0.5 * Math.sin(clock / 600 + phaseOf(defender.id));
        glow.setAlpha(GLOW_BASE_ALPHA * (0.6 + 0.4 * pulse));
      }
      // Shadow stays pinned to the baseline (no bob) so the entity bobs above it.
      const shadow = this.shadows.acquire(defender.id);
      shadow.setDepth(8 + rowDepth(defender.row));
      shadow.setPosition(spriteX, Coords.cellCenterY(defender.row) + SHADOW_DY * scale);
      shadow.setDisplaySize(SHADOW_W * scale, SHADOW_H * scale);
      shadow.setAlpha(SHADOW_ALPHA);
      if (defender.active) {
        // Reused-silhouette units (fusion results, coastal extras) wear a recolor
        // tint; everything else renders its own baked art untinted.
        const tint = DEFENDER_TINTS[defender.def.id];
        if (tint !== undefined) {
          sprite.setTint(tint);
        } else {
          sprite.clearTint();
        }
        sprite.setAlpha(1);
      } else {
        sprite.setTint(INERT_TINT);
        sprite.setAlpha(0.55);
      }
      // Placement-pop and fire-recoil applied LAST (after the producer-glow
      // acquire + tint block), and MUTUALLY EXCLUSIVE per frame: a just-placed
      // defender firing within POP_MS is rare, so we let the pop win. The
      // unconditional setDisplaySize(DEFENDER_SIZE, DEFENDER_SIZE) above resets the
      // box every frame, so neither ever accumulates; each deletes its entry on
      // expiry so no sprite retains a scale/offset.
      const popLeft = (this.pop.get(defender.id) ?? 0) - dtMs;
      const recoilLeft = (this.recoil.get(defender.id) ?? 0) - dtMs;
      if (popLeft > 0) {
        // Pop: a uniform scale overshoot from the planted baseline that puffs up
        // from the ground. t runs 0->1 across POP_MS; the half-sine peaks mid-pop
        // and returns to 0 at t=1, so s lands EXACTLY at 1 (no residual scale).
        this.pop.set(defender.id, popLeft);
        const t = 1 - popLeft / POP_MS;
        const s = 1 + POP_OVERSHOOT * Math.sin(t * Math.PI);
        this.setSquashed(sprite, spriteX, Coords.cellCenterY(defender.row), ds, s, s);
      } else if (recoilLeft > 0) {
        // Fire-recoil: kick toward the lighthouse (negative X) with a vertical
        // stretch easing to neutral.
        this.pop.delete(defender.id);
        this.recoil.set(defender.id, recoilLeft);
        const ease = recoilLeft / RECOIL_MS;
        const kick = -RECOIL_KICK_PX * ease;
        const sy = 1 + RECOIL_STRETCH * ease;
        const sx = 1 - RECOIL_STRETCH * 0.6 * ease;
        this.setSquashed(sprite, spriteX, Coords.cellCenterY(defender.row), ds, sx, sy, kick);
      } else {
        this.pop.delete(defender.id);
        this.recoil.delete(defender.id);
      }
    }
    this.defenders.endFrame();
    this.glows.endFrame();

    this.enemies.beginFrame();
    for (const enemy of world.enemies.values()) {
      const sprite = this.enemies.acquire(enemy.id);
      // Progressive damage: pick base / _MID / _HEAVY art by current hp ratio.
      // A playing walk anim overwrites the frame every tick, so we only let the
      // anim run at full health; once damaged we stop it and pin the static
      // damaged frame via setTexture (deterministic, no per-frame anim fighting).
      const ratio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
      if (ratio > MID_RATIO) {
        sprite.anims.play(ENEMY_ANIM[enemy.defId] ?? 'crab-walk', true);
      } else {
        sprite.anims.stop();
        sprite.setTexture(pickEnemyTexture(enemy.defId, ratio));
      }
      // Boss renders larger (1.5x); all others at ENEMY_SIZE. Trapezoid perspective
      // folds in the per-row scale so back-row enemies read smaller/farther.
      const scale = Coords.rowScale(enemy.row);
      const size = ENEMY_SIZE * (ENEMY_DISPLAY_SCALE[enemy.defId] ?? 1) * scale;
      sprite.setDisplaySize(size, size);
      sprite.setDepth(20 + rowDepth(enemy.row));
      const enemyX = Coords.colspaceToX(enemy.x, enemy.row);
      const bob = Math.sin(clock / 110 + phaseOf(enemy.id)) * 1.6;
      const baseY = Coords.rowCenterY(enemy.row);
      // FLIERS hover a half-tile above their lane (shadow stays on the ground +
      // fades), so they visibly sail over defenders. Folded into every setPosition.
      const lift = enemy.flying ? TILE * 0.5 * scale : 0;
      // P6 chomp: while the sim is chewing a defender (attackingId set, x frozen),
      // the view rebuilds a deterministic bite oscillation from attackTimerMs /
      // attackIntervalMs (both live on the entity) — ZERO view state. Applied only
      // in the else (flashLeft<=0) branch below so it is mutually exclusive with
      // the white hit-flash squash and they never double-squash the same frame.
      const attacking = enemy.attackingId !== null;
      // Sky-drop drop-in: lerp the sprite from above the board down to the row
      // baseline over DROP_MS. Negative offset = sprite is still descending.
      // Clock-based progress (no wall clock) keeps it replay-friendly.
      const dropStart = dropFromMs?.get(enemy.id);
      let dropDy = 0;
      if (dropStart !== undefined) {
        const progress = (clock - dropStart) / DROP_MS;
        if (progress < 1) {
          dropDy = -(1 - Math.max(0, progress)) * TILE * DROP_RISE * scale;
        }
      }
      sprite.setPosition(enemyX, baseY + bob + dropDy - lift);
      // Shadow stays pinned to the baseline (no bob, no drop) so the enemy visibly
      // falls/floats above it; a flier's shadow fades to read as "off the ground".
      const shadow = this.shadows.acquire(enemy.id);
      shadow.setDepth(8 + rowDepth(enemy.row));
      shadow.setPosition(enemyX, Coords.rowCenterY(enemy.row) + SHADOW_DY * scale);
      shadow.setDisplaySize(SHADOW_W * scale, SHADOW_H * scale);
      shadow.setAlpha(enemy.flying ? SHADOW_ALPHA * 0.4 : SHADOW_ALPHA);

      const flashLeft = (this.flash.get(enemy.id) ?? 0) - dtMs;
      if (flashLeft > 0) {
        this.flash.set(enemy.id, flashLeft);
        sprite.setTint(FLASH_TINT);
        // Punchy hit reaction, fully deterministic (sine of the flash countdown,
        // NO Math.random — keeps the view replay-clean). frac runs 1 at impact ->
        // 0 at end; jitterX jolts horizontally and squashY squashes vertically.
        // The unconditional setDisplaySize(size, size) above resets the box every
        // frame, so this squash is applied last and self-clears next frame.
        const frac = flashLeft / FLASH_MS;
        const jitterX = Math.sin((1 - frac) * Math.PI * 3) * 2.5 * frac;
        const squashY = 1 + 0.15 * frac;
        sprite.setPosition(enemyX + jitterX, baseY + bob + dropDy - lift);
        // Width stays at the scaled size; only height squashes (boss keeps 1.5x).
        sprite.setDisplaySize(size, Math.round(size * squashY));
      } else {
        this.flash.delete(enemy.id);
        if (enemy.slowRemainingMs > 0) {
          sprite.setTint(SNARED_TINT);
        } else {
          // Reused-silhouette enemies (e.g. stormray on the gull frame) wear a
          // recolor tint; everything else shows its own baked art.
          const tint = ENEMY_TINTS[enemy.defId];
          if (tint !== undefined) {
            sprite.setTint(tint);
          } else {
            sprite.clearTint();
          }
        }
        // P6 chomp/lunge (flash-exclusive: only reachable when flashLeft<=0).
        // Snared tint above is orthogonal and still applies. Sim-derived phase
        // runs 0->1 across one bite cycle; chomp = 1 at the bite, easing to 0 by
        // mid-cycle (quadratic). The enemy lunges toward the lighthouse (-X) and
        // squashes wide-and-short. Grounded to rowCenterY (NOT baseY+bob) with
        // bob+dropDy added on top so the idle bob/sky-drop ride over the chomp.
        // Applied AFTER the damaged-frame setTexture/anims (those change texture,
        // not size); the unconditional setDisplaySize(size, size) above resets the
        // box every frame so this never accumulates.
        if (attacking) {
          const phase = enemy.attackIntervalMs > 0 ? enemy.attackTimerMs / enemy.attackIntervalMs : 0;
          const chomp = Math.pow(Math.max(0, 1 - phase * 2), 2);
          const lungeDx = -Math.round(TILE * 0.08) * chomp;
          const sx = 1 + 0.1 * chomp;
          const sy = 1 - 0.1 * chomp;
          const width = size * sx;
          const height = size * sy;
          sprite.setDisplaySize(width, height);
          sprite.setPosition(
            enemyX + lungeDx,
            Coords.rowCenterY(enemy.row) + (size - height) / 2 + bob + dropDy,
          );
        }
      }
    }
    this.enemies.endFrame();

    // Release shadows for any defender/enemy id not seen this frame (e.g. an
    // enemy that just died), recycling them. Pearls/projectiles get no shadow.
    this.shadows.endFrame();

    this.projectiles.beginFrame();
    for (const projectile of world.projectiles.values()) {
      const sprite = this.projectiles.acquire(projectile.id);
      const scale = Coords.rowScale(projectile.row);
      sprite.setDisplaySize(PROJECTILE_W * scale, PROJECTILE_H * scale);
      sprite.setDepth(30 + rowDepth(projectile.row));
      sprite.setPosition(Coords.colspaceToX(projectile.x, projectile.row), Coords.rowCenterY(projectile.row));
    }
    this.projectiles.endFrame();

    this.pearls.beginFrame();
    this.pearlGlows.beginFrame();
    for (const drop of world.pearlDrops.values()) {
      const sprite = this.pearls.acquire(drop.id);
      const scale = Coords.rowScale(drop.row);
      sprite.setDisplaySize(PEARL_SIZE * scale, PEARL_SIZE * scale);
      sprite.setDepth(40 + rowDepth(drop.row));
      const bob = Math.sin(clock / 260 + phaseOf(drop.id)) * 2.2;
      const pearlX = Coords.cellCenterX(drop.col, drop.row);
      const pearlY = Coords.cellCenterY(drop.row) + bob;
      sprite.setPosition(pearlX, pearlY);
      // Twinkle glow under the pearl: same bobbed point, slightly brighter/faster
      // than the producer halo. Deterministic (sim clock only).
      const glow = this.pearlGlows.acquire(drop.id);
      glow.setPosition(pearlX, pearlY);
      glow.setDisplaySize(PEARL_GLOW_SIZE * scale, PEARL_GLOW_SIZE * scale);
      const pulse = 0.5 + 0.5 * Math.sin(clock / 320 + phaseOf(drop.id));
      glow.setAlpha(GLOW_BASE_ALPHA * (0.7 + 0.3 * pulse));
    }
    this.pearls.endFrame();
    this.pearlGlows.endFrame();
  }
}
