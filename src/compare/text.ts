import { describeChange } from './format.js';
import type { Comparison, FindingRef } from './types.js';

const sign = (value: number): string => (value > 0 ? `+${value}` : `${value}`);

function refs(title: string, list: readonly FindingRef[]): string[] {
  if (list.length === 0) return [];
  return [
    `${title} (${list.length}):`,
    ...list.map((f) => `  ${f.code} ${f.severity}, ${f.module}`),
  ];
}

/** The comparison as plain text lines for the terminal. Every statement comes from `comparison`. */
export function comparisonLines(domain: string, now: string, comparison: Comparison): string[] {
  const { total, coverage } = comparison;
  const lines = [
    `${domain}: ${comparison.previous.date} compared with ${now}`,
    `Total score: ${describeChange(total)}${total.now === null ? '' : `, now ${total.now}`}. Coverage ${coverage.before}% to ${coverage.now}%`,
    ...comparison.modules.map((entry) => {
      const text = describeChange(entry.score);
      return `  ${entry.module}: ${entry.score.now ?? 'not measured now'} (${text})`;
    }),
    ...refs('Resolved', comparison.resolved),
    ...refs('New', comparison.added),
    ...comparison.changed.map(
      (f) =>
        `Changed: ${f.code} ${f.module} from ${f.before} to ${f.count} (${sign(f.count - f.before)})`,
    ),
    ...refs('Not confirmed, the module was not fully measured now', comparison.unconfirmed),
  ];
  if (comparison.caveats.length > 0) {
    lines.push('These audits may not be directly comparable:');
    for (const caveat of comparison.caveats) lines.push(`  ${caveat.detail}`);
  }
  return lines;
}
