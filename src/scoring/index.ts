import type { LabOutcome } from '../engines/measure.js';
import type { ModuleResult } from '../model/finding.js';
import { countBySeverity, scoreFromFindings } from './module-score.js';
import { scoreSpeed } from './speed-score.js';
import type { AuditScores, ModuleScore, WeightTable } from './types.js';
import { validateWeights } from './weights.js';

export { FINDING_PENALTIES, SPEED_STRATEGY_SHARES } from './constants.js';
export { sortFindings } from './sort.js';
export { ScoringError, validateWeights } from './weights.js';
export type { AuditScores, ModuleScore, SeverityCounts, WeightTable } from './types.js';

const NO_SPEED_SCORE = 'No Lighthouse performance score was measured.';

/** Score of one module before the weights are applied. Null when it cannot be scored. */
function baseScore(
  result: ModuleResult,
  lab: LabOutcome | undefined,
): { score: number | null; reason: string | null } {
  if (result.status === 'not_measured') return { score: null, reason: result.reason ?? null };
  if (result.module === 'speed') {
    const score = scoreSpeed(lab);
    return score === null
      ? { score: null, reason: result.reason ?? NO_SPEED_SCORE }
      : { score, reason: result.reason ?? null };
  }
  return { score: scoreFromFindings(result.findings), reason: result.reason ?? null };
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * Scores an audit. A pure function of its input: no clock, no network.
 * Modules without a score are excluded and the weights of the others are renormalized.
 */
export function scoreAudit(
  modules: readonly ModuleResult[],
  lab: LabOutcome | undefined,
  weightInput: Readonly<Record<string, number>>,
): AuditScores {
  const weights: WeightTable = validateWeights(weightInput);
  const based = modules.map((result) => ({ result, ...baseScore(result, lab) }));
  const scoredWeight = based.reduce(
    (sum, entry) => sum + (entry.score === null ? 0 : weights[entry.result.module]),
    0,
  );
  const totalWeight = Object.values(weights).reduce((sum, weight) => sum + weight, 0);

  const scores: ModuleScore[] = based.map(({ result, score, reason }) => {
    const weight = weights[result.module];
    return {
      module: result.module,
      score,
      status: score === null ? 'not_measured' : result.status,
      partial: score !== null && result.status === 'partial',
      reason,
      weight,
      effectiveWeight:
        score === null || scoredWeight === 0 ? 0 : round2((weight / scoredWeight) * 100),
      findings: countBySeverity(result.findings),
    };
  });

  const weighted = scores.reduce(
    (sum, entry) => sum + (entry.score === null ? 0 : entry.score * entry.weight),
    0,
  );
  const method = lab?.method;
  return {
    total: scoredWeight === 0 ? null : Math.round(weighted / scoredWeight),
    coverage: Math.round((scoredWeight / totalWeight) * 100),
    modules: scores,
    excluded: scores.filter((entry) => entry.score === null).map((entry) => entry.module),
    partial: scores.filter((entry) => entry.partial).map((entry) => entry.module),
    weights,
    speedEngine:
      method && method.enginesUsed.length > 0
        ? { engines: [...method.enginesUsed], lighthouseVersions: [...method.lighthouseVersions] }
        : null,
  };
}
