import { stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { listAuditFolders, readStoredAudit, StoredAuditError } from '../../compare/index.js';
import { EXIT_OK, EXIT_USAGE, type CommandContext } from './context.js';
import { resolveTarget } from './target.js';

const DATE_FOLDER = /^\d{4}-\d{2}-\d{2}$/;

async function auditFolderFor(context: CommandContext): Promise<string> {
  const { domain, where } = await resolveTarget(context);
  const choice = context.parsed.args[0];
  if (choice === undefined) {
    const [newest] = await listAuditFolders(domain, where);
    if (newest === undefined) {
      throw new StoredAuditError(`No audit of ${domain} was found in ${where.out}.`);
    }
    return newest;
  }
  if (DATE_FOLDER.test(choice)) {
    const match = (await listAuditFolders(domain, where)).find((folder) => folder.endsWith(choice));
    if (match === undefined) throw new StoredAuditError(`No audit of ${domain} from ${choice}.`);
    return match;
  }
  return resolve(where.cwd, choice);
}

/**
 * Points Claude at FIX_PLAN.md. The command cannot make Claude work, so it names the file, counts
 * the tasks and prints the instruction. The cwa skill does the work.
 */
export async function runFix(context: CommandContext): Promise<number> {
  const folder = await auditFolderFor(context);
  const plan = join(folder, 'FIX_PLAN.md');
  try {
    if (!(await stat(plan)).isFile()) throw new Error('not a file');
  } catch {
    context.io.stderr(`Error: ${plan} was not found. Run the audit again without --no-fix-plan.\n`);
    return EXIT_USAGE;
  }
  const tasks = (await readStoredAudit(folder)).fixTasks;
  if (tasks.length === 0) {
    context.io.stdout(`${plan}\nThere are no tasks to work on.\n`);
    return EXIT_OK;
  }
  const byPriority = ['P0', 'P1', 'P2', 'P3']
    .map(
      (priority) => [priority, tasks.filter((task) => task.priority === priority).length] as const,
    )
    .filter(([, count]) => count > 0)
    .map(([priority, count]) => `${priority} ${count}`)
    .join(', ');
  context.io.stdout(
    [
      `Fix plan: ${plan}`,
      `Tasks: ${tasks.length} (${byPriority}). The first one is ${tasks[0]?.id ?? ''}.`,
      `Tell Claude: "Work through ${plan} from top to bottom, and run cwa verify <task-id> after each task."`,
      '',
    ].join('\n'),
  );
  return EXIT_OK;
}
