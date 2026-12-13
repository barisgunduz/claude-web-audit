import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseStoredAudit } from '../../src/compare/stored.js';

const DEMO_HOST = 'www.barisgunduz.com';
const audit = readFileSync('docs/examples/audit.json', 'utf8');

describe('the demo audit', () => {
  it('is read by the current reader, so a schema change cannot leave it behind', () => {
    const stored = parseStoredAudit(audit);
    expect(stored.domain).toBe(DEMO_HOST);
    expect(stored.total).not.toBeNull();
    expect(stored.fixTasks.length).toBeGreaterThan(0);
  });

  it('crawled and measured only the demo site', () => {
    const json = JSON.parse(audit) as {
      domain: string;
      crawl: { startUrl: string; host: { canonicalHost: string }; pages: { url: string }[] };
    };
    expect(json.domain).toBe(DEMO_HOST);
    expect(json.crawl.host.canonicalHost).toBe(DEMO_HOST);
    for (const page of json.crawl.pages) expect(new URL(page.url).hostname).toBe(DEMO_HOST);
  });

  it('holds no client name, secret, key or local path', () => {
    const text = [audit, readFileSync('docs/examples/FIX_PLAN.md', 'utf8')].join('\n');
    expect(text).not.toMatch(/aksay|metronome|cgn/i);
    expect(text).not.toMatch(
      /\/Users\/|\/private\/|PSI_API_KEY|AIza[0-9A-Za-z_-]{20}|BEGIN [A-Z ]*PRIVATE/,
    );
  });

  it('keeps the example files and the README images, each one small', () => {
    const files = [
      'docs/examples/audit.json',
      'docs/examples/FIX_PLAN.md',
      'docs/examples/report.pdf',
      'docs/examples/summary-card.png',
      'docs/examples/social-1.png',
      'docs/examples/social-2.png',
      'docs/examples/social-3.png',
      'docs/images/summary-card.png',
      'docs/images/score-gauge.png',
      'docs/images/speed-bars.png',
      'docs/images/speed-table.png',
      'docs/images/compare-table.png',
    ];
    for (const file of files) {
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThan(400 * 1024);
    }
  });

  it('is linked from the README with images that exist', () => {
    const readme = readFileSync('README.md', 'utf8');
    const images = [...readme.matchAll(/!\[[^\]]*\]\((docs\/images\/[^)]+)\)/g)].map(
      (m) => m[1] ?? '',
    );
    expect(images.length).toBeGreaterThanOrEqual(4);
    for (const image of images) expect(existsSync(image), image).toBe(true);
    expect(readme).toContain('docs/examples');
  });

  it('has no escape character in the plan, which Claude reads as instructions', () => {
    expect(readFileSync('docs/examples/FIX_PLAN.md', 'utf8')).not.toContain('\u001b');
  });
});
