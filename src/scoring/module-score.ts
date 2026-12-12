import type { Finding, Severity } from '../model/finding.js';
import { SEVERITIES } from '../model/finding.js';
import { FINDING_PENALTIES, MAX_SCORE } from './constants.js';
import type { SeverityCounts } from './types.js';

export function countBySeverity(findings: readonly Finding[]): SeverityCounts {
  const counts: Record<Severity, number> = { critical: 0, important: 0, improvement: 0 };
  for (const finding of findings) counts[finding.severity] += 1;
  return counts;
}

/**
 * Score of a module that is judged by its findings: 100 minus a penalty per finding, never below 0.
 * A finding counts once, however many URLs its evidence lists.
 */
export function scoreFromFindings(findings: readonly Finding[]): number {
  const counts = countBySeverity(findings);
  const penalty = SEVERITIES.reduce(
    (sum, severity) => sum + counts[severity] * FINDING_PENALTIES[severity],
    0,
  );
  return Math.max(0, MAX_SCORE - penalty);
}
