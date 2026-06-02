import { describe, expect, it } from 'vitest';
import { Habitat, Terrain, isActive } from './types';

describe('isActive (habitat × terrain truth table)', () => {
  it('Land works only on Dry', () => {
    expect(isActive(Habitat.Land, Terrain.Dry)).toBe(true);
    expect(isActive(Habitat.Land, Terrain.Flooded)).toBe(false);
  });

  it('Water works only on Flooded', () => {
    expect(isActive(Habitat.Water, Terrain.Dry)).toBe(false);
    expect(isActive(Habitat.Water, Terrain.Flooded)).toBe(true);
  });

  it('Amphibious works on both', () => {
    expect(isActive(Habitat.Amphibious, Terrain.Dry)).toBe(true);
    expect(isActive(Habitat.Amphibious, Terrain.Flooded)).toBe(true);
  });
});
