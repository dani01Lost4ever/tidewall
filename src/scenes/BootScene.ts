import Phaser from 'phaser';

/** Thin boot step. Scale/renderer are configured in main.ts; hand straight to Preload. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.scene.start('Preload');
  }
}
