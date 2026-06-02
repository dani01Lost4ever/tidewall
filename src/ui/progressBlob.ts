/**
 * The SHARED per-user progress-blob writer. The server stores ONE JSON blob per
 * account (GET/PUT /api/progress, see src/net/api.ts), but three independent VIEW
 * caches own slices of it: campaignProgress.ts owns {highestCleared, stars},
 * economyStore.ts owns {coins, owned, bombs}, and beachStore.ts owns {beach}. A
 * naive design where each store PUT its own partial object would CLOBBER the
 * others' fields (the last writer wins and drops the missing groups). This module
 * is the single place that re-assembles the FULL blob from ALL slices before every
 * save, so a campaign win, a shop purchase, and a beach harvest in the same session
 * all survive a round-trip.
 *
 * It is also the cycle-breaker: campaignProgress and economyStore would otherwise
 * have to import each other's field-readers to build the merged payload. Instead
 * BOTH import this one helper, which imports the field-readers from each store
 * plus saveProgress — keeping the import graph acyclic (no store imports the
 * other). This is VIEW-layer glue, never in src/core (core stays pure).
 */

import { saveProgress } from '../net/api';
import { readCampaignFields } from './campaignProgress';
import { readEconomyFields } from './economyStore';
import { readBeachFields } from './beachStore';
import { readEndlessFields } from './endlessStore';

/**
 * Re-assemble the complete progress blob from every owning cache and persist it
 * best-effort (fire-and-forget — the in-memory caches are already authoritative
 * for the session). Both stores call THIS instead of saveProgress directly, so
 * neither group of fields can clobber the other.
 */
export function persistProgress(): void {
  void saveProgress({ ...readCampaignFields(), ...readEconomyFields(), ...readBeachFields(), ...readEndlessFields() });
}
