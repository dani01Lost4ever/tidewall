import Phaser from 'phaser';
import { TEX, bakeAll } from '../view/sprites';

/**
 * Bakes the hand-authored pixel-art sprites and procedural tiles into textures,
 * and registers sprite-sheet animations. (No external asset files yet.)
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  create(): void {
    // Bakes every texture, including the two foam crest frames TEX.foam/TEX.foamB.
    // The waterline foam shimmer is a manual setTexture swap in AmbientRenderer
    // (deterministic, clock-keyed), so it needs no Phaser animation here.
    bakeAll(this);

    if (!this.anims.exists('crab-walk')) {
      this.anims.create({
        key: 'crab-walk',
        // neutral -> wide -> neutral bob: a snappier 3-step scuttle. Key stays
        // 'crab-walk' so EntityRenderer needs no change.
        frames: [{ key: TEX.crab }, { key: TEX.crabC }, { key: TEX.crabB }, { key: TEX.crabC }],
        frameRate: 4,
        repeat: -1,
      });
    }

    if (!this.anims.exists('scuttler-walk')) {
      this.anims.create({
        key: 'scuttler-walk',
        // Same neutral -> wide -> neutral 3-frame cadence as the crab.
        frames: [
          { key: TEX.scuttler },
          { key: TEX.scuttlerC },
          { key: TEX.scuttlerB },
          { key: TEX.scuttlerC },
        ],
        frameRate: 4,
        repeat: -1,
      });
    }

    if (!this.anims.exists('brute-walk')) {
      this.anims.create({
        key: 'brute-walk',
        // Slower frameRate (3) so the heavy brute reads as a ponderous trudge.
        frames: [{ key: TEX.brute }, { key: TEX.bruteC }, { key: TEX.bruteB }, { key: TEX.bruteC }],
        frameRate: 3,
        repeat: -1,
      });
    }

    if (!this.anims.exists('tortoise-walk')) {
      this.anims.create({
        key: 'tortoise-walk',
        // Same neutral -> wide -> neutral 3-step cadence as the crab.
        frames: [
          { key: TEX.tortoise },
          { key: TEX.tortoiseC },
          { key: TEX.tortoiseB },
          { key: TEX.tortoiseC },
        ],
        frameRate: 4,
        repeat: -1,
      });
    }

    if (!this.anims.exists('diver-walk')) {
      this.anims.create({
        key: 'diver-walk',
        // neutral -> wide fin kick -> neutral, mirroring the crab cadence.
        frames: [{ key: TEX.diver }, { key: TEX.diverC }, { key: TEX.diverB }, { key: TEX.diverC }],
        frameRate: 4,
        repeat: -1,
      });
    }

    if (!this.anims.exists('boss-walk')) {
      this.anims.create({
        key: 'boss-walk',
        // Slower frameRate (3) so the hulking boss reads as a ponderous stomp.
        frames: [{ key: TEX.boss }, { key: TEX.bossC }, { key: TEX.bossB }, { key: TEX.bossC }],
        frameRate: 3,
        repeat: -1,
      });
    }

    if (!this.anims.exists('gull-fly')) {
      this.anims.create({
        key: 'gull-fly',
        // Wing flap: level -> up -> level (the GULL_C downstroke pose is part of
        // the silhouette set but the 3-pose cycle reads cleanest as base/B/base).
        frames: [{ key: TEX.gull }, { key: TEX.gullB }, { key: TEX.gull }],
        frameRate: 6,
        repeat: -1,
      });
    }

    if (!this.anims.exists('swarm-walk')) {
      this.anims.create({
        key: 'swarm-walk',
        // Fast 2-frame skitter for the tiny darting swarm.
        frames: [{ key: TEX.swarm }, { key: TEX.swarmB }],
        frameRate: 8,
        repeat: -1,
      });
    }

    this.scene.start('Title');
  }
}
