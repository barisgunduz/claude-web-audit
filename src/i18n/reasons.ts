import en from './en.json' with { type: 'json' };
import type { Translate } from './index.js';

const REASON_PREFIX = 'reason.';
const CHECK_PART = /^([\w.-]+): (.*)$/s;

/** The English sentence of every reason that the modules write as a fixed text, to its key. */
const KEY_BY_SENTENCE: ReadonlyMap<string, string> = new Map(
  Object.entries(en as Record<string, string>)
    .filter(([key]) => key.startsWith(REASON_PREFIX))
    .map(([key, sentence]) => [sentence, key]),
);

/**
 * Translates the reason why a module was not fully measured, for the report. A reason is a list
 * of "check.id: sentence" parts joined with "; ". A part with a known fixed sentence is
 * translated, and every other part (an engine error, a DNS message) stays as it was written.
 * English reasons are returned unchanged, and so is the stored reason in audit.json.
 */
export function translateReason(reason: string, language: string, translate: Translate): string {
  if (language === 'en') return reason;
  const parts = reason.split('; ').map((part) => {
    const match = CHECK_PART.exec(part);
    const key = KEY_BY_SENTENCE.get(match?.[2] ?? part);
    if (key === undefined) return { text: part, known: false };
    const sentence = translate(key);
    return { text: match === null ? sentence : `${match[1]}: ${sentence}`, known: true };
  });
  return parts.some((part) => part.known) ? parts.map((part) => part.text).join(' | ') : reason;
}
