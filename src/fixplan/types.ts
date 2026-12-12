import type { Severity } from '../model/finding.js';
import type { ModuleName } from '../modules/names.js';

export type Priority = 'P0' | 'P1' | 'P2' | 'P3';

/** What the data file knows about one finding code. Placeholders such as {ruleId} come from the finding data. */
export interface TaskSpec {
  title: string;
  userInput: boolean;
  steps: string[];
  acceptance: string[];
}

export interface FixTask {
  /** Position in this file, for example T-014. A new audit numbers its tasks again. */
  id: string;
  code: string;
  module: ModuleName;
  severity: Severity;
  priority: Priority;
  title: string;
  needsUserInput: boolean;
  evidence: string[];
  /** The number of items behind the finding, which can be larger than the evidence list. */
  count: number;
  why: string;
  steps: string[];
  acceptance: string[];
  verify: string;
}
