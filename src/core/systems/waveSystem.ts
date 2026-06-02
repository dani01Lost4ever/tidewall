import type { World } from '../World';

/**
 * Step (8): emit any spawn whose scheduled time has arrived. Runs LAST in the
 * tick so a freshly spawned enemy gets one grace step before it can move or be
 * hit — avoiding undefined same-tick projectile/enemy interactions. Spawns are
 * pre-sorted by atMs in the World constructor.
 */
export function runWave(world: World): void {
  const spawns = world.wave.spawns;
  while (world.waveIndex < spawns.length) {
    const spawn = spawns[world.waveIndex];
    if (spawn === undefined || spawn.atMs > world.clockMs) {
      break;
    }
    world.spawnEnemy(spawn.enemyId, spawn.row, spawn.skyDropCol);
    // Track the highest "storm" reached for the endless-mode counter/score (VIEW
    // only; no-op for fixed levels where spawn.storm is absent).
    if (spawn.storm !== undefined && spawn.storm > world.currentStorm) {
      world.currentStorm = spawn.storm;
    }
    world.waveIndex += 1;
  }
}
