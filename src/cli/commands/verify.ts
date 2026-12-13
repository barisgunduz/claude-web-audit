import { runAudit as runAuditPipeline } from '../../audit/run.js';
import { listAuditFolders, readStoredAudit, StoredAuditError } from '../../compare/index.js';
import { resolveSettings } from '../../config/resolve.js';
import { createTranslator } from '../../i18n/index.js';
import { cleanValue } from '../../fixplan/sanitize.js';
import { renderFinding } from '../../i18n/messages.js';
import { judgeTask } from '../../verify/judge.js';
import {
  EXIT_OK,
  EXIT_VERIFY_FAILED,
  EXIT_VERIFY_UNKNOWN,
  type CommandContext,
} from './context.js';
import { UsageError } from '../parse.js';
import { resolveTarget } from './target.js';

const TASK_ID = /^T-\d{3,}$/;

/**
 * Re-measures the module of one task from the newest audit and says whether its finding is gone.
 * Nothing is written. The exit code is 0 for passed, 3 for not fixed and 4 for not verifiable.
 */
export async function runVerify(context: CommandContext): Promise<number> {
  const { parsed, io, version, deps, env } = context;
  const id = (parsed.args[0] ?? '').toUpperCase();
  if (!TASK_ID.test(id))
    throw new UsageError(`"${parsed.args[0] ?? ''}" is not a task id such as T-001.`);

  const { domain, where } = await resolveTarget(context);
  const [newest] = await listAuditFolders(domain, where);
  if (newest === undefined) {
    throw new StoredAuditError(`No audit of ${domain} was found in ${where.out}.`);
  }
  const stored = await readStoredAudit(newest);
  const task = stored.fixTasks.find((entry) => entry.id === id);
  if (!task) {
    throw new StoredAuditError(
      stored.fixTasks.length === 0
        ? 'The newest audit does not list its tasks. Run the audit again.'
        : `The audit of ${stored.date} has no task ${id}.`,
    );
  }

  const settings = resolveSettings(
    { ...stored.config, domain },
    { ...parsed.options, only: [task.module], compare: undefined },
    domain,
  );
  const controller = new AbortController();
  const onInterrupt = (): void => {
    controller.abort();
  };
  if (!deps.signal) process.once('SIGINT', onInterrupt);
  try {
    const run = await runAuditPipeline({
      settings,
      version,
      deps: { signal: controller.signal, env, ...deps },
      notice: (message) => {
        io.stderr(`${message}\n`);
      },
    });
    const verdict = judgeTask(
      task,
      run.modules.find((entry) => entry.module === task.module),
    );
    const label = `${task.id} (${cleanValue(task.code)})`;
    switch (verdict.kind) {
      case 'passed':
        io.stdout(`${label} passed. The finding is gone in a new measurement of ${task.module}.\n`);
        return EXIT_OK;
      case 'failed': {
        const message = cleanValue(renderFinding(verdict.finding, createTranslator('en')));
        io.stdout(
          [
            `${label} is not fixed yet. ${message}`,
            ...verdict.remaining.map((value) => `  ${value}`),
            '',
          ].join('\n'),
        );
        return EXIT_VERIFY_FAILED;
      }
      case 'unverifiable':
        io.stdout(`${label} could not be verified. ${verdict.reason}\n`);
        return EXIT_VERIFY_UNKNOWN;
    }
  } finally {
    process.off('SIGINT', onInterrupt);
  }
}
