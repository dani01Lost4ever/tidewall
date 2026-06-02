import type { FusionRecipe } from '../core/content';

/**
 * Fusion recipes (DATA). Placing one defender onto a cell that already holds the
 * partner fuses them into the `result` (order-independent). Injected into the World
 * via buildScenario -> ScenarioContent.fusions, so the core never imports config.
 *
 * Slice recipes are same-kind stacks (two of a defender -> its greater form); every
 * `result` id must exist in config/defenders.ts (twinharpoon / tidaloyster).
 */
export const fusionRecipes: readonly FusionRecipe[] = [
  { a: 'harpooner', b: 'harpooner', result: 'twinharpoon' },
  { a: 'oyster', b: 'oyster', result: 'tidaloyster' },
];
