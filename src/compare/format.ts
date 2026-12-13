import type { ScoreChange } from './types.js';

/** A change as short text such as "was 90, +6". A score that does not exist is never read as 0. */
export function describeChange(change: ScoreChange): string {
  if (change.before === null && change.now === null) return 'not measured in either audit';
  if (change.before === null) return 'was not measured';
  if (change.now === null) return `was ${change.before}, not measured now`;
  const sign = change.delta !== null && change.delta > 0 ? '+' : '';
  return `was ${change.before}, ${sign}${change.delta ?? 0}`;
}
