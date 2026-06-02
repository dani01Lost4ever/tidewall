/**
 * In-level "armed item" state — currently just the one-use BOMB. A tiny VIEW-layer
 * flag (mirrors ui/selection.ts): while armed, the next board click DEPLOYS a bomb
 * (GameScene.onPointerDown) instead of placing a defender, and the hover ghost
 * shows the bomb. Never simulation state; reset per run by GameScene.
 */
let bombArmed = false;

export function isBombArmed(): boolean {
  return bombArmed;
}

export function setBombArmed(armed: boolean): void {
  bombArmed = armed;
}
