import { listAuditFolders, readStoredAudit, StoredAuditError } from '../../compare/index.js';
import { EXIT_OK, type CommandContext } from './context.js';
import { resolveTarget } from './target.js';

/** Lists the stored audits of a domain, newest first. */
export async function runList(context: CommandContext): Promise<number> {
  const { domain, where } = await resolveTarget(context, context.parsed.args[0]);
  const folders = await listAuditFolders(domain, where);
  if (folders.length === 0) {
    context.io.stdout(`No audits of ${domain} were found in ${where.out}.\n`);
    return EXIT_OK;
  }
  const lines = [`Stored audits of ${domain} in ${where.out}:`];
  for (const folder of folders) {
    const date = folder.slice(-10);
    try {
      const audit = await readStoredAudit(folder);
      const total = audit.total === null ? 'not scored' : `${audit.total} of 100`;
      lines.push(
        `  ${date}  total ${total}  coverage ${audit.coverage}%  ${audit.pagesCrawled} pages  tool ${audit.toolVersion}`,
      );
    } catch (error) {
      if (!(error instanceof StoredAuditError)) throw error;
      lines.push(`  ${date}  cannot be read. ${error.message}`);
    }
  }
  context.io.stdout(`${lines.join('\n')}\n`);
  return EXIT_OK;
}
