import { compareAudits, readStoredAudit } from '../../compare/index.js';
import { comparisonLines } from '../../compare/text.js';
import { EXIT_OK, type CommandContext } from './context.js';
import { resolve } from 'node:path';

/** Compares two stored audits. The arguments are audit folders or audit.json files. */
export async function runCompare({ parsed, io, deps }: CommandContext): Promise<number> {
  const cwd = deps.cwd ?? process.cwd();
  const [first, second] = parsed.args;
  const [before, now] = await Promise.all([
    readStoredAudit(resolve(cwd, first ?? '')),
    readStoredAudit(resolve(cwd, second ?? '')),
  ]);
  if (before.domain.toLowerCase() !== now.domain.toLowerCase()) {
    io.stderr(
      `Error: the audits are for ${before.domain} and ${now.domain}, so they cannot be compared.\n`,
    );
    return 1;
  }
  io.stdout(`${comparisonLines(now.domain, now.date, compareAudits(before, now)).join('\n')}\n`);
  return EXIT_OK;
}
