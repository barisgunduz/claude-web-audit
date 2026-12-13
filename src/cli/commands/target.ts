import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadConfigFile } from '../../config/load.js';
import { ConfigError } from '../../config/validate.js';
import type { AuditLocation } from '../../compare/load.js';
import { DEFAULTS } from '../params.js';
import type { CommandContext } from './context.js';

export interface AuditTarget {
  domain: string;
  where: AuditLocation;
}

/** The only domain folder under the output folder, or undefined when there are none or several. */
async function onlyStoredDomain(out: string): Promise<string | undefined> {
  try {
    const entries = await readdir(out, { withFileTypes: true });
    const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    return folders.length === 1 ? folders[0] : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Finds the domain and the output folder for a command that works on stored audits. The domain is
 * the argument, then the config file, then the only domain that has stored audits.
 */
export async function resolveTarget(
  { parsed, deps }: CommandContext,
  domainArg?: string,
): Promise<AuditTarget> {
  const cwd = deps.cwd ?? process.cwd();
  const explicit = parsed.options.config;
  const config = await loadConfigFile(
    resolve(cwd, explicit ?? DEFAULTS.config),
    explicit !== undefined,
  );
  const out = parsed.options.out ?? DEFAULTS.out;
  const domain = domainArg ?? config.domain ?? (await onlyStoredDomain(resolve(cwd, out)));
  if (domain === undefined) {
    throw new ConfigError([
      'A domain is required. Pass it as an argument or set "domain" in the config file.',
    ]);
  }
  return { domain, where: { out, cwd } };
}
