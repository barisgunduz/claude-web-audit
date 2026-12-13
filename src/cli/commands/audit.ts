import { runAudit as runAuditPipeline } from '../../audit/run.js';
import {
  auditFolder,
  buildSummary,
  ensureOutputFolder,
  writeAuditJson,
} from '../../audit/output.js';
import { compareWithPrevious } from '../../compare/index.js';
import { writeFixPlan } from '../../fixplan/index.js';
import { writeReports } from '../../report/index.js';
import { loadConfigFile } from '../../config/load.js';
import { resolveSettings } from '../../config/resolve.js';
import type { Settings } from '../../config/types.js';
import { DEFAULTS } from '../params.js';
import type { Io } from '../io.js';
import { EXIT_BELOW_LIMIT, EXIT_OK, type CommandContext } from './context.js';

export async function runAudit(context: CommandContext): Promise<number> {
  const { parsed } = context;
  const explicitConfig = parsed.options.config;
  const config = await loadConfigFile(
    explicitConfig ?? DEFAULTS.config,
    explicitConfig !== undefined,
  );
  return executeAudit(context, resolveSettings(config, parsed.options, parsed.args[0]));
}

/** The exit code of a finished audit. A total that is missing counts as below any limit. */
function belowLimit(total: number | null, limit: number | undefined, io: Io): number {
  if (limit === undefined || (total !== null && total >= limit)) return EXIT_OK;
  const score = total === null ? 'No total score could be made' : `The total score is ${total}`;
  io.stderr(`${score}, which is below the limit of ${limit} (--fail-under).\n`);
  return EXIT_BELOW_LIMIT;
}

/** Runs the audit with settings that are already resolved, and writes every output. */
export async function executeAudit(
  { parsed, io, version, deps, env }: CommandContext,
  settings: Settings,
): Promise<number> {
  // Ctrl+C stops the crawl, and the findings so far are still written.
  const controller = new AbortController();
  const onInterrupt = (): void => {
    controller.abort();
  };
  if (!deps.signal) process.once('SIGINT', onInterrupt);

  try {
    const log =
      parsed.options.verbose === true
        ? (message: string) => {
            io.stderr(`${message}\n`);
          }
        : undefined;
    await ensureOutputFolder(settings.out, deps.cwd ?? process.cwd());
    const run = await runAuditPipeline({
      settings,
      version,
      deps: { signal: controller.signal, env, ...deps },
      notice: (message) => {
        io.stderr(`${message}\n`);
      },
      ...(log && { log }),
    });
    const now = deps.now?.() ?? new Date();
    const cwd = deps.cwd ?? process.cwd();
    const { comparison, notice } = await compareWithPrevious(run, settings, version, cwd, now);
    if (notice) io.stderr(`${notice}\n`);
    const files = [await writeAuditJson(run, settings, version, cwd, now, comparison)];
    if (settings.outputs.fixPlan) {
      files.push(await writeFixPlan(run, version, auditFolder(run, settings, cwd, now)));
    }
    const folder = auditFolder(run, settings, cwd, now);
    const reports = await writeReports(run, settings, version, now, folder, {
      ...(deps.chrome && { chrome: deps.chrome }),
      ...(deps.renderer && { renderer: deps.renderer }),
      env,
      signal: controller.signal,
      ...(comparison && { comparison }),
    });
    files.push(...reports.files);
    if (reports.notice) io.stderr(`${reports.notice}\n`);
    io.stdout(`${buildSummary(run, files, comparison).join('\n')}\n`);
    return belowLimit(run.scores.total, settings.failUnder, io);
  } finally {
    process.off('SIGINT', onInterrupt);
  }
}
