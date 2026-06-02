/**
 * Core shared types for the Tidewall simulation.
 *
 * BOARD ORIENTATION INVARIANT (mirrored in view/coords.ts):
 *   - col 0 is the lighthouse side (LEFT); increasing col is seaward (RIGHT).
 *   - Enemies spawn at high col (the sea) and march toward col 0 (the lighthouse).
 *   - Projectiles travel +x (seaward) to meet incoming enemies.
 *   - The tide floods descending from the sea: the highest columns flood first.
 */

export enum Terrain {
  Dry,
  Flooded,
}

export enum Habitat {
  Land,
  Water,
  Amphibious,
}

/** Base tide behaviour of a cell. Tidal cells follow the waterline; the others ignore it. */
export enum CellModifier {
  Tidal,
  Rock, // always Dry
  Pool, // always Flooded
}

/** Branded number so entity ids can't be mixed up with rows, cols, or other counts. */
export type EntityId = number & { readonly __brand: 'EntityId' };

export type PlaceFailure =
  | 'notPlaying'
  | 'outOfBounds'
  | 'occupied'
  | 'insufficientPearls'
  | 'unknownDefender'
  | 'notInDeck';

export type PlaceResult =
  | { readonly ok: true; readonly id: EntityId }
  | { readonly ok: false; readonly reason: PlaceFailure };

/** A defender functions only when its habitat matches the cell's current terrain. */
export function isActive(habitat: Habitat, terrain: Terrain): boolean {
  switch (habitat) {
    case Habitat.Land:
      return terrain === Terrain.Dry;
    case Habitat.Water:
      return terrain === Terrain.Flooded;
    case Habitat.Amphibious:
      return true;
    default:
      return assertNever(habitat);
  }
}

/** Compile-time exhaustiveness guard for switches over unions/enums. */
export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}
