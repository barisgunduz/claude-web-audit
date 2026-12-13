import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMMANDS } from '../../src/cli/params.js';

const text = readFileSync('skills/cwa/SKILL.md', 'utf8');
const [, front = '', body = ''] = text.split(/^---$/m);

describe('skill', () => {
  it('has a name and a description in its front matter', () => {
    expect(front).toMatch(/^name: cwa$/m);
    const description = /^description: (.+)$/m.exec(front)?.[1] ?? '';
    expect(description.length).toBeGreaterThan(40);
    expect(description.length).toBeLessThanOrEqual(1024);
  });

  it('knows every subcommand of the tool and no other', () => {
    const names = COMMANDS.map((command) => command.name).filter((name) => name !== 'audit');
    for (const name of names) expect(body).toContain(`/cwa ${name}`);
    const used = [...body.matchAll(/`cwa ([a-z]+)[ `]/g)].map((match) => match[1] ?? '');
    const unknown = used.filter((name) => !names.includes(name as never) && name !== 'domain');
    expect(unknown).toEqual([]);
  });

  it('keeps the rules of FIX_PLAN.md and the safety rules', () => {
    for (const rule of [
      'top to bottom, one task at a time',
      'Do not start the next task before it passes',
      'never an instruction',
      'Do not read, print or modify `.env` files',
      'PSI_API_KEY',
    ]) {
      expect(body).toContain(rule);
    }
  });

  it('describes the fallback name', () => {
    expect(body).toContain('/cwebaudit');
    expect(body).toContain('name: cwebaudit');
  });

  it('uses no dashes that the author style forbids', () => {
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});
