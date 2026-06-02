import { EventBuffer } from './events';
import { IdAllocator } from './ids';
import { Pool } from './Pool';
import { Economy } from './economy/Economy';
import { Grid } from './grid/Grid';
import type { Cell } from './grid/Cell';
import { TideSystem } from './tide/TideSystem';
import { isActive, type EntityId, type PlaceResult } from './types';
import type { DefenderDef, EnemyDef, FusionRecipe, ScenarioContent, WaveDef } from './content';
import type { Defender } from './entities/Defender';
import { createEnemy, type Enemy } from './entities/Enemy';
import { createProjectile, type Projectile } from './entities/Projectile';
import { createPearlDrop, type PearlDrop } from './entities/PearlDrop';
import { runDefenders } from './systems/defenderSystems';
import { runEnemies } from './systems/enemySystem';
import { runProjectiles } from './systems/projectileSystem';
import { runWave } from './systems/waveSystem';
import { applyAoeDamage } from './systems/aoe';

export type GameStatus = 'playing' | 'won' | 'lost';

// One-use BOMB (deployed via detonateBomb — an out-of-step command, like
// collectPearl/tryPlaceDefender, so the fixed-step tick order + golden run are
// untouched). A 3x3-ish radial blast routed through applyAoeDamage (the single
// armor-aware AoE source), tuned to clear a cluster of basic enemies at once.
const BOMB_DAMAGE = 180;
const BOMB_LANE_RADIUS = 1; // splashes the row above + below
const BOMB_COL_RADIUS = 1; // and one column either side
const BOMB_FX_RADIUS = 1.5; // view-only aoeBurst ring size (colspace)

/**
 * The simulation. Built entirely from a ScenarioContent bundle (no module-level
 * state), so a fresh World is a clean restart and tests are isolated. Advances
 * in a FIXED timestep via step(dtMs); the view drives it with an accumulator.
 */
export class World {
  readonly grid: Grid;
  readonly tide: TideSystem;
  readonly economy: Economy;
  readonly events = new EventBuffer();

  readonly defenders = new Map<EntityId, Defender>();
  readonly enemies = new Map<EntityId, Enemy>();
  readonly projectiles = new Map<EntityId, Projectile>();
  readonly pearlDrops = new Map<EntityId, PearlDrop>();

  readonly wave: WaveDef;
  waveIndex = 0;

  /**
   * Endless (quick-play survival) flag — pure DATA from content.endless. The CORE
   * doesn't branch on it (the wave is just very long, so the normal "all spawned +
   * cleared" win is effectively unreachable); it's a marker the VIEW reads to show
   * the storm counter + a survival result instead of stars.
   */
  readonly endless: boolean;
  /** Highest wave/"storm" reached — set from each spawned SpawnEvent.storm. The
   *  VIEW shows it (STORM N) and scores an endless run by it. 0 for fixed levels. */
  currentStorm = 0;

  /**
   * Per-row lawnmower count. A breach (enemy reaching x<=0) on a row with a
   * mower left consumes one and wipes that lane instead of losing; only when a
   * row has 0 mowers does a breach end the game. Initialised from
   * content.mowersPerRow (a single count applied to every row), defaulting to 1.
   * Inline default (no config import) keeps src/core config-free + pure.
   */
  readonly mowersPerRow: number[];

  clockMs = 0;
  status: GameStatus = 'playing';

  private readonly ids = new IdAllocator();
  private readonly defenderDefs = new Map<string, DefenderDef>();
  private readonly enemyDefs = new Map<string, EnemyDef>();
  private readonly enemyPool = new Pool<Enemy>(createEnemy);
  private readonly projectilePool = new Pool<Projectile>(createProjectile);
  private readonly pearlPool = new Pool<PearlDrop>(createPearlDrop);
  private readonly pearlLifetimeMs: number;
  private prevWaterlineCol: number;
  private readonly deck: ReadonlySet<string> | null;
  private readonly orderedDefs: readonly DefenderDef[];
  // Fusion recipes (a+b -> result, order-independent). Empty => fusion disabled.
  private readonly fusions: readonly FusionRecipe[];

  constructor(content: ScenarioContent) {
    this.grid = new Grid(content.grid);
    // One lawnmower per row by default; a scenario may seed more via
    // content.mowersPerRow. `?? 1` keeps the core free of any config import.
    this.mowersPerRow = Array.from({ length: this.grid.rows }, () => content.mowersPerRow ?? 1);
    this.tide = new TideSystem(content.tide);
    this.economy = new Economy(content.startingPearls);
    this.pearlLifetimeMs = content.pearlLifetimeMs;

    for (const def of content.defenders) {
      this.defenderDefs.set(def.id, def);
    }
    this.orderedDefs = content.defenders;
    this.fusions = content.fusions ?? [];
    this.deck = content.deckDefenderIds ? new Set(content.deckDefenderIds) : null;
    for (const def of content.enemies) {
      this.enemyDefs.set(def.id, def);
    }

    this.endless = content.endless ?? false;
    this.wave = {
      id: content.wave.id,
      spawns: [...content.wave.spawns].sort((a, b) => a.atMs - b.atMs),
    };

    // Pre-size pools from deterministic upper bounds (no GC spikes mid-wave).
    this.enemyPool.preallocate(content.wave.spawns.length);
    this.projectilePool.preallocate(32);
    this.pearlPool.preallocate(16);

    // Establish terrain at t=0 so placement and tinting are correct before the first step.
    this.tide.apply(this.clockMs, this.grid, this.events);
    this.prevWaterlineCol = this.tide.waterlineColAt(this.clockMs);
  }

  /** Advance the simulation by exactly dtMs. Fixed tick order — see the plan. */
  step(dtMs: number): void {
    if (this.status !== 'playing') {
      return;
    }
    this.prevWaterlineCol = this.tide.waterlineColAt(this.clockMs);
    this.clockMs += dtMs;

    this.tide.apply(this.clockMs, this.grid, this.events); // (1) terrain + terrainChanged
    runDefenders(this, dtMs); // (2) recompute active + (3) produce / (4) snare / (5) shoot
    this.tickPearls(dtMs); // pearl-drop expiry
    runEnemies(this, dtMs); // (6) move / melee / lighthouse
    runProjectiles(this, dtMs); // (7) move + swept collision
    runWave(this); // (8) spawn (last)
    this.checkWin(); // (9)
  }

  // ---- Commands (from input) -------------------------------------------------

  tryPlaceDefender(defId: string, row: number, col: number): PlaceResult {
    if (this.status !== 'playing') {
      return { ok: false, reason: 'notPlaying' };
    }
    const def = this.defenderDefs.get(defId);
    if (!def) {
      return { ok: false, reason: 'unknownDefender' };
    }
    if (this.deck && !this.deck.has(defId)) {
      return { ok: false, reason: 'notInDeck' };
    }
    const cell = this.grid.get(row, col);
    if (!cell) {
      return { ok: false, reason: 'outOfBounds' };
    }
    if (cell.occupantId !== null) {
      // LILYPAD: dropping a non-platform defender onto a lilypad (platform occupant)
      // with no rider yet seats it as the cell's PASSENGER (rides on top, always
      // active). Otherwise fall through to FUSION (match a recipe) or reject as occupied.
      const occupant = this.defenders.get(cell.occupantId);
      if (occupant?.def.role === 'platform' && def.role !== 'platform' && cell.passengerId === null) {
        return this.tryPlacePassenger(cell, def, row, col);
      }
      return this.tryFuse(cell, def, row, col) ?? { ok: false, reason: 'occupied' };
    }
    if (!this.economy.canAfford(def.cost)) {
      return { ok: false, reason: 'insufficientPearls' };
    }

    this.economy.spend(def.cost);
    const id = this.ids.allocate();
    const defender: Defender = {
      id,
      def,
      row,
      col,
      hp: def.maxHp,
      active: isActive(def.habitat, cell.terrain),
      timerMs: 0,
      triggered: false,
      onPlatform: false,
    };
    this.defenders.set(id, defender);
    cell.occupantId = id;
    this.events.emit({ type: 'defenderPlaced', id });
    return { ok: true, id };
  }

  /**
   * Seat `def` as the rider on the lilypad occupying `cell` (caller has verified the
   * occupant is a 'platform' with no existing passenger and `def` is non-platform).
   * Spends the cost, creates the defender with onPlatform=true (always active), and
   * records it as cell.passengerId. Pure — Map/array ops + economy; no clock/rng.
   */
  private tryPlacePassenger(cell: Cell, def: DefenderDef, row: number, col: number): PlaceResult {
    if (!this.economy.canAfford(def.cost)) {
      return { ok: false, reason: 'insufficientPearls' };
    }
    this.economy.spend(def.cost);
    const id = this.ids.allocate();
    const defender: Defender = {
      id,
      def,
      row,
      col,
      hp: def.maxHp,
      active: true, // on the lilypad, off the water
      timerMs: 0,
      triggered: false,
      onPlatform: true,
    };
    this.defenders.set(id, defender);
    cell.passengerId = id;
    this.events.emit({ type: 'defenderPlaced', id });
    return { ok: true, id };
  }

  /**
   * Fuse the cell's occupant with the placed `def` when they match a recipe: spend
   * `def`'s cost, consume the occupant, and create the recipe's result defender at
   * the cell (fresh id), emitting defenderFused. Returns the PlaceResult on a match
   * (ok, or insufficientPearls), or null when no recipe matches (caller reports
   * 'occupied'). Pure — only Map/array ops + economy; no clock/rng.
   */
  private tryFuse(cell: Cell, def: DefenderDef, row: number, col: number): PlaceResult | null {
    if (cell.occupantId === null) {
      return null;
    }
    const occupant = this.defenders.get(cell.occupantId);
    if (!occupant) {
      return null;
    }
    const aId = occupant.def.id;
    const bId = def.id;
    const recipe = this.fusions.find((r) => (r.a === aId && r.b === bId) || (r.a === bId && r.b === aId));
    if (!recipe) {
      return null;
    }
    const resultDef = this.defenderDefs.get(recipe.result);
    if (!resultDef) {
      return null;
    }
    if (!this.economy.canAfford(def.cost)) {
      return { ok: false, reason: 'insufficientPearls' };
    }
    this.economy.spend(def.cost);
    // Consume the existing occupant (a plain object — not pooled). Its sprite is
    // released by the next reconcile since it's gone from this.defenders.
    this.defenders.delete(occupant.id);
    const id = this.ids.allocate();
    const fused: Defender = {
      id,
      def: resultDef,
      row,
      col,
      hp: resultDef.maxHp,
      active: isActive(resultDef.habitat, cell.terrain),
      timerMs: 0,
      triggered: false,
      onPlatform: false,
    };
    this.defenders.set(id, fused);
    cell.occupantId = id;
    this.events.emit({ type: 'defenderFused', id, row, col, fromA: aId, fromB: bId });
    return { ok: true, id };
  }

  collectPearl(id: EntityId): boolean {
    const drop = this.pearlDrops.get(id);
    if (!drop) {
      return false;
    }
    this.economy.add(drop.value);
    this.pearlDrops.delete(id);
    this.pearlPool.release(drop);
    this.events.emit({ type: 'pearlCollected', id, value: drop.value });
    return true;
  }

  /**
   * Detonate a one-use bomb on (row, col): a radial blast centred on the cell that
   * kills/credits via the shared applyAoeDamage and emits the existing aoeBurst so
   * the view renders the ring/poof/shake for free. An OUT-OF-STEP command (like
   * collectPearl/tryPlaceDefender) so determinism is unaffected. Returns false (no
   * effect) when the game is over or the cell is off-board; true on a valid blast.
   */
  detonateBomb(row: number, col: number): boolean {
    if (this.status !== 'playing') {
      return false;
    }
    if (this.grid.get(row, col) === undefined) {
      return false;
    }
    const centerX = col + 0.5;
    applyAoeDamage(this, row, centerX, BOMB_LANE_RADIUS, BOMB_COL_RADIUS, BOMB_DAMAGE);
    this.events.emit({ type: 'aoeBurst', row, x: centerX, radius: BOMB_FX_RADIUS });
    return true;
  }

  // ---- Spawns / removals (used by systems) -----------------------------------

  spawnEnemy(enemyId: string, row: number, skyDropCol?: number): void {
    const def = this.enemyDefs.get(enemyId);
    if (!def) {
      return;
    }
    const id = this.ids.allocate();
    const enemy = this.enemyPool.acquire();
    enemy.id = id;
    enemy.defId = def.id;
    enemy.row = row;
    // Default: emerge at the sea edge. A sky-drop spawn instead materialises at
    // skyDropCol (clamped defensively into [0, cols]) and marches from there —
    // pure data, no new system: movement only reads enemy.x.
    enemy.x = Math.max(0, Math.min(this.grid.cols, skyDropCol ?? this.grid.cols));
    enemy.hp = def.maxHp;
    enemy.maxHp = def.maxHp;
    enemy.speed = def.speed;
    enemy.attackDamage = def.attackDamage;
    enemy.attackIntervalMs = def.attackIntervalMs;
    enemy.bounty = def.bounty;
    enemy.attackTimerMs = 0;
    enemy.attackingId = null;
    enemy.slowRemainingMs = 0;
    enemy.slowMultiplier = 1;
    enemy.armor = def.armor ?? 0;
    enemy.aquatic = def.aquatic ?? false;
    enemy.isBoss = def.isBoss ?? false;
    enemy.flying = def.flying ?? false;
    enemy.jumpy = def.jumpy ?? false;
    enemy.hasJumped = false;
    this.enemies.set(id, enemy);
    this.events.emit({ type: 'enemySpawned', id });
  }

  spawnProjectile(
    row: number,
    x: number,
    speed: number,
    damage: number,
    opts?: {
      aoeRadius?: number;
      aoeLaneRadius?: number;
      aoeDamage?: number;
      targetX?: number;
      ignoreBlockers?: boolean;
      hitsGround?: boolean;
      hitsAir?: boolean;
    },
  ): void {
    const id = this.ids.allocate();
    const projectile = this.projectilePool.acquire();
    projectile.id = id;
    projectile.row = row;
    projectile.x = x;
    projectile.speed = speed;
    projectile.damage = damage;
    // Reset every pooled AoE/lobber field on each acquire so no stale value
    // leaks from a recycled projectile (0/false = today's single-target shot).
    projectile.aoeRadius = opts?.aoeRadius ?? 0;
    projectile.aoeLaneRadius = opts?.aoeLaneRadius ?? 0;
    projectile.aoeDamage = opts?.aoeDamage ?? 0;
    projectile.targetX = opts?.targetX ?? 0;
    projectile.ignoreBlockers = opts?.ignoreBlockers ?? false;
    // Ground-only by default (today's shots): a plain projectile passes under fliers.
    projectile.hitsGround = opts?.hitsGround ?? true;
    projectile.hitsAir = opts?.hitsAir ?? false;
    this.projectiles.set(id, projectile);
    this.events.emit({ type: 'projectileFired', id });
  }

  spawnPearl(row: number, col: number, value: number): void {
    const id = this.ids.allocate();
    const drop = this.pearlPool.acquire();
    drop.id = id;
    drop.row = row;
    drop.col = col;
    drop.value = value;
    drop.lifetimeMs = this.pearlLifetimeMs;
    this.pearlDrops.set(id, drop);
    this.events.emit({ type: 'pearlSpawned', id });
  }

  killEnemy(enemy: Enemy): void {
    if (!this.enemies.delete(enemy.id)) {
      return;
    }
    this.economy.add(enemy.bounty);
    const { row, x } = enemy;
    this.enemyPool.release(enemy);
    this.events.emit({ type: 'enemyDied', id: enemy.id, bounty: enemy.bounty, row, x });
  }

  /**
   * Fire a lawnmower on `row`: recycle EVERY enemy in that lane (no bounty — a
   * mower wipe is NOT a kill, so no economy.add and no enemyDied), decrement the
   * row's mower count, and emit a view-only mowerTriggered. enemyPool is private,
   * so this must be a World method (enemySystem invokes it on a breach).
   *
   * Collect-then-remove (mirrors applyAoeDamage): ids are gathered first, THEN
   * deleted — never mutating a Map mid-iteration. The single caller (runEnemies)
   * `return`s immediately after, so its enemies.values() iterator is never
   * advanced past the mutation. Pure: only Map/array/integer ops.
   */
  triggerMower(row: number): void {
    if (this.status !== 'playing') {
      return;
    }
    const ids: EntityId[] = [];
    for (const e of this.enemies.values()) {
      if (e.row === row) {
        ids.push(e.id);
      }
    }
    for (const id of ids) {
      const e = this.enemies.get(id);
      if (e) {
        this.enemies.delete(id);
        this.enemyPool.release(e);
      }
    }
    this.mowersPerRow[row] = (this.mowersPerRow[row] ?? 0) - 1;
    this.events.emit({ type: 'mowerTriggered', row });
  }

  recycleProjectile(projectile: Projectile): void {
    if (!this.projectiles.delete(projectile.id)) {
      return;
    }
    this.projectilePool.release(projectile);
    this.events.emit({ type: 'projectileRecycled', id: projectile.id });
  }

  removeDefender(defender: Defender): void {
    if (!this.defenders.delete(defender.id)) {
      return;
    }
    const cell = this.grid.get(defender.row, defender.col);
    if (cell) {
      if (cell.passengerId === defender.id) {
        // A lilypad rider died — clear the passenger slot; the platform survives.
        cell.passengerId = null;
      } else if (cell.occupantId === defender.id) {
        cell.occupantId = null;
        // If the dead occupant was a lilypad carrying a rider, the rider falls with
        // it (cell fully clears). Normally the enemy eats the rider first, so this is
        // a safety path (e.g. a future AoE that hits the platform directly).
        if (cell.passengerId !== null) {
          const riderId = cell.passengerId;
          cell.passengerId = null;
          this.defenders.delete(riderId);
          this.events.emit({ type: 'defenderDied', id: riderId, row: defender.row, col: defender.col });
        }
      }
    }
    this.events.emit({
      type: 'defenderDied',
      id: defender.id,
      row: defender.row,
      col: defender.col,
    });
  }

  loseGame(): void {
    if (this.status !== 'playing') {
      return;
    }
    this.status = 'lost';
    this.events.emit({ type: 'gameOver', won: false });
  }

  // ---- Read models for the view ----------------------------------------------

  /**
   * The defenders the palette should offer this run: the deck subset in config
   * authoring order, or the FULL roster when no deck is set. Pure (Set + filter).
   */
  get paletteDefs(): readonly DefenderDef[] {
    const deck = this.deck;
    return deck ? this.orderedDefs.filter((d) => deck.has(d.id)) : this.orderedDefs;
  }

  get waterlineCol(): number {
    return this.tide.waterlineColAt(this.clockMs);
  }

  /** The waterline moves inland (decreasing col) as the tide rises. */
  get tideRising(): boolean {
    return this.waterlineCol < this.prevWaterlineCol;
  }

  get waveTotal(): number {
    return this.wave.spawns.length;
  }

  /** Enemies still to spawn plus those currently alive. */
  get enemiesLeft(): number {
    return this.wave.spawns.length - this.waveIndex + this.enemies.size;
  }

  /**
   * Scheduled time of the next pending spawn, or null once the last has fired.
   * Pure: spawns are pre-sorted in the constructor and waveIndex advances in
   * runWave, so this is simply the head of the remaining queue. Reads no clock
   * or randomness — the VIEW compares it against clockMs to render a countdown.
   */
  get nextSpawnMs(): number | null {
    const s = this.wave.spawns[this.waveIndex];
    return s ? s.atMs : null;
  }

  // ---- Private ---------------------------------------------------------------

  private tickPearls(dtMs: number): void {
    for (const drop of this.pearlDrops.values()) {
      drop.lifetimeMs -= dtMs;
      if (drop.lifetimeMs <= 0) {
        this.pearlDrops.delete(drop.id);
        this.pearlPool.release(drop);
        this.events.emit({ type: 'pearlExpired', id: drop.id });
      }
    }
  }

  private checkWin(): void {
    if (this.status !== 'playing') {
      return;
    }
    if (this.waveIndex >= this.wave.spawns.length && this.enemies.size === 0) {
      this.status = 'won';
      this.events.emit({ type: 'gameOver', won: true });
    }
  }
}
