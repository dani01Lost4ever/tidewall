import { describe, expect, it } from 'vitest';
import { pickEnemyTexture } from './EntityRenderer';
import { TEX } from '../sprites';

/**
 * Headless coverage for the EXPORTED pure helper pickEnemyTexture (no Phaser
 * scene needed — it only consults the ENEMY_DAMAGE_TEX/ENEMY_TEX lookups). The
 * real guard for the baked sprites + anims is `npm run build`; this just locks
 * in the hp-ratio -> texture-key mapping for the new enemies.
 */
describe('pickEnemyTexture', () => {
  it('returns base art above the MID threshold', () => {
    expect(pickEnemyTexture('tortoise', 0.9)).toBe(TEX.tortoise);
    expect(pickEnemyTexture('crab', 1)).toBe(TEX.crab);
  });

  it('returns the _MID frame in the 33-66% band', () => {
    expect(pickEnemyTexture('tortoise', 0.5)).toBe(TEX.tortoiseMid);
  });

  it('returns the _HEAVY frame below 33%', () => {
    expect(pickEnemyTexture('tortoise', 0.2)).toBe(TEX.tortoiseHeavy);
    expect(pickEnemyTexture('boss', 0.2)).toBe(TEX.bossHeavy);
  });

  it('falls back to base art for enemies with no damage frames', () => {
    // gull/swarm are intentionally absent from ENEMY_DAMAGE_TEX, so even at low
    // hp they render their base texture.
    expect(pickEnemyTexture('gull', 0.1)).toBe(TEX.gull);
    expect(pickEnemyTexture('swarm', 0.05)).toBe(TEX.swarm);
  });

  it('falls back to the crab base texture for unknown defIds', () => {
    expect(pickEnemyTexture('nope', 0.1)).toBe(TEX.crab);
  });
});
