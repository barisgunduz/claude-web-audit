import { describe, expect, it } from 'vitest';
import type { StoredTask } from '../../src/compare/types.js';
import type { Finding, ModuleResult, ModuleStatus } from '../../src/model/finding.js';
import { judgeTask, MAX_REMAINING } from '../../src/verify/judge.js';

const task: StoredTask = { id: 'T-001', code: 'SEO-001', module: 'seo', priority: 'P0' };

function finding(evidence: string[], count?: number): Finding {
  return {
    code: 'SEO-001',
    module: 'seo',
    severity: 'critical',
    evidence,
    data: count === undefined ? {} : { count },
  };
}

function result(findings: Finding[], status: ModuleStatus, reason?: string): ModuleResult {
  return { module: 'seo', status, findings, facts: {}, ...(reason !== undefined && { reason }) };
}

describe('judgeTask', () => {
  it('passes when the finding is gone from a module that was fully measured', () => {
    expect(judgeTask(task, result([], 'measured'))).toEqual({ kind: 'passed' });
  });

  it('fails when the finding is still there, with the count and the first items', () => {
    const urls = Array.from({ length: 8 }, (_, i) => `https://example.test/${i}`);
    const verdict = judgeTask(task, result([finding(urls, 8)], 'measured'));
    expect(verdict).toMatchObject({ kind: 'failed', count: 8 });
    expect(verdict.kind === 'failed' && verdict.remaining).toHaveLength(MAX_REMAINING);
  });

  it('counts the evidence when the finding has no count', () => {
    const verdict = judgeTask(task, result([finding(['a', 'b'])], 'measured'));
    expect(verdict).toMatchObject({ kind: 'failed', count: 2 });
  });

  it('still fails when the finding is there in a module that was only partly measured', () => {
    expect(judgeTask(task, result([finding(['a'])], 'partial')).kind).toBe('failed');
  });

  it.each<[ModuleStatus, string | undefined, string]>([
    ['partial', 'DKIM is not measured.', 'DKIM is not measured.'],
    ['not_measured', 'Chrome was not found.', 'Chrome was not found.'],
    ['not_measured', undefined, 'The module was not fully measured.'],
  ])('cannot verify a %s module that shows no finding', (status, reason, expected) => {
    expect(judgeTask(task, result([], status, reason))).toEqual({
      kind: 'unverifiable',
      reason: expected,
    });
  });

  it('cannot verify when the module did not run', () => {
    expect(judgeTask(task, undefined)).toEqual({
      kind: 'unverifiable',
      reason: 'The module did not run.',
    });
  });

  it('cleans the remaining items before they reach the terminal', () => {
    const verdict = judgeTask(
      task,
      result([finding([`https://example.test/\u001b[31mred\nnext${'x'.repeat(400)}`])], 'measured'),
    );
    const [item] = verdict.kind === 'failed' ? verdict.remaining : [];
    expect(item).not.toContain('\u001b');
    expect(item).not.toContain('\n');
    expect((item ?? '').length).toBeLessThanOrEqual(300);
  });
});
