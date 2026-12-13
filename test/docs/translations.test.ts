import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const FOLDER = 'translations/tr';
const documents = readdirSync(FOLDER).filter((name) => name.endsWith('.md'));

describe('the Turkish documents', () => {
  it('has the README, how it works and the demo page', () => {
    expect(documents.sort()).toEqual(['README.md', 'examples.md', 'how-it-works.md']);
  });

  it.each(documents)('%s has no dashes, semicolons or hashtags', (name) => {
    const text = readFileSync(join(FOLDER, name), 'utf8');
    expect(text).not.toMatch(/[\u2013\u2014;]/);
    expect(text).not.toMatch(/(^|\s)#[a-zçğıöşü]\w*/);
  });

  it.each(documents)('%s links only to files and images that exist', (name) => {
    const text = readFileSync(join(FOLDER, name), 'utf8');
    const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g)]
      .map((match) => match[1] ?? '')
      .filter((target) => !/^(https?:|#|mailto:)/.test(target))
      .map((target) => target.split('#')[0] ?? '');
    for (const target of targets) {
      expect(existsSync(resolve(dirname(join(FOLDER, name)), target)), `${name} -> ${target}`).toBe(
        true,
      );
    }
  });

  it('keeps the screenshots small', () => {
    for (const image of readdirSync(join(FOLDER, 'images'))) {
      const size = readFileSync(join(FOLDER, 'images', image)).length;
      expect(size, image).toBeLessThan(200 * 1024);
    }
  });

  it('says that the English README is the source', () => {
    expect(readFileSync(join(FOLDER, 'README.md'), 'utf8')).toContain('Kaynak metin');
  });
});
