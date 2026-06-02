import type { TideConfig } from '../core/tide/TideSystem';

/**
 * A shallow coastal tide: at most the rightmost ~3 columns flood.
 * Low tide: boundary at col 9 -> every column dry.
 * High tide: boundary at col 6 -> only cols 6,7,8 flood. Most of the board stays
 * dry land. A full cycle takes 60s, giving the player time to plan.
 */
export const tideConfig: TideConfig = {
  lowTideCol: 9,
  highTideCol: 6,
  periodMs: 60_000,
  phaseMs: 0,
  waveform: 'sine',
};
