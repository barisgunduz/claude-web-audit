import { stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { CwaConfig } from '../../config/types.js';
import { validateConfig } from '../../config/validate.js';
import { parseDomainInput } from '../../crawler/url.js';
import { DEFAULTS } from '../params.js';
import { createPrompter } from '../prompt.js';
import { EXIT_OK, type CommandContext } from './context.js';

const YES = /^(y|yes)$/i;

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** Creates the config file by asking for the domain, the prepared by name, the language and the page limit. */
export async function runInit({ parsed, io, deps }: CommandContext): Promise<number> {
  const prompter = deps.ask ? undefined : createPrompter();
  const ask = deps.ask ?? prompter?.ask.bind(prompter);
  if (!ask) return EXIT_OK;
  try {
    const path = resolve(deps.cwd ?? process.cwd(), parsed.options.config ?? DEFAULTS.config);
    const overwrite = await exists(path);
    if (overwrite && !YES.test((await ask(`${path} exists. Overwrite it? (y/N) `)).trim())) {
      io.stdout('Nothing was changed.\n');
      return EXIT_OK;
    }
    const domain = parseDomainInput(await ask('Domain, for example example.com: '));
    const preparedBy = (await ask('Prepared by, optional (Enter to skip): ')).trim();
    const language = (await ask(`Report language (${DEFAULTS.lang}): `)).trim();
    const pages = (await ask(`Page limit (${DEFAULTS.pages}): `)).trim();
    const config: CwaConfig = validateConfig({
      domain,
      pages: pages === '' ? DEFAULTS.pages : /^\d+$/.test(pages) ? Number(pages) : pages,
      ...(preparedBy !== '' && { prepared_by: preparedBy }),
      report_language: language === '' ? DEFAULTS.lang : language,
    });
    // "wx" fails when the file appeared meanwhile and the user did not agree to replace it.
    await writeFile(path, `${JSON.stringify(config, null, 2)}\n`, {
      encoding: 'utf8',
      flag: overwrite ? 'w' : 'wx',
    });
    io.stdout(`Wrote ${path}. Run: cwa ${domain}\n`);
    return EXIT_OK;
  } finally {
    prompter?.close();
  }
}
