import type { WaveDef } from '../core/content';

// Rows are 0..4 (5 lanes). Early spawns are sparse so the player can build an
// economy; later spawns press multiple lanes. Survive them all to win.
export const wave: WaveDef = {
  id: 'wave-1',
  spawns: [
    { atMs: 6_000, enemyId: 'crab', row: 2 },
    { atMs: 16_000, enemyId: 'crab', row: 0 },
    { atMs: 24_000, enemyId: 'crab', row: 4 },
    { atMs: 32_000, enemyId: 'crab', row: 1 },
    { atMs: 40_000, enemyId: 'crab', row: 3 },
    { atMs: 48_000, enemyId: 'crab', row: 2 },
    { atMs: 54_000, enemyId: 'crab', row: 0 },
    { atMs: 55_000, enemyId: 'crab', row: 4 },
    { atMs: 62_000, enemyId: 'crab', row: 1 },
    { atMs: 63_000, enemyId: 'crab', row: 3 },
    { atMs: 70_000, enemyId: 'crab', row: 2 },
  ],
};
