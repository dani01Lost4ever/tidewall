import Phaser from 'phaser';
import { World } from '../core/World';
import { buildScenario, themeForLevel, type LevelId } from '../config/scenario';
import { BOARD_X, FONT, GAME_HEIGHT, GAME_WIDTH, STEP_MS, TILE } from '../config/game';
import { Coords } from '../view/coords';
import { COLORS, enemyColor } from '../view/palette';
import type { EntityId } from '../core/types';
import { GridRenderer } from '../view/renderers/GridRenderer';
import { EntityRenderer } from '../view/renderers/EntityRenderer';
import { AmbientRenderer } from '../view/renderers/AmbientRenderer';
import { setActiveTheme } from '../view/themes';
import { TEX, defenderTexture } from '../view/sprites';
import { LIGHTHOUSE_H, LIGHTHOUSE_W } from '../view/procedural';
import { hash01 } from '../view/pixelArt';
import { getSelectedDefender, setSelectedDefender } from '../ui/selection';
import { isBombArmed, setBombArmed } from '../ui/itemArm';
import { markCleared } from '../ui/campaignProgress';
import { addCoins, getBombs, useBomb } from '../ui/economyStore';
import { getEndlessBest, recordEndlessBest } from '../ui/endlessStore';

const PEARL_HIT_RADIUS = Math.round(TILE * 0.42);
// Lawnmower display sizing (I5/C2). The baked MOWER texture is 28×20; lock the
// display box to that native aspect so the parked mower never squashes, and base
// its (front-row) width on the tile — row-scaled per lane in drawMowers, mirroring
// EntityRenderer's perspective sizing so back-row mowers read smaller/farther.
const MOWER_W = 28;
const MOWER_H = 20;
const MOWER_BASE_W = Math.round(TILE * 0.7);
// Placement-ghost display size — mirrors EntityRenderer's DEFENDER_SIZE so the
// hover preview is a true-to-placement copy of the defender that will land.
const GHOST_SIZE = Math.round(TILE * 0.92);
const MAX_FRAME_MS = 250; // clamp to avoid spiral-of-death after a stall
// Sky-drop drop-in duration (must match EntityRenderer's DROP_MS); after this
// the entry is pruned so the map only ever holds actively-dropping enemies.
const DROP_ANIM_MS = 350;

// Meta-coin payouts (VIEW-side only — the PURE core's pearl economy is untouched).
// A level-end WIN grants a flat base plus a per-star kicker; per-kill coins are
// tallied from each enemy's pearl bounty and kept deliberately SMALL vs pearls.
const COIN_LEVEL_BASE = 5; // flat bonus for clearing a level
const COIN_PER_STAR = 5; // extra per star earned (1–3 stars)

/** Meta-coins yielded by a single kill, derived from the enemy's pearl bounty.
 *  A 1/20 conversion (min 1) keeps the per-level coin trickle modest: a crab
 *  (bounty 15) -> 1, tougher enemies a little more. Pure — depends only on its arg. */
function coinYieldFor(bounty: number): number {
  return Math.max(1, Math.round(bounty / 20));
}

/** DIMINISHING coin payout for an endless run by storms survived: sublinear (each
 *  further storm adds less) so endless rewards skill without being a coin farm.
 *  storm 1 ≈ 18, 4 ≈ 36, 9 ≈ 54, 16 ≈ 72, 25 ≈ 90. Pure — only its argument. */
function coinsForStorms(storms: number): number {
  return storms <= 0 ? 0 : Math.round(18 * Math.sqrt(storms));
}

/** Scale a 0xRRGGBB colour's channels by `f` (0..1) — used to darken an enemy's
 *  tint into a "blood" tone for the lingering hit splat. */
function darken(color: number, f: number): number {
  const r = Math.round(((color >> 16) & 0xff) * f);
  const g = Math.round(((color >> 8) & 0xff) * f);
  const b = Math.round((color & 0xff) * f);
  return (r << 16) | (g << 8) | b;
}

/**
 * Owns the World (the pure simulation) and drives it in a FIXED timestep via a
 * delta accumulator. Each frame: pump step(), drain events, reconcile sprites.
 * The HUD runs in parallel and reads the same World by reference.
 */
export class GameScene extends Phaser.Scene {
  private world!: World;
  private grid!: GridRenderer;
  private entities!: EntityRenderer;
  private ambient!: AmbientRenderer;
  private accMs = 0;
  private paused = false; // tab-hidden auto-pause (driven by visibility events)
  private manualPaused = false; // player-driven pause (the HUD pause button)
  private pauseObjects: Phaser.GameObjects.GameObject[] = []; // pause-overlay objects
  private bannerShown = false;
  // Per-run meta-coin accumulator (VIEW-side). Tallied locally as enemies die and
  // committed ONCE in showBanner — never per-frame — so addCoins (which persists)
  // fires a single time per run. Reset to 0 in init() for a fresh tally on replay.
  private runCoins = 0;
  private levelId: LevelId = 'normal';
  // Per-run deck (loadout) threaded from the menu/deck-select. When set,
  // buildScenario attaches it so the World restricts placement and the HUD
  // renders only this subset; undefined means the full roster (today's default).
  private selectedDeck?: readonly string[] | undefined;
  // Last-seen enemy defId per id, stashed on enemyHit (while the enemy is still
  // alive in world.enemies) so enemyDied — which fires after the enemy has been
  // removed and carries no defId — can still tint the death burst by enemy type.
  private readonly lastSeenDefId = new Map<EntityId, string>();
  // Sky-drop entry: id -> clockMs the drop-in began, recorded on enemySpawned for
  // enemies that materialised inland of the sea edge (skyDropCol). EntityRenderer
  // reads this to play a VIEW-ONLY drop-in (the core spawns the enemy already at
  // its column). Entries are pruned once the brief tween has elapsed / on death.
  private readonly dropFromMs = new Map<EntityId, number>();
  // Single reusable translucent placement-ghost sprite (R6). Created once in
  // create(); onPointerMove snaps it to the hovered cell's lifted centre and
  // re-textures it to the selected defender. Hidden when nothing's selected,
  // the pointer is off-board, or the game's over. Depth 15 reads as "about to
  // place" (above the defender band 10-14, below flashDenied at 50).
  private ghost!: Phaser.GameObjects.Sprite;
  // Per-row lawnmower sprites (I5/C2), indexed by row. One static mower parked at
  // each lane's LIGHTHOUSE edge (col 0) at level start, sized to the row's
  // perspective. Consumed (destroyed) when that row's mowerTriggered event drains
  // — the core has already wiped the lane + decremented world.mowersPerRow[row].
  // Populated in create(), cleared in init()/onShutdown(). VIEW-only: reads
  // world.mowersPerRow but never mutates core state.
  private mowerSprites: (Phaser.GameObjects.Image | undefined)[] = [];

  constructor() {
    super('Game');
  }

  init(data?: { levelId?: LevelId; selectedDeck?: readonly string[] | undefined }): void {
    // Reset per-start state here (constructor runs only once).
    this.accMs = 0;
    this.paused = false;
    this.manualPaused = false;
    this.pauseObjects = [];
    this.bannerShown = false;
    this.runCoins = 0;
    this.levelId = data?.levelId ?? 'normal';
    this.selectedDeck = data?.selectedDeck;
    this.lastSeenDefId.clear();
    this.dropFromMs.clear();
    // Drop stale per-row mower references (the GameObjects themselves are torn
    // down by Phaser on scene shutdown/restart; create() repopulates this).
    this.mowerSprites = [];
    setSelectedDefender(null);
    setBombArmed(false);
  }

  create(): void {
    this.world = new World(buildScenario(this.levelId, this.selectedDeck));

    // Skin the board + ambient for this level's map (coastal == today's look). MUST
    // run before the renderers below read the theme (cellColor / ambient tints).
    setActiveTheme(themeForLevel(this.levelId));

    this.cameras.main.setBackgroundColor(COLORS.background);
    this.ambient = new AmbientRenderer(this);
    this.grid = new GridRenderer(this, this.world);
    this.entities = new EntityRenderer(this);
    this.drawLighthouse();
    this.drawReef();
    this.drawMowers();

    // Reusable placement-ghost (R6): one hidden sprite, repositioned/re-textured
    // on hover. Translucent so the underlying cell still reads.
    this.ghost = this.add.sprite(0, 0, TEX.oyster).setVisible(false).setDepth(15).setAlpha(0.5);

    // Launch a fresh HUD overlay and hand it the World by reference.
    if (this.scene.isActive('Hud')) {
      this.scene.stop('Hud');
    }
    this.scene.launch('Hud', { world: this.world });
    this.scene.bringToTop('Hud');

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.onHidden, this);
    this.game.events.on(Phaser.Core.Events.VISIBLE, this.onVisible, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  update(_time: number, delta: number): void {
    if (!this.paused && !this.manualPaused && this.world.status === 'playing') {
      this.accMs += Math.min(delta, MAX_FRAME_MS);
      while (this.accMs >= STEP_MS) {
        this.world.step(STEP_MS);
        this.accMs -= STEP_MS;
      }
    }

    this.drainEvents();
    this.pruneDropAnims();
    this.entities.reconcile(this.world, delta, this.dropFromMs);
    this.ambient.update(this.world, delta);

    if (this.world.status !== 'playing' && !this.bannerShown) {
      this.showBanner(this.world.status === 'won');
    }
  }

  private drainEvents(): void {
    for (const event of this.world.events.drain()) {
      switch (event.type) {
        case 'terrainChanged': {
          // The straight-quad GridRenderer re-reads the whole grid, so a single
          // no-arg redraw reflects this (and any same-tick) terrain flip.
          this.grid.retint();
          break;
        }
        case 'enemySpawned': {
          // A sky-dropped enemy materialises inland of the sea edge (its x is
          // meaningfully < grid.cols). For those only, record the clock so the
          // EntityRenderer plays a brief VIEW-ONLY drop-in. Sea-edge spawns
          // (x === grid.cols) get no entry and behave exactly as before.
          const enemy = this.world.enemies.get(event.id);
          if (enemy && enemy.x < this.world.grid.cols - 0.001) {
            this.dropFromMs.set(event.id, this.world.clockMs);
          }
          break;
        }
        case 'defenderPlaced': {
          // Fired ONLY on a successful tryPlaceDefender (after the spend); denied
          // placements emit nothing, so a freshly placed defender pops while a
          // failed placement keeps the red flashDenied as its only feedback.
          this.entities.popDefender(event.id);
          break;
        }
        case 'defenderFused': {
          // Two defenders merged (I3): the consumed partner is already gone from
          // world.defenders (its sprite releases on the next reconcile sweep). Pop
          // the new fused unit and crown it with a gold burst + ring so the upgrade
          // reads as an event, not a silent swap.
          this.entities.popDefender(event.id);
          const fx = Coords.colspaceToX(event.col + 0.5, event.row);
          const fy = Coords.rowCenterY(event.row);
          this.spawnFx(fx, fy, 0xffe79a, 'flash');
          this.spawnShards(fx, fy, 0xffd24a, 8, 40, 360);
          this.spawnRing(fx, fy, TILE * 0.7, 0xffd24a);
          this.cameras.main.shake(70, 0.0025);
          break;
        }
        case 'enemyHit': {
          this.entities.flashEnemy(event.id);
          // The enemy is still alive here, so we can read its type + position
          // directly. Stash the defId for enemyDied (which has no defId), then sell
          // the hit: a bright impact spark at the contact point, a spray of
          // enemy-tinted blood shards, and a brief darkened splat left on the ground.
          const enemy = this.world.enemies.get(event.id);
          if (enemy) {
            this.lastSeenDefId.set(event.id, enemy.defId);
            const hx = Coords.colspaceToX(enemy.x, enemy.row);
            const hy = Coords.rowCenterY(enemy.row);
            const blood = enemyColor(enemy.defId);
            this.spawnFx(hx, hy, 0xfff2a0, 'flash'); // impact spark at the contact point
            this.spawnShards(hx, hy, blood, 5, 34, 300); // blood spray
            this.spawnSplat(hx, hy, darken(blood, 0.55)); // lingering ground splat
          }
          break;
        }
        case 'projectileFired': {
          const projectile = this.world.projectiles.get(event.id);
          if (projectile) {
            this.spawnFx(Coords.colspaceToX(projectile.x, projectile.row), Coords.rowCenterY(projectile.row), 0xfff2a0, 'flash');
            // A shot spawns at x = col+0.5, so the firing defender's col is
            // Math.floor(projectile.x). A lilypad RIDER (passenger) is the shooter
            // when present; otherwise the cell occupant. Kick it into a fire-recoil.
            const fcol = Math.floor(projectile.x);
            const occ = this.world.grid.passengerAt(projectile.row, fcol) ?? this.world.grid.occupantAt(projectile.row, fcol);
            const def = occ === null ? undefined : this.world.defenders.get(occ);
            if (def) {
              this.entities.recoilDefender(def.id);
            }
          }
          break;
        }
        case 'enemyDied': {
          // Tally meta-coins for this kill (VIEW-side only — accumulate locally;
          // the single addCoins commit happens once in showBanner so nothing
          // persists per-frame). Scaled down from the enemy's pearl bounty.
          this.runCoins += coinYieldFor(event.bounty);
          // The enemy is already gone from world.enemies, so recover its colour
          // from the hit-time map (fallback to a neutral pale tone if it died the
          // same frame it spawned, with no prior hit). Bigger tinted burst + a
          // brief camera shake for weight.
          const defId = this.lastSeenDefId.get(event.id);
          this.lastSeenDefId.delete(event.id);
          this.dropFromMs.delete(event.id);
          const color = defId !== undefined ? enemyColor(defId) : 0xdfeaf2;
          this.spawnShards(
            Coords.colspaceToX(event.x, event.row),
            Coords.rowCenterY(event.row),
            color,
            7,
            52,
            360,
          );
          this.cameras.main.shake(80, 0.002);
          break;
        }
        case 'aoeBurst': {
          // View-only radial shock scaled by the event's colspace radius. The poof
          // (debris flecks) still plays; an expanding stroked ring crowns it, and the
          // camera shake grows with the blast so a small mine reads gentler than a
          // big lobber/explosive burst.
          const x = Coords.colspaceToX(event.x, event.row);
          const y = Coords.rowCenterY(event.row);
          const rPx = Math.max(TILE * 0.5, event.radius * TILE);
          this.spawnFx(x, y, 0xffd36b, 'poof');
          this.spawnRing(x, y, rPx, 0xffd36b);
          // Small mine (~radius 0.6) stays near today's 90/0.0035; a big blast
          // (radius ~1.3+) hits harder and longer, capped so it never screen-quakes.
          const blast = Phaser.Math.Clamp(event.radius / 1.5, 0.6, 1.8);
          this.cameras.main.shake(90 + 40 * blast, 0.0035 * blast);
          break;
        }
        case 'mowerTriggered': {
          // A lane's lawnmower fired (I5): the CORE has already wiped every enemy in
          // event.row and decremented world.mowersPerRow[row]; play is continuing.
          // VIEW response: consume this row's parked mower sprite and play a quick
          // L->R foam sweep + light shake for the last-ditch-save feel. No sim state.
          this.playMowerSweep(event.row);
          break;
        }
        default:
          break;
      }
    }
  }

  /**
   * View-only lawnmower sweep FX (I5/C2), played when a row's mowerTriggered event
   * drains. Consumes (destroys) the row's parked mower sprite, then races a bright
   * foam streak across the lane from the lighthouse edge (col 0) to the sea edge
   * (grid.cols), trailing a spray of foam shards, and gives the camera a light
   * shake. Purely cosmetic — the core already cleared the lane + spent the mower.
   */
  private playMowerSweep(row: number): void {
    // Consume the parked mower for this lane (if one was drawn). Cleared from the
    // array so a later re-draw / shutdown never double-frees it.
    const mower = this.mowerSprites[row];
    if (mower) {
      mower.destroy();
    }
    this.mowerSprites[row] = undefined;

    const scale = Coords.rowScale(row);
    const y = Coords.rowCenterY(row);
    const startX = Coords.colspaceToX(0, row); // lighthouse edge
    const endX = Coords.colspaceToX(this.world.grid.cols, row); // sea edge
    const FOAM = 0xeaf6ff;

    // The racing foam streak: a tall-ish slab that flies L->R across the lane,
    // stretching and fading as it goes, then self-destructs (no leaked objects).
    const streak = this.add
      .rectangle(startX, y, Math.round(TILE * 0.5 * scale), Math.round(TILE * 0.7 * scale), FOAM, 0.85)
      .setDepth(48);
    this.tweens.add({
      targets: streak,
      x: endX,
      scaleX: 2.4,
      alpha: 0,
      duration: 200,
      ease: 'Cubic.Out',
      onComplete: () => {
        streak.destroy();
      },
    });

    // A short trail of foam puffs dropped along the sweep path so it reads as a
    // fast wipe, not a single sliding box. Staggered start by lane fraction.
    const PUFFS = 5;
    for (let i = 0; i < PUFFS; i += 1) {
      const t = (i + 1) / (PUFFS + 1);
      const px = startX + (endX - startX) * t;
      const puff = this.add
        .rectangle(px, y, Math.round(TILE * 0.3 * scale), Math.round(TILE * 0.3 * scale), FOAM, 0.8)
        .setDepth(47);
      this.tweens.add({
        targets: puff,
        delay: Math.round(140 * t),
        y: y - TILE * 0.25 * scale,
        scaleX: 1.8,
        scaleY: 1.8,
        alpha: 0,
        duration: 260,
        ease: 'Quad.Out',
        onComplete: () => {
          puff.destroy();
        },
      });
    }

    // Light shake for the last-ditch save — gentler than a death/aoe burst.
    this.cameras.main.shake(120, 0.004);
  }

  /** Drop the sky-drop drop-in marker once its tween has elapsed (clock-based),
   *  so the map only holds enemies still actively descending. */
  private pruneDropAnims(): void {
    for (const [id, startMs] of this.dropFromMs) {
      if (this.world.clockMs - startMs >= DROP_ANIM_MS) {
        this.dropFromMs.delete(id);
      }
    }
  }

  /** Transient particle effects (muzzle flash, death poof). */
  private spawnFx(x: number, y: number, color: number, kind: 'flash' | 'poof'): void {
    if (kind === 'flash') {
      const f = this.add.rectangle(x, y, 24, 15, color, 0.95).setDepth(35);
      this.tweens.add({
        targets: f,
        scaleX: 2.2,
        scaleY: 2.2,
        alpha: 0,
        duration: 130,
        onComplete: () => {
          f.destroy();
        },
      });
      return;
    }
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI * 2 * i) / 6;
      const p = this.add.rectangle(x, y, 12, 12, color, 0.9).setDepth(45);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * 42,
        y: y + Math.sin(angle) * 42,
        alpha: 0,
        scaleX: 0.2,
        scaleY: 0.2,
        duration: 320,
        onComplete: () => {
          p.destroy();
        },
      });
    }
  }

  /**
   * Radial spray of small coloured shards — limb-spray on hit, death-burst on
   * kill. `count` rects fan out evenly by `angle = 2PI*i/count`, tween out by
   * `spread` px over `dur` ms while fading and shrinking to a 0.2 scale. Tinted
   * by enemy type so crab/scuttler/brute read distinctly.
   */
  private spawnShards(x: number, y: number, color: number, count: number, spread: number, dur: number): void {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count;
      const shard = this.add.rectangle(x, y, 10, 10, color, 0.92).setDepth(45);
      this.tweens.add({
        targets: shard,
        x: x + Math.cos(angle) * spread,
        y: y + Math.sin(angle) * spread,
        alpha: 0,
        scaleX: 0.2,
        scaleY: 0.2,
        duration: dur,
        onComplete: () => {
          shard.destroy();
        },
      });
    }
  }

  /**
   * A short-lived "blood" splat left on the ground at a hit. A flattened ellipse
   * (darkened enemy tint) that springs in, then grows + fades over ~520ms. Depth 6
   * keeps it above the board sand / foam (depth 0/5) but below the entities, so it
   * reads as spray on the ground that the enemy walks over rather than a sticker on
   * top of it. Self-destructs (no leaked GameObjects).
   */
  private spawnSplat(x: number, y: number, color: number): void {
    const splat = this.add.ellipse(x, y + 14, 18, 9, color, 0.65).setDepth(6);
    this.tweens.add({
      targets: splat,
      scaleX: 1.7,
      scaleY: 1.7,
      alpha: 0,
      duration: 520,
      ease: 'Quad.Out',
      onComplete: () => {
        splat.destroy();
      },
    });
  }

  /**
   * Expanding stroked shock ring for an aoeBurst. Starts as a tiny gold circle and
   * tweens its radius out to `maxRadius` while fading, then destroys itself (no
   * leaked GameObjects). Depth 46 crowns the poof/shards (depth 45). In Phaser 4
   * Arc.radius is a property whose setter rebuilds the geometry, so tweening it
   * grows the ring directly; if that ever regresses, the equivalent fallback is to
   * create the circle at `maxRadius` and tween `scale` 0.2 -> 1 instead.
   */
  private spawnRing(x: number, y: number, maxRadius: number, color: number): void {
    const ring = this.add.circle(x, y, 4, color, 0).setStrokeStyle(4, color, 0.9).setDepth(46);
    this.tweens.add({
      targets: ring,
      radius: maxRadius,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.Out',
      onComplete: () => {
        ring.destroy();
      },
    });
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.world.status !== 'playing') {
      // Game over: the results/defeat overlay's own buttons drive navigation, so
      // a stray board click does nothing (no accidental restart).
      return;
    }

    const px = pointer.worldX;
    const py = pointer.worldY;

    // Armed bomb takes priority: a BOARD click detonates one held bomb on that cell
    // (pure World command), then disarms (one click = one bomb). An OFF-BOARD click
    // is left alone — both scenes get every pointerdown, and the HUD bomb card lives
    // off-board, so consuming/disarming here would instantly cancel the arm the HUD
    // just set on that very click. The HUD owns arm/disarm via the card.
    if (isBombArmed()) {
      const cell = Coords.pixelToCell(px, py);
      if (cell === null) {
        return;
      }
      if (getBombs() > 0 && this.world.detonateBomb(cell.row, cell.col)) {
        useBomb();
      }
      setBombArmed(false);
      this.ghost.setVisible(false);
      return;
    }

    // Collect a pearl drop if one was clicked (they render above the board).
    for (const drop of this.world.pearlDrops.values()) {
      const dx = px - Coords.cellCenterX(drop.col, drop.row);
      const dy = py - Coords.cellCenterY(drop.row);
      if (dx * dx + dy * dy <= PEARL_HIT_RADIUS * PEARL_HIT_RADIUS) {
        this.world.collectPearl(drop.id);
        return;
      }
    }

    const cell = Coords.pixelToCell(px, py);
    if (!cell) {
      return;
    }
    const selected = getSelectedDefender();
    if (selected === null) {
      return;
    }
    const result = this.world.tryPlaceDefender(selected, cell.row, cell.col);
    if (!result.ok) {
      this.flashDenied(cell.row, cell.col);
    } else {
      // Hide the hover-ghost for this cell so the placed defender's pop isn't
      // doubled by a lingering translucent copy. The next POINTER_MOVE re-shows it.
      this.ghost.setVisible(false);
    }
  }

  /**
   * Hover preview (R6): tracks a translucent copy of the selected defender,
   * snapped to the hovered cell's lifted centre (the SAME centre EntityRenderer
   * and onPointerDown placement use, so the preview agrees with where it lands).
   * Hidden when the game's not playing, nothing's selected, or the pointer is
   * off-board. The ghost is RED-tinted when the cell can't take the defender and
   * un-tinted when it can, so the preview reads its own validity at a glance.
   */
  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.world.status !== 'playing') {
      this.ghost.setVisible(false);
      return;
    }
    // Armed bomb: show a bomb cursor on the hovered cell (deployable anywhere
    // on-board, so never tinted invalid).
    if (isBombArmed()) {
      const bombCell = Coords.pixelToCell(pointer.worldX, pointer.worldY);
      if (bombCell === null) {
        this.ghost.setVisible(false);
        return;
      }
      const bs = GHOST_SIZE * Coords.rowScale(bombCell.row);
      this.ghost.setTexture(TEX.bomb);
      this.ghost.setDisplaySize(bs, bs);
      this.ghost.setPosition(Coords.cellCenterX(bombCell.col, bombCell.row), Coords.cellCenterY(bombCell.row));
      this.ghost.clearTint();
      this.ghost.setVisible(true);
      return;
    }
    const selected = getSelectedDefender();
    if (selected === null) {
      this.ghost.setVisible(false);
      return;
    }
    const cell = Coords.pixelToCell(pointer.worldX, pointer.worldY);
    if (cell === null) {
      this.ghost.setVisible(false);
      return;
    }
    const gs = GHOST_SIZE * Coords.rowScale(cell.row);
    this.ghost.setTexture(defenderTexture(selected));
    this.ghost.setDisplaySize(gs, gs);
    this.ghost.setPosition(Coords.cellCenterX(cell.col, cell.row), Coords.cellCenterY(cell.row));
    // Invalid-cell feedback: tint red when this placement would be denied,
    // clear it when it would succeed. Mirrors tryPlaceDefender's checks.
    if (this.canPlaceSelected(selected, cell.row, cell.col)) {
      this.ghost.clearTint();
    } else {
      this.ghost.setTint(0xff3b30);
    }
    this.ghost.setVisible(true);
  }

  /**
   * VIEW-side mirror of World.tryPlaceDefender's validity gate (read-only — it
   * spends nothing and mutates no state): would placing `selected` at (row,col)
   * succeed right now? Checks, in the same spirit as the core:
   *  - the defender is offerable this run (in the deck subset, or the full
   *    roster when no deck is set) — paletteDefs is that exact set, and it also
   *    yields the cost without reaching into the core's private defs map;
   *  - the target cell exists and is unoccupied;
   *  - the bank can afford the cost.
   * Terrain is intentionally NOT gated here because the core doesn't gate on it
   * either (terrain only decides whether a placed defender starts active).
   */
  private canPlaceSelected(selected: string, row: number, col: number): boolean {
    const def = this.world.paletteDefs.find((d) => d.id === selected);
    if (!def) {
      return false;
    }
    // No cell (off-board) => denied. An occupied cell is denied UNLESS it holds a
    // riderless lilypad and we're placing a non-platform defender (which rides on
    // top). The click path (tryPlaceDefender) is authoritative either way; this just
    // keeps the hover-ghost's valid/invalid tint honest.
    const cell = this.world.grid.get(row, col);
    if (!cell) {
      return false;
    }
    if (cell.occupantId !== null) {
      const occ = this.world.defenders.get(cell.occupantId);
      const canRide = occ?.def.role === 'platform' && def.role !== 'platform' && cell.passengerId === null;
      if (!canRide) {
        return false;
      }
    }
    return this.world.economy.canAfford(def.cost);
  }

  private flashDenied(row: number, col: number): void {
    const flash = this.add
      .rectangle(
        Coords.cellCenterX(col, row),
        Coords.cellCenterY(row),
        Coords.cellWidth(row) - 2,
        Coords.cellHeight(row) - 2,
        0xff3b30,
        0.5,
      )
      .setDepth(50);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 220,
      onComplete: () => {
        flash.destroy();
      },
    });
  }

  private showBanner(won: boolean): void {
    this.bannerShown = true;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x04101a, 0.68).setDepth(1000);

    // ENDLESS quick-play modes score by storms survived (no stars/level-complete).
    if (this.world.endless) {
      this.showEndlessBanner(won, cx, cy);
      return;
    }

    if (won) {
      // Stars rate the clear (heuristic on pearls banked — refine later) and, on a
      // NUMERIC campaign level, persist to the account (quick-play doesn't count).
      const stars = this.computeStars();
      const isCampaign = typeof this.levelId === 'number';
      if (typeof this.levelId === 'number') {
        markCleared(this.levelId, stars);
      }
      // Commit meta-coins ONCE: the per-kill tally plus a star-scaled level-end
      // bonus. The bannerShown latch (set at the top of this method) guarantees a
      // single commit, so this never double-credits. addCoins persists the merged
      // progress blob, so ordering vs markCleared above is safe.
      const coinReward = this.runCoins + COIN_LEVEL_BASE + COIN_PER_STAR * stars;
      addCoins(coinReward);
      this.add
        .text(cx, cy - 116, 'LEVEL COMPLETE', {
          fontFamily: 'monospace',
          fontStyle: 'bold',
          fontSize: FONT.xl,
          color: COLORS.textPrimary,
        })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(1001);
      this.add
        .text(cx, cy - 48, '★'.repeat(stars) + '☆'.repeat(3 - stars), {
          fontFamily: 'monospace',
          fontSize: '72px',
          color: '#ffd76b',
        })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(1001);
      this.add
        .text(cx, cy + 12, `lighthouse held · ${String(stars)} star${stars === 1 ? '' : 's'}`, {
          fontFamily: 'monospace',
          fontSize: FONT.sm,
          color: COLORS.textDim,
        })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(1001);
      this.add
        .text(cx, cy + 40, `+${String(coinReward)} coins`, {
          fontFamily: 'monospace',
          fontSize: FONT.sm,
          color: COLORS.textDim,
        })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(1001);
      const buttons: readonly (readonly [string, () => void])[] = isCampaign
        ? [
            ['Map', () => { this.gotoScene('Campaign'); }],
            ['Replay', () => { this.restart(); }],
            ['Menu', () => { this.gotoScene('Menu'); }],
          ]
        : [
            ['Replay', () => { this.restart(); }],
            ['Menu', () => { this.gotoScene('Menu'); }],
          ];
      this.layoutButtons(cx, cy + 80, buttons);
    } else {
      // Loss: still credit the per-kill coins (no level-end bonus) so play is
      // never wasted. Single commit, guarded by the bannerShown latch above.
      addCoins(this.runCoins);
      this.add
        .text(cx, cy - 52, 'THE TIDE TOOK THE LIGHTHOUSE', {
          fontFamily: 'monospace',
          fontStyle: 'bold',
          fontSize: FONT.lg,
          color: COLORS.textWarn,
          align: 'center',
        })
        .setOrigin(0.5)
        .setResolution(2)
        .setDepth(1001);
      this.layoutButtons(cx, cy + 24, [
        ['Retry', () => { this.restart(); }],
        ['Menu', () => { this.gotoScene('Menu'); }],
      ]);
    }
  }

  /**
   * Endless-mode result: score by STORMS survived (not stars). Records a new best
   * for this mode and credits a DIMINISHING coin payout (not the per-kill tally, so
   * a long run can't be farmed). 'won' only fires if the whole gauntlet is cleared.
   */
  private showEndlessBanner(won: boolean, cx: number, cy: number): void {
    const storms = this.world.currentStorm;
    const mode = String(this.levelId);
    recordEndlessBest(mode, storms);
    const coins = coinsForStorms(storms);
    addCoins(coins);
    this.add
      .text(cx, cy - 100, won ? 'YOU WEATHERED EVERY STORM' : 'THE TIDE TOOK THE LIGHTHOUSE', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.lg,
        color: won ? COLORS.textPrimary : COLORS.textWarn,
        align: 'center',
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(1001);
    this.add
      .text(cx, cy - 34, `survived ${String(storms)} storm${storms === 1 ? '' : 's'}`, {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.xl,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(1001);
    this.add
      .text(cx, cy + 30, `+${String(coins)} coins · best ${String(getEndlessBest(mode))} storms`, {
        fontFamily: 'monospace',
        fontSize: FONT.sm,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(1001);
    this.layoutButtons(cx, cy + 76, [
      ['Replay', () => { this.restart(); }],
      ['Menu', () => { this.gotoScene('Menu'); }],
    ]);
  }

  /**
   * Star rating by LANE BREACHES — a clear, communicable rule: ★★★ flawless (nothing
   * reached the lighthouse), ★★ one breach, ★ cleared (2+ breaches). A breach spends
   * a lane's lawnmower, so breaches = the initial mowers (1/row) minus those left.
   * (All current levels start with 1 mower per row; if that ever changes, capture
   * the initial total instead of assuming grid.rows.)
   */
  private computeStars(): number {
    const initialMowers = this.world.grid.rows; // 1 per row at level start
    const remaining = this.world.mowersPerRow.reduce((sum, m) => sum + Math.max(0, m), 0);
    const breaches = Math.max(0, initialMowers - remaining);
    return breaches <= 0 ? 3 : breaches === 1 ? 2 : 1;
  }

  /** Lay a centred row of overlay buttons at (cx, y). */
  private layoutButtons(cx: number, y: number, defs: readonly (readonly [string, () => void])[]): void {
    const gap = 22;
    const btns = defs.map(([label, fn]) => this.makeOverlayButton(y, label, fn));
    const total = btns.reduce((sum, b) => sum + b.width, 0) + gap * (btns.length - 1);
    let x = cx - total / 2;
    for (const b of btns) {
      b.setX(x + b.width / 2);
      x += b.width + gap;
    }
  }

  private makeOverlayButton(y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const b = this.add
      .text(0, y, label, {
        fontFamily: 'monospace',
        fontSize: FONT.md,
        color: '#ffffff',
        backgroundColor: '#1c5a7a',
        padding: { left: 26, right: 26, top: 10, bottom: 10 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(1001)
      .setInteractive({ useHandCursor: true });
    b.on('pointerover', () => b.setBackgroundColor('#2f7ba3'));
    b.on('pointerout', () => b.setBackgroundColor('#1c5a7a'));
    b.on('pointerup', onClick);
    return b;
  }

  /** Tear down the Hud and jump to another scene (Map / Menu) from the overlay. */
  private gotoScene(key: 'Campaign' | 'Menu'): void {
    this.scene.stop('Hud');
    this.scene.start(key);
  }

  private restart(): void {
    this.scene.stop('Hud');
    this.scene.restart({ levelId: this.levelId, selectedDeck: this.selectedDeck });
  }

  /**
   * Toggle the player-driven pause (the HUD pause button). While paused the fixed-
   * step sim is frozen (see update's guard) and a small overlay offers Resume /
   * Restart / Exit. No-op once the game is over (the results overlay owns that).
   */
  togglePause(): void {
    if (this.world.status !== 'playing') {
      return;
    }
    this.manualPaused = !this.manualPaused;
    if (this.manualPaused) {
      this.buildPauseOverlay();
    } else {
      this.clearPauseOverlay();
      this.accMs = 0; // drop the paused span so nothing fast-forwards on resume
    }
  }

  private buildPauseOverlay(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const dim = this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x04101a, 0.6).setDepth(2000);
    const title = this.add
      .text(cx, cy - 70, 'PAUSED', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.xl,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(2001);
    this.pauseObjects.push(dim, title);
    const defs: readonly (readonly [string, () => void])[] = [
      ['Resume', () => { this.togglePause(); }],
      ['Restart', () => { this.restart(); }],
      ['Exit', () => { this.gotoScene('Menu'); }],
    ];
    const gap = 22;
    const btns = defs.map(([label, fn]) => this.makeOverlayButton(cy + 16, label, fn).setDepth(2001));
    const total = btns.reduce((sum, b) => sum + b.width, 0) + gap * (btns.length - 1);
    let x = cx - total / 2;
    for (const b of btns) {
      b.setX(x + b.width / 2);
      x += b.width + gap;
      this.pauseObjects.push(b);
    }
  }

  private clearPauseOverlay(): void {
    for (const o of this.pauseObjects) {
      o.destroy();
    }
    this.pauseObjects = [];
  }

  private onHidden(): void {
    this.paused = true;
  }

  private onVisible(): void {
    this.paused = false;
    this.accMs = 0; // discard the time spent hidden
  }

  private onShutdown(): void {
    // Global game-event listeners are not auto-cleaned with the scene — remove them.
    this.game.events.off(Phaser.Core.Events.HIDDEN, this.onHidden, this);
    this.game.events.off(Phaser.Core.Events.VISIBLE, this.onVisible, this);
    // Drop per-row mower references. Phaser destroys the scene's GameObjects on
    // shutdown, but a still-pending sweep tween could otherwise touch a freed
    // sprite via the array; clearing it keeps the next run's tally clean.
    this.mowerSprites = [];
  }

  private drawLighthouse(): void {
    const lampX = BOARD_X / 2;
    const baseY = Coords.boardBottomY();
    // Native ratio comes from the LIGHTHOUSE_W/H constants (single source of truth).
    // The full-height scale would be ~244px wide — too wide for the 192px strip — so
    // clamp width to 168px (safely inside the strip) and derive height to match.
    const aspect = LIGHTHOUSE_W / LIGHTHOUSE_H;
    const dispW = Math.min(Math.round(Coords.boardHeight() * 0.78 * aspect), 168);
    const dispH = Math.round(dispW / aspect);

    this.add.image(lampX, baseY, TEX.lighthouse).setOrigin(0.5, 1).setDisplaySize(dispW, dispH).setDepth(2);

    // Blinking lamp glow for a little ambient life — sits on the lamp room, which is
    // now in the top ~(22/92) of the taller art (rock fills the lower portion).
    const glowY = baseY - dispH + Math.round(dispH * 0.16);
    const glow = this.add
      .rectangle(lampX, glowY, Math.round(dispW * 0.42), Math.round(dispH * 0.08), COLORS.lighthouseLight, 0.5)
      .setDepth(2);
    this.tweens.add({
      targets: glow,
      alpha: 0.15,
      scale: 1.3,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });
  }

  /**
   * Reef accents across the LEFT shore so it reads as a rocky reef, not blank sand:
   * a coral clump + rock cluster flanking the lighthouse foot, plus rocks/coral
   * scattered up the (otherwise empty) upper-left shore — smaller toward the back
   * for depth. All sit at depth 3 (ABOVE the lighthouse rock at 2 / reef-bed at
   * -0.5), grounded via origin(0.5, 1), and LEFT of the board's diagonal left edge
   * at their y (verified against Coords.colX(0,y)), so none can affect placement.
   */
  private drawReef(): void {
    const baseY = Coords.boardBottomY();
    // Subtle per-type tint palettes so the repeated rock/coral textures vary in
    // hue/brightness instead of reading as one copy-pasted stamp.
    const ROCK_TINTS = [0xffffff, 0xdadada, 0xc2c2c2, 0xe6ddcf, 0xc4d2da] as const;
    const CORAL_TINTS = [0xffffff, 0xf3c9d9, 0xf4dcb4, 0xc6e9e1, 0xe6cdee] as const;
    // Place one accent with deterministic variation (mirror / slight tilt / aspect
    // jitter / tint) keyed off `seed`, grounded at (x,y) via origin(0.5,1).
    const place = (x: number, y: number, isRock: boolean, size: number, depth: number, seed: number): void => {
      const img = this.add
        .image(x, y, isRock ? TEX.reefRock : TEX.coral)
        .setOrigin(0.5, 1)
        .setDepth(depth);
      const aspect = 0.86 + hash01(seed, 1, 5) * 0.28; // non-square width so silhouettes differ
      img.setDisplaySize(Math.round(size * aspect), size);
      if (hash01(seed, 2, 9) < 0.5) {
        img.setFlipX(true);
      }
      img.setAngle((hash01(seed, 3, 17) - 0.5) * 14); // ±7° lean (pivots on the planted base)
      const tints = isRock ? ROCK_TINTS : CORAL_TINTS;
      img.setTint(tints[Math.floor(hash01(seed, 4, 23) * tints.length)] ?? 0xffffff);
    };

    // Reef nestled BEHIND the lighthouse (depth 1.5 < the tower's depth 2) so the
    // tower rises out of the reef — these peek around its sides. All x < 180 (the
    // lighthouse column), well left of the board.
    place(42, 548, true, 56, 1.5, 201);
    place(158, 568, false, 50, 1.5, 202);
    place(48, 620, true, 60, 1.5, 203);
    place(168, 602, true, 50, 1.5, 204);
    place(118, 470, false, 46, 1.5, 205);

    // Foot pair hugging the lighthouse base (in front).
    place(Math.round(BOARD_X * 0.22), baseY, false, 64, 3, 301);
    place(Math.round(BOARD_X * 0.8), baseY - 6, true, 56, 3, 302);

    // The parked mowers' footprints — carve the scatter out from under them so each
    // mower reads on clean sand instead of buried in coral (the mower itself draws
    // ABOVE the reef, but the clutter behind it muddied the silhouette). Same rects
    // drawMowers places at, so this tracks any mower-placement change automatically.
    const mowerRects = Array.from({ length: this.world.grid.rows }, (_, r) => this.mowerRect(r)).filter(
      (m): m is { x: number; y: number; w: number; h: number } => m !== null,
    );
    const MOWER_PAD = 10;

    // DENSE deterministic scatter (hash01, stable across runs) filling the rest of
    // the left shore. Per accent: clamp x LEFT of the board's diagonal edge
    // (Coords.colX(0,y) at its own y) and skip any that would sit on the lighthouse,
    // so however dense it gets, nothing can touch the board / placement.
    const PER_BAND = 5;
    const lhTop = baseY - 258; // lighthouse footprint: x in [12,180], y in [lhTop, baseY]
    let i = 0;
    for (let yy = 130; yy <= baseY - 16; yy += 46) {
      for (let k = 0; k < PER_BAND; k += 1) {
        i += 1;
        const y = Math.round(yy + (hash01(i, k, 7) - 0.5) * 28);
        const size = Math.round(38 + 20 * ((y - 130) / (baseY - 130)) + hash01(i, k, 13) * 10);
        const rightLimit = Coords.colX(0, y) - 8 - size / 2;
        const leftLimit = 24 + size / 2;
        if (rightLimit <= leftLimit) {
          continue;
        }
        const x = Math.round(leftLimit + (rightLimit - leftLimit) * ((k + 0.15 + 0.7 * hash01(i, k, 3)) / PER_BAND));
        if (x + size / 2 > 12 && x - size / 2 < 180 && y > lhTop) {
          continue; // would overlap the lighthouse
        }
        // Accent box (grounded origin(0.5,1)): x ± size/2 horizontally, [y-size, y]
        // vertically. Skip it if it collides (padded) with any parked mower's rect.
        const hitsMower = mowerRects.some(
          (m) =>
            x + size / 2 + MOWER_PAD > m.x - m.w / 2 &&
            x - size / 2 - MOWER_PAD < m.x + m.w / 2 &&
            y + MOWER_PAD > m.y - m.h / 2 &&
            y - size - MOWER_PAD < m.y + m.h / 2,
        );
        if (hitsMower) {
          continue; // keep the shore clear under the parked mowers
        }
        place(x, y, hash01(i, k, 11) < 0.5, size, 3, i * 31 + k);
      }
    }
  }

  /**
   * Park one static lawnmower per row just OUTSIDE the board's left edge at level
   * start (I5/C2) — in the lighthouse-strip margin, NOT inside col 0, so it never
   * looks like it occupies a placement cell. Each is row-scaled (Coords.rowScale) so
   * back rows read smaller/farther, mirroring EntityRenderer's per-row sizing, and
   * sits at the row centre y so it lines up with its lane. VIEW-only: rows are taken
   * from world.mowersPerRow purely to READ which lanes hold a mower — the core owns
   * that count; we never write it. A lane that starts mower-less (count 0, e.g. a
   * 'mowersPerRow:0' scenario) gets no sprite, so a breach there falls straight
   * through to the defeat banner. Stored by row in mowerSprites; consumed in
   * drainEvents on mowerTriggered. The mower texture is 28×20, so height is locked to
   * that aspect (no squash); col 0 is the lighthouse edge per the coords orientation
   * invariant, and the mower is offset half its width left of that edge.
   */
  /**
   * The centred screen rect a parked mower occupies for `row`, or null if that lane
   * holds no mower (mowersPerRow 0). The single source of truth for mower placement:
   * drawMowers uses it to position the sprite, drawReef uses it to carve the shore
   * scatter out from under it. Park point = half a mower-width + a small gap LEFT of
   * the row's lighthouse-edge boundary (colspaceToX(0,row)), so the right edge tucks
   * against the board edge while the body sits fully in the lighthouse-strip margin.
   */
  private mowerRect(row: number): { x: number; y: number; w: number; h: number } | null {
    if ((this.world.mowersPerRow[row] ?? 0) <= 0) {
      return null;
    }
    const scale = Coords.rowScale(row);
    const w = MOWER_BASE_W * scale;
    const gap = TILE * 0.06 * scale;
    return {
      x: Coords.colspaceToX(0, row) - w / 2 - gap,
      y: Coords.rowCenterY(row),
      w,
      h: w * (MOWER_H / MOWER_W), // 20/28 — lock the box so the mower isn't squashed
    };
  }

  private drawMowers(): void {
    for (let row = 0; row < this.world.grid.rows; row += 1) {
      const rect = this.mowerRect(row);
      if (!rect) {
        this.mowerSprites[row] = undefined;
        continue;
      }
      const img = this.add
        .image(rect.x, rect.y, TEX.mower)
        .setDisplaySize(rect.w, rect.h)
        .setDepth(9 + row); // above shadows (8+row); under the defender band (10+row)
      this.mowerSprites[row] = img;
    }
  }
}
