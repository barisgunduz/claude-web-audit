import { describe, expect, it } from 'vitest';
import { buildSummary } from '../../src/audit/output.js';
import type { AuditRun } from '../../src/audit/run.js';
import type { ModuleResult } from '../../src/model/finding.js';
import { scoreAudit } from '../../src/scoring/index.js';
import { makeCrawl, makeSettings } from '../support/builders.js';

describe('text from the audited site in the terminal summary', () => {
  it('never carries a control character', () => {
    const modules: ModuleResult[] = [
      {
        module: 'speed',
        status: 'measured',
        facts: {},
        findings: [
          {
            code: 'SPD-002',
            module: 'speed',
            severity: 'important',
            evidence: ['https://example.test/'],
            data: { metric: '\u001b[2J\u001b]0;pwned\u0007Largest', poor: 1, needsImprovement: 0 },
          },
        ],
      },
    ];
    const run: AuditRun = {
      crawl: makeCrawl(),
      modules,
      scores: scoreAudit(modules, undefined, makeSettings().weights),
    };
    const text = buildSummary(run, []).join('\n');
    expect(text).not.toContain('\u001b');
    expect(text).not.toContain('\u0007');
  });
});
