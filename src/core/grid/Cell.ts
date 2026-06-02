import { CellModifier, Terrain, type EntityId } from '../types';

/**
 * A single board cell. `terrain` is FIRST-CLASS MUTABLE STATE: the TideSystem
 * is its sole writer each tick; every other system only reads it. `modifier`
 * sets the base behaviour (Tidal cells follow the waterline; Rock/Pool ignore it).
 */
export interface Cell {
  readonly row: number;
  readonly col: number;
  readonly modifier: CellModifier;
  terrain: Terrain;
  occupantId: EntityId | null;
  /**
   * Optional SECOND occupant riding a 'platform' occupant (lilypad). A land
   * defender placed onto a lilypad becomes the passenger; it functions regardless
   * of terrain (its Defender.onPlatform is set). null when the cell has no rider.
   */
  passengerId: EntityId | null;
}

export function createCell(row: number, col: number, modifier: CellModifier): Cell {
  return { row, col, modifier, terrain: Terrain.Dry, occupantId: null, passengerId: null };
}
