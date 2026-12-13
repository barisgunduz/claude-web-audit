import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import tr from '../src/i18n/tr.json' with { type: 'json' };
import { createTranslator, DICTIONARIES } from '../src/i18n/index.js';
import { renderFinding } from '../src/i18n/messages.js';

describe('i18n', () => {
  it('only has tr keys that exist in en', () => {
    const known = new Set(Object.keys(en));
    expect(Object.keys(tr).filter((key) => !known.has(key))).toEqual([]);
  });

  it('has every key of en in tr, finding messages included', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
  });

  it('keeps the same placeholders in every text', () => {
    const placeholders = (text: string): string[] =>
      [
        ...new Set([...text.matchAll(/\{(\w+)(?:\|[^{}]*)?\}/g)].map((match) => match[1] ?? '')),
      ].sort();
    const mismatched = Object.entries(tr)
      .filter(
        ([key, text]) =>
          placeholders(text).join() !== placeholders(en[key as keyof typeof en]).join(),
      )
      .map(([key]) => key);
    expect(mismatched).toEqual([]);
  });

  it('keeps the Turkish texts free of dashes, semicolons and mid-sentence colons', () => {
    const texts = Object.entries(tr).map(
      ([key, text]) => [key, text.replace(/\{\w+\}/g, '')] as const,
    );
    expect(texts.filter(([, text]) => /[\u2013\u2014;]/.test(text)).map(([key]) => key)).toEqual(
      [],
    );
    const colons = texts.filter(([key, text]) => key.startsWith('finding.') && text.includes(':'));
    expect(colons.map(([key]) => key)).toEqual([]);
  });

  it('keeps the Turkish finding messages free of phrases the author style bans', () => {
    const banned = [
      'sessizce',
      'hiç şüphesiz',
      'derinlemesine',
      'olmazsa olmaz',
      'söz konusu',
      'bir şekilde',
    ];
    const found = Object.entries(tr).filter(([, text]) =>
      banned.some((phrase) => text.toLowerCase().includes(phrase)),
    );
    expect(found.map(([key]) => key)).toEqual([]);
  });

  it('fills every Turkish finding message from its data without leaving a placeholder', () => {
    const translate = createTranslator('tr');
    for (const key of Object.keys(tr).filter((name) => name.startsWith('finding.'))) {
      const names = [...translate(key).matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '');
      const data = Object.fromEntries(names.map((name) => [name, 7]));
      const message = renderFinding(
        { code: key.slice(8), module: 'seo', severity: 'important', evidence: [], data },
        translate,
      );
      expect(message, key).not.toMatch(/\{\w+\}/);
    }
  });

  it('translates with the selected language', () => {
    expect(createTranslator('tr')('status.notMeasured')).toBe('Ölçülmedi');
    expect(createTranslator('en')('status.notMeasured')).toBe('Not measured');
  });

  it('falls back to English for a missing key', () => {
    const translate = createTranslator('xx', {
      en: { 'status.notMeasured': 'Not measured' },
      xx: {},
    });
    expect(translate('status.notMeasured')).toBe('Not measured');
  });

  it('falls back to English for an unknown language', () => {
    expect(createTranslator('de')('module.seo')).toBe(en['module.seo']);
  });

  it('matches regional codes to the base language, ignoring case', () => {
    expect(createTranslator('TR-tr')('module.speed')).toBe(tr['module.speed']);
  });

  it('does not read inherited object properties as languages', () => {
    expect(createTranslator('constructor')('module.seo')).toBe(en['module.seo']);
  });

  it('returns the key when no dictionary has it', () => {
    const translate = createTranslator('en', {});
    expect(translate('module.seo')).toBe('module.seo');
  });

  it('exposes the built-in languages', () => {
    expect(Object.keys(DICTIONARIES)).toEqual(['en', 'tr']);
  });

  describe('the plural form of a finding message', () => {
    const english = createTranslator('en');
    const render = (code: string, data: Record<string, number>): string =>
      renderFinding({ code, module: 'seo', severity: 'important', evidence: [], data }, english);

    it('reads correctly for 1 and for more than 1', () => {
      expect(render('SEO-004', { count: 1 })).toBe('1 page has no meta description.');
      expect(render('SEO-004', { count: 3 })).toBe('3 pages have no meta description.');
      expect(render('LINK-019', { count: 1 })).toBe('1 external link could not be verified.');
      expect(render('LINK-001', { count: 2 })).toBe('2 internal URLs return a 4xx client error.');
    });

    it('treats 0 as a plural', () => {
      expect(render('SEO-004', { count: 0 })).toBe('0 pages have no meta description.');
    });

    it('gives every English message that starts with a count a singular form', () => {
      const missing = Object.entries(en)
        .filter(([key, text]) => key.startsWith('finding.') && text.startsWith('{count} '))
        .filter(([, text]) => !text.includes('{count|'))
        .map(([key]) => key);
      expect(missing).toEqual([]);
    });

    it('never leaves a plural noun after the number 1', () => {
      const awkward = Object.keys(en)
        .filter((key) => key.startsWith('finding.'))
        .filter((key) =>
          /^1 \S+s (are|have|use|return|go|end|point|miss|skip|contain)\b/.test(
            render(key.slice(8), { count: 1, groups: 1, pages: 1 }),
          ),
        );
      expect(awkward).toEqual([]);
    });
  });
});
