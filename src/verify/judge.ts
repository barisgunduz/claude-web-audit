import { cleanValue } from '../fixplan/sanitize.js';
import type { Finding, ModuleResult } from '../model/finding.js';
import type { StoredTask } from '../compare/types.js';

/** At most this many remaining items are listed. */
export const MAX_REMAINING = 5;

export type TaskVerdict =
  | { kind: 'passed' }
  | { kind: 'failed'; finding: Finding; count: number; remaining: string[] }
  | { kind: 'unverifiable'; reason: string };

function countOf(finding: Finding): number {
  const { count } = finding.data;
  return typeof count === 'number' && Number.isFinite(count) ? count : finding.evidence.length;
}

/**
 * Decides whether a task is done from a new measurement of its module. The finding being gone only
 * counts as a pass when the module was fully measured. A finding that is still there is a failure
 * even in a module that was only partly measured.
 */
export function judgeTask(task: StoredTask, result: ModuleResult | undefined): TaskVerdict {
  if (result === undefined) return { kind: 'unverifiable', reason: 'The module did not run.' };
  const finding = result.findings.find((entry) => entry.code === task.code);
  if (finding) {
    return {
      kind: 'failed',
      finding,
      count: countOf(finding),
      remaining: finding.evidence.slice(0, MAX_REMAINING).map((value) => cleanValue(value)),
    };
  }
  if (result.status === 'measured') return { kind: 'passed' };
  return {
    kind: 'unverifiable',
    reason: cleanValue(result.reason ?? 'The module was not fully measured.'),
  };
}
