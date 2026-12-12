import type { EngineName } from '../engines/types.js';
import type { ModuleStatus, Severity } from '../model/finding.js';
import type { ModuleName } from '../modules/names.js';

export type WeightTable = Readonly<Record<ModuleName, number>>;
export type SeverityCounts = Readonly<Record<Severity, number>>;

export interface ModuleScore {
  module: ModuleName;
  /** 0 to 100, or null when the module was not measured. A null score is never a zero. */
  score: number | null;
  /** The status the score is based on. A module without a score is always not_measured. */
  status: ModuleStatus;
  /** True when the score comes from a partly measured module. */
  partial: boolean;
  reason: string | null;
  weight: number;
  /** Share of the total in percent after the weights of excluded modules are renormalized. */
  effectiveWeight: number;
  findings: SeverityCounts;
}

export interface AuditScores {
  /** Weighted average of the scored modules, or null when no module was scored. */
  total: number | null;
  /** Share of the total weight that was scored, 0 to 100. */
  coverage: number;
  modules: ModuleScore[];
  excluded: ModuleName[];
  partial: ModuleName[];
  weights: WeightTable;
  speedEngine: { engines: EngineName[]; lighthouseVersions: string[] } | null;
}
