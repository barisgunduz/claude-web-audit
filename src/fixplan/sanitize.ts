/** The longest single value (evidence item or filled placeholder) that goes into the file. */
export const MAX_VALUE_LENGTH = 300;

/**
 * Makes a value from the audited site safe to put in FIX_PLAN.md: one line, no control
 * characters, no backticks (so it cannot leave an inline code span) and a limited length.
 */
export function cleanValue(value: string, max: number = MAX_VALUE_LENGTH): string {
  const oneLine = value
    .replace(/[\p{Cc}\p{Zl}\p{Zp}`]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 3)}...` : oneLine;
}

/** Strict patterns for the placeholders that task text fills from finding data. */
const PLACEHOLDER_PATTERNS: Readonly<Record<string, RegExp>> = {
  ruleId: /^[a-z0-9-]{1,80}$/,
  helpUrl: /^https:\/\/dequeuniversity\.com\/rules\/axe\/[A-Za-z0-9._\-/]{1,120}$/,
  metric: /^[A-Za-z0-9 ]{1,40}$/,
  impact: /^(none|minor|moderate|serious|critical)$/,
  help: /^[A-Za-z0-9 .,'"()/:_-]{1,200}$/,
};

export const OMITTED_VALUE = '(value omitted)';

/** A value for a task placeholder. A value that does not match its pattern is replaced. */
export function placeholderValue(name: string, value: string | number | boolean): string {
  const text = cleanValue(String(value));
  const pattern = Object.hasOwn(PLACEHOLDER_PATTERNS, name)
    ? PLACEHOLDER_PATTERNS[name]
    : undefined;
  if (pattern) return pattern.test(text) ? text : OMITTED_VALUE;
  return text;
}
