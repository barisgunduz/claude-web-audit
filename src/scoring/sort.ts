import type { Finding, Severity } from '../model/finding.js';
import type { WeightTable } from './types.js';

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, important: 1, improvement: 2 };

/** Severity first, then the weight of the module (heavier first), then the code. Does not change the input. */
export function sortFindings(findings: readonly Finding[], weights: WeightTable): Finding[] {
  return [...findings].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      weights[b.module] - weights[a.module] ||
      a.code.localeCompare(b.code) ||
      a.module.localeCompare(b.module),
  );
}
