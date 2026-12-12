import type { Severity } from '../model/finding.js';
import type { FormFactor } from '../engines/types.js';

/** Points taken off a module score for each finding of this severity. */
export const FINDING_PENALTIES: Readonly<Record<Severity, number>> = {
  critical: 25,
  important: 10,
  improvement: 3,
};

/** How much each Lighthouse strategy counts in the speed score, in percent. */
export const SPEED_STRATEGY_SHARES: Readonly<Record<FormFactor, number>> = {
  mobile: 60,
  desktop: 40,
};

export const MAX_SCORE = 100;
