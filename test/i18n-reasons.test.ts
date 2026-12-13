import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import tr from '../src/i18n/tr.json' with { type: 'json' };
import { createTranslator } from '../src/i18n/index.js';
import { translateReason } from '../src/i18n/reasons.js';

const toTurkish = (reason: string): string => translateReason(reason, 'tr', createTranslator('tr'));

describe('translateReason', () => {
  it('returns an English reason unchanged', () => {
    const reason = 'links.orphans: The page limit was reached, so inbound links are incomplete';
    expect(translateReason(reason, 'en', createTranslator('en'))).toBe(reason);
  });

  it('translates a known sentence and keeps the check id', () => {
    expect(
      toTurkish('links.orphans: The page limit was reached, so inbound links are incomplete'),
    ).toBe('links.orphans: Sayfa sınırına ulaşıldı, bu yüzden gelen bağlantılar eksik');
  });

  it('translates a sentence that has no check id', () => {
    expect(toTurkish('Lighthouse measurements were not run.')).toBe(
      'Lighthouse ölçümleri çalıştırılmadı.',
    );
  });

  it('keeps an unknown part as written and translates the known parts around it', () => {
    const text = toTurkish(
      'speed.assets: No static asset could be fetched.; speed.lab: Lighthouse failed with code 3',
    );
    expect(text).toBe(
      'speed.assets: Hiçbir statik dosya alınamadı. | speed.lab: Lighthouse failed with code 3',
    );
  });

  it('returns a reason with no known sentence exactly as it was', () => {
    const reason = 'email.spf: DNS server 192.0.2.1 refused the query; try again later';
    expect(toTurkish(reason)).toBe(reason);
  });

  it('does not treat text from the site as a sentence to translate', () => {
    const reason = 'seo.x: The home page could not be read <script>alert(1)</script>';
    expect(toTurkish(reason)).toBe(reason);
  });
});

describe('the fixed reason sentences', () => {
  const keys = Object.keys(en).filter((key) => key.startsWith('reason.'));

  it('exist in both languages', () => {
    expect(keys.length).toBeGreaterThan(10);
    expect(keys.filter((key) => !(key in tr))).toEqual([]);
  });

  it('still appear in the source code, so a changed sentence cannot go stale', () => {
    const files: string[] = [];
    const walk = (folder: string): void => {
      for (const name of readdirSync(folder)) {
        const path = join(folder, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith('.ts')) files.push(path);
      }
    };
    walk('src/modules');
    walk('src/engines');
    const source = files.map((file) => readFileSync(file, 'utf8')).join('\n');
    const missing = keys.filter((key) =>
      (en as Record<string, string>)[key]
        ?.split(/\. |, so /)
        .some((fragment) => !source.includes(fragment.replace(/\.$/, ''))),
    );
    expect(missing).toEqual([]);
  });
});
