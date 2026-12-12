import type { LabOutcome } from '../engines/measure.js';
import type { FormFactor } from '../engines/types.js';
import { SPEED_STRATEGY_SHARES } from './constants.js';

/** The middle value. With an even count it is the lower middle, as for the Lighthouse runs. */
function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? null;
}

/** Median performance score of the measured pages for one strategy. */
function strategyScore(lab: LabOutcome, strategy: FormFactor): number | null {
  const scores = lab.pages
    .filter((page) => page.strategy === strategy)
    .map((page) => page.result?.categories.performance ?? null)
    .filter((score): score is number => score !== null);
  return median(scores);
}

/**
 * Speed score from Lighthouse: the median performance score of the measured pages (each page is
 * already the median of its runs), mobile 60 percent and desktop 40 percent. With one strategy
 * only, that strategy counts fully. Null when nothing was measured.
 */
export function scoreSpeed(lab: LabOutcome | undefined): number | null {
  if (!lab) return null;
  const parts = (Object.keys(SPEED_STRATEGY_SHARES) as FormFactor[]).flatMap((strategy) => {
    const score = strategyScore(lab, strategy);
    return score === null ? [] : [{ score, share: SPEED_STRATEGY_SHARES[strategy] }];
  });
  const shares = parts.reduce((sum, part) => sum + part.share, 0);
  if (shares === 0) return null;
  return Math.round(parts.reduce((sum, part) => sum + part.score * part.share, 0) / shares);
}
