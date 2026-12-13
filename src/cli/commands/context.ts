import type { AuditDeps } from '../../audit/deps.js';
import type { Io } from '../io.js';
import type { ParsedArgs } from '../parse.js';

export interface CommandContext {
  parsed: ParsedArgs;
  io: Io;
  version: string;
  deps: AuditDeps;
  /** The process environment. Only the audit command reads PSI_API_KEY and CHROME_PATH from it. */
  env: NodeJS.ProcessEnv;
}

export const EXIT_OK = 0;
export const EXIT_USAGE = 1;
/** `cwa verify`: the finding is still there. */
export const EXIT_VERIFY_FAILED = 3;
/** `cwa verify`: the module could not be measured fully, so nothing can be said. */
export const EXIT_VERIFY_UNKNOWN = 4;
/** `cwa --fail-under`: the total score is below the limit, or no score could be made. */
export const EXIT_BELOW_LIMIT = 5;
