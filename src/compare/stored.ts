import { ConfigError, validateConfig } from '../config/validate.js';
import type { CwaConfig } from '../config/types.js';
import { SEVERITIES, type Severity } from '../model/finding.js';
import { isModuleName, type ModuleName } from '../modules/names.js';
import type {
  StoredAudit,
  StoredFinding,
  StoredModule,
  StoredSpeedMetric,
  StoredStatus,
  StoredTask,
} from './types.js';

/** The only schema version this code reads. */
export const READABLE_SCHEMA = '1';
/** A stored audit above this size is refused. A real one is well below it. */
export const MAX_AUDIT_BYTES = 20 * 1024 * 1024;
/** What a domain, a version or an engine name may look like. These values are printed. */
const HOST_NAME = /^[A-Za-z0-9.-]{1,253}$/;
const LABEL = /^[A-Za-z0-9._+-]{1,64}$/;
const FINDING_CODE = /^[A-Z0-9]{2,6}-\d{3}$/;
const STATUSES: readonly StoredStatus[] = ['measured', 'partial', 'not_measured'];
const METRICS = ['fcp', 'lcp', 'tbt', 'cls', 'speedIndex'];

export class StoredAuditError extends Error {
  override readonly name = 'StoredAuditError';
}

type Obj = Readonly<Record<string, unknown>>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function bad(what: string): never {
  throw new StoredAuditError(`The audit file is not valid: ${what}.`);
}

function obj(value: unknown, what: string): Obj {
  return isObject(value) ? value : bad(`${what} is missing`);
}

function str(value: unknown, what: string): string {
  return typeof value === 'string' ? value : bad(`${what} must be text`);
}

function num(value: unknown, what: string): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : bad(`${what} must be a number`);
}

function nullableNum(value: unknown, what: string): number | null {
  return value === null || value === undefined ? null : num(value, what);
}

function labelled(value: unknown, pattern: RegExp, what: string): string {
  return typeof value === 'string' && pattern.test(value) ? value : bad(`${what} is not valid`);
}

function arr(value: unknown, what: string): unknown[] {
  return Array.isArray(value) ? value : bad(`${what} must be a list`);
}

function moduleName(value: unknown, what: string): ModuleName {
  return typeof value === 'string' && isModuleName(value)
    ? value
    : bad(`${what} is not a known module`);
}

function readFinding(value: unknown, module: ModuleName): StoredFinding {
  const item = obj(value, 'a finding');
  const severity = item.severity;
  if (typeof severity !== 'string' || !(SEVERITIES as readonly string[]).includes(severity)) {
    bad('a finding has an unknown severity');
  }
  const data = isObject(item.data) ? item.data : {};
  const evidence = Array.isArray(item.evidence) ? item.evidence.length : 0;
  const count =
    typeof data.count === 'number' && Number.isFinite(data.count) ? data.count : evidence;
  return { code: str(item.code, 'a finding code'), module, severity: severity as Severity, count };
}

function readModules(root: Obj): StoredModule[] {
  const scores = new Map<string, Obj>();
  for (const entry of arr(obj(root.scores, 'scores').modules, 'scores.modules')) {
    const item = obj(entry, 'a module score');
    scores.set(moduleName(item.module, 'a module score'), item);
  }
  return arr(root.modules, 'modules').map((entry): StoredModule => {
    const item = obj(entry, 'a module');
    const module = moduleName(item.module, 'a module');
    const score = scores.get(module);
    if (!score) bad(`the scores of module ${module} are missing`);
    const status = score.status;
    if (typeof status !== 'string' || !(STATUSES as readonly string[]).includes(status)) {
      bad(`the status of module ${module} is unknown`);
    }
    return {
      module,
      status: status as StoredStatus,
      score: nullableNum(score.score, `the score of module ${module}`),
      partial: score.partial === true,
      reason: typeof score.reason === 'string' ? score.reason : null,
      findings: arr(item.findings, `the findings of module ${module}`).map((finding) =>
        readFinding(finding, module),
      ),
    };
  });
}

function readSpeedMetrics(modules: unknown): StoredSpeedMetric[] {
  const speed = arr(modules, 'modules').find(
    (entry) => isObject(entry) && entry.module === 'speed',
  );
  const lab = isObject(speed) && isObject(speed.facts) ? speed.facts.lab : undefined;
  const pages = isObject(lab) && Array.isArray(lab.pages) ? lab.pages : [];
  return pages.flatMap((page): StoredSpeedMetric[] => {
    if (!isObject(page) || !isObject(page.metrics)) return [];
    const { strategy, url } = page;
    if ((strategy !== 'mobile' && strategy !== 'desktop') || typeof url !== 'string') return [];
    return METRICS.flatMap((metric): StoredSpeedMetric[] => {
      const value = page.metrics instanceof Object ? (page.metrics as Obj)[metric] : undefined;
      if (!isObject(value) || typeof value.value !== 'number' || !Number.isFinite(value.value))
        return [];
      return [
        {
          strategy,
          url,
          metric,
          value: value.value,
          display: typeof value.display === 'string' ? value.display : String(value.value),
        },
      ];
    });
  });
}

function readTasks(value: unknown): StoredTask[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): StoredTask[] => {
    if (!isObject(entry)) return [];
    const { id, code, module, priority } = entry;
    if (typeof id !== 'string' || !/^T-\d{3,}$/.test(id)) return [];
    if (typeof code !== 'string' || !FINDING_CODE.test(code)) return [];
    if (typeof priority !== 'string' || !/^P[0-3]$/.test(priority)) return [];
    if (typeof module !== 'string' || !isModuleName(module)) return [];
    return [{ id, code, module, priority }];
  });
}

function labelList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && LABEL.test(item))
    : [];
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function readConfig(input: unknown): CwaConfig {
  try {
    return validateConfig(input);
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new StoredAuditError(`The settings in the audit file are not valid: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Reads an audit.json text. The file may come from anywhere, so every field that is used is checked
 * and an error names the problem without repeating the file content.
 */
export function parseStoredAudit(text: string): StoredAudit {
  if (Buffer.byteLength(text, 'utf8') > MAX_AUDIT_BYTES) {
    throw new StoredAuditError('The audit file is too large to read.');
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new StoredAuditError('The audit file is not valid JSON.');
  }
  const root = obj(json, 'the audit');
  const schema = root.schemaVersion;
  if (schema !== READABLE_SCHEMA) {
    throw new StoredAuditError(
      `The audit file has schema version ${typeof schema === 'string' ? schema : 'unknown'}, and this version reads ${READABLE_SCHEMA}.`,
    );
  }
  const tool = obj(root.tool, 'tool');
  const crawl = obj(root.crawl, 'crawl');
  const scores = obj(root.scores, 'scores');
  const method = isObject(root.method) ? root.method : {};
  const speedMethod = isObject(method.speed) ? method.speed : {};
  const weights: Record<string, number> = {};
  for (const [key, value] of Object.entries(obj(scores.weights, 'scores.weights'))) {
    weights[key] = num(value, `the weight of ${key}`);
  }
  const startedAt = str(crawl.startedAt, 'the crawl start');
  if (!/^\d{4}-\d{2}-\d{2}/.test(startedAt)) bad('the crawl start is not a date');
  const settings = obj(root.settings, 'settings');
  const limits = isObject(crawl.limits) ? crawl.limits : {};

  return {
    schemaVersion: schema,
    toolVersion: labelled(tool.version, LABEL, 'the tool version'),
    domain: labelled(root.domain, HOST_NAME, 'the domain'),
    date: startedAt.slice(0, 10),
    config: readConfig({
      domain: settings.domain,
      pages: settings.pages,
      delay: settings.delay,
      concurrency: settings.concurrency,
      modules: settings.modules,
      engine: settings.engine,
      strategy: settings.strategy,
      runs: settings.runs,
      speedPages: settings.speedPages,
      a11yPages: settings.a11yPages,
      thinContentWords: settings.thinContentWords,
      report_language: settings.language,
      ...(typeof settings.preparedBy === 'string' && settings.preparedBy !== ''
        ? { prepared_by: settings.preparedBy }
        : {}),
      email: { dkimSelectors: stringList(settings.dkimSelectors) },
      weights,
      outputs: settings.outputs,
    }),
    total: nullableNum(scores.total, 'the total score'),
    coverage: num(scores.coverage, 'the coverage'),
    weights,
    modules: readModules(root),
    engines: labelList(isObject(scores.speedEngine) ? scores.speedEngine.engines : []),
    lighthouseVersions: labelList(
      isObject(scores.speedEngine) ? scores.speedEngine.lighthouseVersions : [],
    ),
    runsPerPage: nullableNum(speedMethod.runsPerPage, 'the runs per page'),
    axeVersion: typeof method.axeVersion === 'string' ? method.axeVersion : null,
    pagesCrawled: Array.isArray(crawl.pages) ? crawl.pages.length : 0,
    pageLimitReached: limits.pagesCapReached === true,
    speedMetrics: readSpeedMetrics(root.modules),
    fixTasks: readTasks(root.fixTasks),
  };
}
