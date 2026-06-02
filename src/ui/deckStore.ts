/**
 * Session-only deck persistence — a tiny VIEW-layer module-level store that
 * MIRRORS ui/selection.ts and ui/campaignProgress.ts. It remembers the LAST
 * CONFIRMED deck for a given context so the player's chosen loadout is reused
 * automatically on the next round and only changes when they edit it.
 *
 * This is ephemeral VIEW state, NOT simulation state, so it lives here and NEVER
 * in src/core (core stays pure: no Phaser/DOM, no wall clock, no nondeterminism).
 * The store imports config/levels for the unlock roster and the LevelId type from
 * config/scenario — a config import from the VIEW layer is allowed; only
 * src/core is purity-locked (the ESLint core-purity guard is scoped to
 * src/core/**, so this src/ui module is outside it). Saved decks reset on reload,
 * matching campaignProgress semantics; a later pass could back them with
 * window.localStorage — but only ever from the VIEW layer, never from core.
 *
 * This module is intentionally standalone: B11/B12 wire it into DeckSelectScene
 * (save on confirm) and the level-launch path (reuse + a 'change deck'
 * affordance). No test asserts it directly.
 */

import { unlockedDefenders } from '../config/levels';
import type { LevelId } from '../config/scenario';

/**
 * Maps a context KEY -> the last confirmed deck for that context. Module-level so
 * it is shared across scenes for the whole session and reset on reload (a fresh
 * module instance), exactly like campaignProgress's high-water mark.
 */
const savedDecks = new Map<string, readonly string[]>();

/**
 * The persistence KEY for a level.
 *
 * Quick-play levels are hand-authored, so each keys by its own id
 * ('normal' / 'reef' / 'surge') — a distinct saved deck per quick-play mode.
 *
 * Campaign levels key by their UNLOCKED-ROSTER SIGNATURE rather than the raw
 * level number: adjacent campaign levels that share the same unlocked defender
 * roster should reuse the same chosen deck (no need to re-pick when nothing new
 * unlocked). Using `campaign:${unlockedDefenders(n).join(',')}` guarantees a
 * saved deck is reused only while it stays fully valid for that level's roster —
 * a new unlock changes the signature and naturally invalidates the old entry
 * (a fresh, empty key) without any explicit cache-busting.
 */
export function keyFor(levelId: LevelId): string {
  if (typeof levelId === 'number') {
    return `campaign:${unlockedDefenders(levelId).join(',')}`;
  }
  return levelId;
}

/** The last confirmed deck stored under `key`, or null if none is saved yet. */
export function getSavedDeck(key: string): readonly string[] | null {
  return savedDecks.get(key) ?? null;
}

/**
 * Persist `ids` as the confirmed deck for `key`. Stores a COPY so later mutation
 * of the caller's array can never alter the saved deck, and the returned readonly
 * type prevents callers from mutating it through getSavedDeck.
 */
export function saveDeck(key: string, ids: readonly string[]): void {
  savedDecks.set(key, [...ids]);
}

/** Forget the saved deck for `key` (used by an explicit 'change deck' action). */
export function clearSavedDeck(key: string): void {
  savedDecks.delete(key);
}
