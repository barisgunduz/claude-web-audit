import type { Severity } from '../model/finding.js';
import type { ModuleName } from '../modules/names.js';
import type { CwaConfig } from '../config/types.js';

export type StoredStatus = 'measured' | 'partial' | 'not_measured';

export interface StoredFinding {
  code: string;
  module: ModuleName;
  severity: Severity;
  /** How many items the finding covers, which can be more than the evidence list. */
  count: number;
}

/** A task of FIX_PLAN.md as the audit file lists it. */
export interface StoredTask {
  id: string;
  code: string;
  module: ModuleName;
  priority: string;
}

export interface StoredModule {
  module: ModuleName;
  status: StoredStatus;
  score: number | null;
  partial: boolean;
  reason: string | null;
  findings: StoredFinding[];
}

export interface StoredSpeedMetric {
  strategy: 'mobile' | 'desktop';
  url: string;
  metric: string;
  value: number;
  display: string;
}

/** What a comparison needs from an audit.json. It is read from the file, never from memory. */
export interface StoredAudit {
  schemaVersion: string;
  toolVersion: string;
  domain: string;
  /** The day the crawl started, as YYYY-MM-DD. */
  date: string;
  /** The settings that can run the audit again, in the shape of a config file. */
  config: CwaConfig;
  total: number | null;
  coverage: number;
  weights: Readonly<Record<string, number>>;
  modules: StoredModule[];
  engines: string[];
  lighthouseVersions: string[];
  runsPerPage: number | null;
  axeVersion: string | null;
  pagesCrawled: number;
  pageLimitReached: boolean;
  speedMetrics: StoredSpeedMetric[];
  /** The tasks of FIX_PLAN.md with their ids. Empty for an audit written before they were listed. */
  fixTasks: StoredTask[];
}

export interface ValueChange<T> {
  before: T;
  now: T;
}

export interface ScoreChange extends ValueChange<number | null> {
  /** Only set when both scores exist. */
  delta: number | null;
}

export interface ModuleChange {
  module: ModuleName;
  score: ScoreChange;
  statusBefore: StoredStatus | null;
  statusNow: StoredStatus | null;
}

export interface FindingRef {
  module: ModuleName;
  code: string;
  severity: Severity;
  count: number;
}

export interface FindingCountChange extends FindingRef {
  before: number;
}

export interface SpeedChange {
  strategy: 'mobile' | 'desktop';
  url: string;
  metric: string;
  before: number;
  now: number;
  beforeDisplay: string;
  nowDisplay: string;
}

export type CaveatCode =
  | 'toolVersion'
  | 'engine'
  | 'lighthouseVersion'
  | 'runs'
  | 'weights'
  | 'modules'
  | 'pageLimit'
  | 'strategy'
  | 'speedPages';

export interface Caveat {
  code: CaveatCode;
  /** An English sentence for audit.json and the terminal. Reports use their own text per code. */
  detail: string;
}

export interface Comparison {
  previous: { date: string; toolVersion: string };
  total: ScoreChange;
  coverage: ValueChange<number>;
  modules: ModuleChange[];
  /** Findings that are gone, in modules that were fully measured this time. */
  resolved: FindingRef[];
  /** Findings that were not there before, in modules that were measured before. */
  added: FindingRef[];
  /** Findings in both audits whose count changed. */
  changed: FindingCountChange[];
  /** Findings that are not seen this time because the module was partly measured or not measured. */
  unconfirmed: FindingRef[];
  speed: SpeedChange[];
  /** Reasons why the two audits may not be directly comparable. Empty means comparable. */
  caveats: Caveat[];
}
