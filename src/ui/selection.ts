/**
 * Shared UI selection state (which defender the palette has selected). This is
 * ephemeral INPUT state, not simulation state — deliberately a tiny module-level
 * store shared between HudScene (writer) and GameScene (reader), kept out of the
 * World so domain state has exactly one home.
 */
let selectedDefenderId: string | null = null;

export function getSelectedDefender(): string | null {
  return selectedDefenderId;
}

export function setSelectedDefender(id: string | null): void {
  selectedDefenderId = id;
}
