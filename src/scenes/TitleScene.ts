import Phaser from 'phaser';
import { FONT, GAME_HEIGHT, GAME_WIDTH, TILE } from '../config/game';
import { COLORS } from '../view/palette';
import { TEX } from '../view/sprites';
import { LIGHTHOUSE_H, LIGHTHOUSE_W } from '../view/procedural';
import { fetchProgress, isAuthed } from '../net/api';
import { hydrateProgress } from '../ui/campaignProgress';
import { hydrateEconomy } from '../ui/economyStore';
import { hydrateBeach } from '../ui/beachStore';
import { hydrateEndless } from '../ui/endlessStore';

/**
 * Splash / title screen. Runs AFTER PreloadScene, so every texture and animation
 * it uses (TEX.water / TEX.foam / TEX.foamB / TEX.lighthouse / TEX.crab and the
 * 'crab-walk' anim) is ALREADY baked — this scene bakes NOTHING new.
 *
 * It composites a small LIVE diorama in the lower third (scrolling tide, a
 * shimmering foam waterline, the blinking lighthouse lamp, and a crab scuttling
 * across) purely as VIEW chrome. There is no World here, so the few bits of
 * ambient motion are re-implemented locally with the SAME magic numbers as
 * AmbientRenderer / GameScene.drawLighthouse rather than importing those
 * World-coupled renderers. A single click (or key) advances to the Menu; all
 * tweens repeat:-1 and are scene-owned, so scene.start('Menu') tears them down.
 */
export class TitleScene extends Phaser.Scene {
  /** The scrolling tide surface (low depth). */
  private water!: Phaser.GameObjects.TileSprite;
  /** The foam waterline above the water (frame-swapped for a shimmer). */
  private foam!: Phaser.GameObjects.TileSprite;
  /** Which foam frame is showing (0 = TEX.foam, 1 = TEX.foamB). */
  private foamFrame = 0;
  /** Wall-time accumulator (ms) driving the local foam frame swap. */
  private foamAccMs = 0;

  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);

    const cx = GAME_WIDTH / 2;

    // --- Title + tagline + click-to-begin prompt -----------------------------
    this.add
      .text(cx, Math.round(GAME_HEIGHT * 0.3), 'TIDEWALL', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        fontSize: FONT.title,
        color: COLORS.textPrimary,
      })
      .setOrigin(0.5)
      .setResolution(2);

    // Tagline — REUSE the exact string MenuScene shows today.
    this.add
      .text(cx, Math.round(GAME_HEIGHT * 0.3) + 70, 'defend the lighthouse · mind the tide', {
        fontFamily: 'monospace',
        fontSize: FONT.md,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2);

    // "click to begin" low-centre with a perpetual yoyo alpha pulse. Depth high
    // so it reads clearly over the diorama water.
    const prompt = this.add
      .text(cx, GAME_HEIGHT - 90, 'click to begin', {
        fontFamily: 'monospace',
        fontSize: FONT.md,
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(40);
    this.tweens.add({
      targets: prompt,
      alpha: 0.35,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });

    // --- Live diorama (lower third) ------------------------------------------
    // A self-contained band anchored to the lower third of the screen (NOT the
    // board — there is no board here). The lighthouse stands on the ground line
    // and the tide laps at its foot.
    const bandH = 240;
    const groundY = GAME_HEIGHT - 152; // baseline: lighthouse foot + crab walk line
    const bandTop = groundY - bandH;

    // (a) WATER — one continuous scrolling tide surface across the lower band,
    // at low depth so everything else composites over it. Scrolled in update()
    // with the SAME deltas as AmbientRenderer (0.35 x, 0.14 y per t=delta/16).
    const waterTop = bandTop + Math.round(bandH * 0.45);
    const waterH = GAME_HEIGHT - waterTop;
    this.water = this.add
      .tileSprite(cx, waterTop + waterH / 2, GAME_WIDTH, waterH, TEX.water)
      .setDepth(0);

    // (b) FOAM waterline riding the top of the water, scrolled (0.6 y per t) and
    // frame-swapped on a LOCAL wall-time accumulator (~every 500ms). Title is
    // pure VIEW chrome (never asserted by tests; the wall-clock lint is
    // src/core-scoped), so wall-time here is fine.
    this.foam = this.add
      .tileSprite(cx, waterTop, GAME_WIDTH, Math.round(TILE / 5), TEX.foam)
      .setDepth(2)
      .setAlpha(0.85);

    // (c) LIGHTHOUSE + LAMP GLOW. Sized by copying GameScene.drawLighthouse's
    // dispW/dispH clamp (aspect = LIGHTHOUSE_W/LIGHTHOUSE_H; dispW capped at 168),
    // but driven off the local band height instead of the board height.
    const lampX = Math.round(GAME_WIDTH * 0.2);
    const aspect = LIGHTHOUSE_W / LIGHTHOUSE_H;
    const dispW = Math.min(Math.round(bandH * 0.78 * aspect), 168);
    const dispH = Math.round(dispW / aspect);
    this.add
      .image(lampX, groundY, TEX.lighthouse)
      .setOrigin(0.5, 1)
      .setDisplaySize(dispW, dispH)
      .setDepth(3);

    // IDENTICAL blinking lamp glow (rect + tween) as GameScene.drawLighthouse.
    const glowY = groundY - dispH + Math.round(dispH * 0.16);
    const glow = this.add
      .rectangle(lampX, glowY, Math.round(dispW * 0.42), Math.round(dispH * 0.08), COLORS.lighthouseLight, 0.5)
      .setDepth(3);
    this.tweens.add({
      targets: glow,
      alpha: 0.15,
      scale: 1.3,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });

    // (d) CRAB(S) — scuttle across the shore using the already-baked 'crab-walk'
    // anim. A linear tween sweeps x from the right edge toward the lighthouse,
    // looping (onRepeat resets x). A second crab is offset in time/position for
    // a little more life. Depth above water + foam.
    this.spawnCrab(groundY, GAME_WIDTH + 40, lampX + 60, 7000, 0);
    this.spawnCrab(groundY - 18, GAME_WIDTH + 220, lampX + 130, 8200, 1400);

    // --- Advance --------------------------------------------------------------
    // A full-screen invisible interactive zone: a click anywhere starts Menu.
    this.add
      .zone(cx, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT)
      .setInteractive()
      .on('pointerup', () => {
        this.advance();
      });
    // Keyboard fallback — any key also advances.
    this.input.keyboard?.once('keydown', () => {
      this.advance();
    });
  }

  /** Signed in -> hydrate saved progress and enter the menu; signed out -> Login. */
  private advance(): void {
    if (!isAuthed()) {
      this.scene.start('Login');
      return;
    }
    void (async (): Promise<void> => {
      const data = await fetchProgress();
      hydrateProgress(data);
      hydrateEconomy(data);
      hydrateBeach(data);
      hydrateEndless(data);
      this.scene.start('Menu');
    })();
  }

  update(_t: number, delta: number): void {
    const t = delta / 16;
    // Tide: shoreward ripple + drift (AmbientRenderer L81-82 magic numbers).
    this.water.tilePositionX -= 0.35 * t;
    this.water.tilePositionY += 0.14 * t;
    // Foam glides at the waterline (AmbientRenderer L87).
    this.foam.tilePositionY += 0.6 * t;

    // Shimmer the foam by swapping the two baked crest frames ~every 500ms on a
    // LOCAL wall-time accumulator (no World clock to key off here).
    this.foamAccMs += delta;
    const frame = Math.floor(this.foamAccMs / 500) % 2;
    if (frame !== this.foamFrame) {
      this.foamFrame = frame;
      this.foam.setTexture(frame === 0 ? TEX.foam : TEX.foamB);
    }
  }

  /**
   * Spawn one crab that walks from `startX` toward `endX` along `y`, then loops
   * (onRepeat snaps back to `startX`). The tween is scene-owned and repeat:-1, so
   * it is torn down with the scene on advance. `delayMs` staggers a second crab.
   */
  private spawnCrab(y: number, startX: number, endX: number, durationMs: number, delayMs: number): void {
    const crab = this.add
      .sprite(startX, y, TEX.crab)
      .setOrigin(0.5, 1)
      .setDepth(5);
    crab.setDisplaySize(64, 64);
    crab.play('crab-walk');
    this.tweens.add({
      targets: crab,
      x: endX,
      duration: durationMs,
      delay: delayMs,
      ease: 'Linear',
      repeat: -1,
      onRepeat: () => {
        crab.x = startX;
      },
    });
  }
}
