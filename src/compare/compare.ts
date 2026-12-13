import { MODULE_NAMES } from '../modules/names.js';
import type {
  Caveat,
  Comparison,
  FindingCountChange,
  FindingRef,
  ModuleChange,
  ScoreChange,
  SpeedChange,
  StoredAudit,
  StoredFinding,
  StoredModule,
} from './types.js';

const SEVERITY_RANK = { critical: 0, important: 1, improvement: 2 } as const;

function scoreChange(before: number | null, now: number | null): ScoreChange {
  return { before, now, delta: before !== null && now !== null ? now - before : null };
}

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

function caveats(before: StoredAudit, now: StoredAudit): Caveat[] {
  const found: Caveat[] = [];
  const add = (code: Caveat['code'], detail: string): void => {
    found.push({ code, detail });
  };
  if (before.toolVersion !== now.toolVersion) {
    add(
      'toolVersion',
      `The audits come from tool versions ${before.toolVersion} and ${now.toolVersion}, so the scoring may differ.`,
    );
  }
  if (!sameList(before.engines, now.engines)) {
    add(
      'engine',
      `The speed engine differs (${before.engines.join(', ') || 'none'} before, ${now.engines.join(', ') || 'none'} now).`,
    );
  }
  if (!sameList(before.lighthouseVersions, now.lighthouseVersions)) {
    add(
      'lighthouseVersion',
      `The Lighthouse version differs (${before.lighthouseVersions.join(', ') || 'none'} before, ${now.lighthouseVersions.join(', ') || 'none'} now).`,
    );
  }
  if (before.runsPerPage !== now.runsPerPage) {
    add(
      'runs',
      `The runs per page differ (${before.runsPerPage ?? 'none'} before, ${now.runsPerPage ?? 'none'} now).`,
    );
  }
  if (before.config.strategy !== now.config.strategy) {
    add('strategy', 'The speed strategy differs.');
  }
  if (before.config.speedPages !== now.config.speedPages) {
    add('speedPages', 'The number of pages measured for speed differs.');
  }
  const beforeWeights = JSON.stringify(Object.entries(before.weights).sort());
  const nowWeights = JSON.stringify(Object.entries(now.weights).sort());
  if (beforeWeights !== nowWeights)
    add('weights', 'The module weights differ, so the totals are not comparable.');
  const measured = (audit: StoredAudit): string[] =>
    audit.modules.filter((entry) => entry.score !== null).map((entry) => entry.module);
  if (!sameList(measured(before), measured(now))) {
    add('modules', 'The set of modules that were measured differs.');
  }
  if (before.pageLimitReached !== now.pageLimitReached) {
    add(
      'pageLimit',
      'The page limit was reached in only one of the audits, so the crawled pages differ.',
    );
  }
  return found;
}

function refOf(finding: StoredFinding): FindingRef {
  return {
    module: finding.module,
    code: finding.code,
    severity: finding.severity,
    count: finding.count,
  };
}

const keyOf = (finding: StoredFinding): string => `${finding.module}:${finding.code}`;

function order(a: FindingRef, b: FindingRef): number {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    MODULE_NAMES.indexOf(a.module) - MODULE_NAMES.indexOf(b.module) ||
    a.code.localeCompare(b.code)
  );
}

function findingChanges(
  before: StoredAudit,
  now: StoredAudit,
): Pick<Comparison, 'resolved' | 'added' | 'changed' | 'unconfirmed'> {
  const modulesBefore = new Map<string, StoredModule>(
    before.modules.map((entry) => [entry.module, entry]),
  );
  const modulesNow = new Map<string, StoredModule>(
    now.modules.map((entry) => [entry.module, entry]),
  );
  const findingsNow = new Map(
    now.modules.flatMap((entry) => entry.findings).map((f) => [keyOf(f), f]),
  );
  const findingsBefore = new Map(
    before.modules.flatMap((entry) => entry.findings).map((f) => [keyOf(f), f]),
  );
  const resolved: FindingRef[] = [];
  const unconfirmed: FindingRef[] = [];
  const added: FindingRef[] = [];
  const changed: FindingCountChange[] = [];

  for (const [key, previous] of findingsBefore) {
    const current = findingsNow.get(key);
    if (current) {
      if (current.count !== previous.count)
        changed.push({ ...refOf(current), before: previous.count });
      continue;
    }
    // A finding is only gone when its module was fully measured this time.
    if (modulesNow.get(previous.module)?.status === 'measured') resolved.push(refOf(previous));
    else unconfirmed.push(refOf(previous));
  }
  for (const [key, current] of findingsNow) {
    if (findingsBefore.has(key)) continue;
    // A finding in a module that was not measured before is not new, it was not seen.
    if (modulesBefore.get(current.module)?.score !== null && modulesBefore.has(current.module)) {
      added.push(refOf(current));
    }
  }
  return {
    resolved: resolved.sort(order),
    added: added.sort(order),
    changed: changed.sort(order),
    unconfirmed: unconfirmed.sort(order),
  };
}

function speedChanges(before: StoredAudit, now: StoredAudit): SpeedChange[] {
  const previous = new Map(
    before.speedMetrics.map((m) => [`${m.strategy}|${m.url}|${m.metric}`, m]),
  );
  return now.speedMetrics.flatMap((metric): SpeedChange[] => {
    const old = previous.get(`${metric.strategy}|${metric.url}|${metric.metric}`);
    if (!old) return [];
    return [
      {
        strategy: metric.strategy,
        url: metric.url,
        metric: metric.metric,
        before: old.value,
        now: metric.value,
        beforeDisplay: old.display,
        nowDisplay: metric.display,
      },
    ];
  });
}

/**
 * Compares two audits of the same site. A module without a score has no change, it is shown as
 * not measured and never as a drop to zero. Both inputs come from audit.json files.
 */
export function compareAudits(before: StoredAudit, now: StoredAudit): Comparison {
  const names = MODULE_NAMES.filter(
    (name) =>
      before.modules.some((m) => m.module === name) || now.modules.some((m) => m.module === name),
  );
  const modules: ModuleChange[] = names.map((name) => {
    const old = before.modules.find((entry) => entry.module === name);
    const current = now.modules.find((entry) => entry.module === name);
    return {
      module: name,
      score: scoreChange(old?.score ?? null, current?.score ?? null),
      statusBefore: old?.status ?? null,
      statusNow: current?.status ?? null,
    };
  });
  return {
    previous: { date: before.date, toolVersion: before.toolVersion },
    total: scoreChange(before.total, now.total),
    coverage: { before: before.coverage, now: now.coverage },
    modules,
    ...findingChanges(before, now),
    speed: speedChanges(before, now),
    caveats: caveats(before, now),
  };
}
