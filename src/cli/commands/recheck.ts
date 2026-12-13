import { loadConfigFile } from '../../config/load.js';
import { resolveSettings } from '../../config/resolve.js';
import { ConfigError } from '../../config/validate.js';
import { listAuditFolders, readStoredAudit, StoredAuditError } from '../../compare/index.js';
import { DEFAULTS } from '../params.js';
import { executeAudit } from './audit.js';
import type { CommandContext } from './context.js';

/**
 * Runs the audit again with the settings of the newest stored audit, and compares it with that
 * audit. Options on the command line win over the stored settings.
 */
export async function runRecheck(context: CommandContext): Promise<number> {
  const { parsed, deps } = context;
  const explicitConfig = parsed.options.config;
  const config = await loadConfigFile(
    explicitConfig ?? DEFAULTS.config,
    explicitConfig !== undefined,
  );
  const domain = parsed.args[0] ?? config.domain;
  if (domain === undefined) {
    throw new ConfigError([
      'A domain is required. Pass it as an argument or set "domain" in the config file.',
    ]);
  }
  const where = { out: parsed.options.out ?? DEFAULTS.out, cwd: deps.cwd ?? process.cwd() };
  const [newest] = await listAuditFolders(domain, where);
  if (newest === undefined) {
    throw new StoredAuditError(`No earlier audit of ${domain} was found in ${where.out}.`);
  }
  const previous = await readStoredAudit(newest);
  const settings = resolveSettings(
    { ...previous.config, domain },
    { ...parsed.options, compare: 'last' },
    domain,
  );
  return executeAudit(context, settings);
}
