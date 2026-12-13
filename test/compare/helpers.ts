import type { StoredAudit, StoredFinding, StoredModule } from '../../src/compare/types.js';
import type { ModuleName } from '../../src/modules/names.js';

export function finding(
  module: ModuleName,
  code: string,
  count = 3,
  severity: StoredFinding['severity'] = 'important',
): StoredFinding {
  return { module, code, severity, count };
}

export function storedModule(
  module: ModuleName,
  score: number | null,
  findings: StoredFinding[] = [],
  status: StoredModule['status'] = score === null ? 'not_measured' : 'measured',
): StoredModule {
  return { module, status, score, partial: status === 'partial', reason: null, findings };
}

export function storedAudit(overrides: Partial<StoredAudit> = {}): StoredAudit {
  return {
    schemaVersion: '1',
    toolVersion: '0.1.0',
    domain: 'example.test',
    date: '2026-12-01',
    config: {},
    total: 80,
    coverage: 100,
    weights: { seo: 20, speed: 20 },
    modules: [storedModule('seo', 80), storedModule('speed', 80)],
    engines: ['lighthouse'],
    lighthouseVersions: ['13.6.0'],
    runsPerPage: 3,
    axeVersion: null,
    pagesCrawled: 10,
    pageLimitReached: false,
    speedMetrics: [],
    fixTasks: [],
    ...overrides,
  };
}
