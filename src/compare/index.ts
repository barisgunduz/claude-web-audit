import { buildAuditJson } from '../audit/output.js';
import type { AuditRun } from '../audit/run.js';
import type { Settings } from '../config/types.js';
import { compareAudits } from './compare.js';
import { loadPreviousAudit } from './load.js';
import { parseStoredAudit, StoredAuditError } from './stored.js';
import type { Comparison } from './types.js';

export { compareAudits } from './compare.js';
export { describeChange } from './format.js';
export { isSameSite, listAuditFolders, loadPreviousAudit, readStoredAudit } from './load.js';
export { parseStoredAudit, StoredAuditError } from './stored.js';
export type * from './types.js';

export interface ComparisonOutcome {
  comparison?: Comparison;
  /** Why no comparison was made, when one was asked for. */
  notice?: string;
}

/**
 * Compares the audit that just ran with an earlier one. The earlier file is read before the new
 * audit.json is written, because an audit of the same day is written to the same folder.
 * A failed comparison never fails the audit, it returns a notice.
 */
export async function compareWithPrevious(
  run: AuditRun,
  settings: Settings,
  version: string,
  cwd: string,
  date: Date,
): Promise<ComparisonOutcome> {
  const spec = settings.compare;
  if (spec === undefined) return {};
  const domain = run.crawl.host.canonicalHost;
  try {
    const previous = await loadPreviousAudit(spec, domain, { out: settings.out, cwd });
    // The new audit goes through the same reader as the old one, so both have the same shape.
    const current = {
      ...parseStoredAudit(JSON.stringify(buildAuditJson(run, settings, version))),
      date: date.toISOString().slice(0, 10),
    };
    return { comparison: compareAudits(previous, current) };
  } catch (error) {
    if (error instanceof StoredAuditError) {
      return { notice: `No comparison was made. ${error.message}` };
    }
    throw error;
  }
}
