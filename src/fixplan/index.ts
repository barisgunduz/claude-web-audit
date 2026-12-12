import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AuditRun } from '../audit/run.js';
import { buildFixTasks } from './build.js';
import { renderFixPlan } from './render.js';

export { buildFixTasks, hasTaskSpec, priorityFor, unmeasuredNotes } from './build.js';
export { renderFixPlan } from './render.js';
export type { FixTask, Priority, TaskSpec } from './types.js';

/** Writes FIX_PLAN.md into the folder of the audit and returns its path. */
export async function writeFixPlan(
  run: AuditRun,
  version: string,
  folder: string,
): Promise<string> {
  const tasks = buildFixTasks(run.modules, run.scores.weights);
  const text = renderFixPlan({
    domain: run.crawl.host.canonicalHost,
    version,
    tasks,
    scores: run.scores,
  });
  await mkdir(folder, { recursive: true });
  const file = join(folder, 'FIX_PLAN.md');
  await writeFile(file, text, 'utf8');
  return file;
}
