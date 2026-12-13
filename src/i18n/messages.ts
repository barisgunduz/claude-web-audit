import type { Finding } from '../model/finding.js';
import type { Translate } from './index.js';

/**
 * Matches `{name}` and the plural form `{name|one|other}`. The plural form picks its first text
 * when the value is exactly 1, so "1 page has" and "2 pages have" both read correctly.
 */
const PLACEHOLDER = /\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g;

/** The message for a finding, with its placeholders filled from its data. */
export function renderFinding(finding: Finding, translate: Translate): string {
  const template = translate(`finding.${finding.code}`);
  return template.replace(
    PLACEHOLDER,
    (placeholder, name: string, one: string | undefined, other: string | undefined) => {
      const value = finding.data[name];
      if (one !== undefined && other !== undefined) return Number(value) === 1 ? one : other;
      return value === undefined ? placeholder : String(value);
    },
  );
}
