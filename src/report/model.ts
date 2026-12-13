import type { Comparison, ScoreChange } from '../compare/types.js';
import type { Settings } from '../config/types.js';
import { describeMethod } from '../engines/measure.js';
import type { FormFactor, MetricName } from '../engines/types.js';
import { buildFixTasks, type FixTask } from '../fixplan/index.js';
import type { AuditRun } from '../audit/run.js';
import { createTranslator, type Translate } from '../i18n/index.js';
import { renderFinding } from '../i18n/messages.js';
import { translateReason } from '../i18n/reasons.js';
import type { Severity } from '../model/finding.js';
import { formatMetric, metricLimits, rateMetric, type Rating } from '../modules/speed/rating.js';
import { sortFindings, type ModuleScore } from '../scoring/index.js';

export const METRIC_NAMES: readonly MetricName[] = ['fcp', 'lcp', 'tbt', 'cls', 'speedIndex'];
export const METRIC_SHORT: Readonly<Record<MetricName, string>> = {
  fcp: 'FCP',
  lcp: 'LCP',
  tbt: 'TBT',
  cls: 'CLS',
  speedIndex: 'SI',
};
const EVIDENCE_PER_FINDING = 5;

export interface ReportFinding {
  code: string;
  severity: Severity;
  message: string;
  evidence: string[];
  /** Evidence items that are not listed here. */
  hidden: number;
}

export interface ReportModule extends ModuleScore {
  label: string;
  findingList: ReportFinding[];
}

export interface SpeedMetric {
  name: MetricName;
  label: string;
  value: number;
  display: string;
  rating: Rating;
  good: number;
  poor: number;
}

export interface SpeedRow {
  url: string;
  strategy: FormFactor;
  performance: number | null;
  engine: string;
  metrics: SpeedMetric[];
}

export interface ReportModel {
  language: string;
  t: Translate;
  domain: string;
  date: string;
  version: string;
  preparedBy: string;
  total: number | null;
  coverage: number;
  partialModules: ReportModule[];
  notMeasuredModules: ReportModule[];
  modules: ReportModule[];
  counts: Record<Severity, number>;
  pagesCrawled: number;
  durationSeconds: string;
  pageLimitReached: boolean;
  /** True when the crawl was stopped before it finished, for example with Ctrl+C. */
  crawlStopped: boolean;
  speed: {
    measured: boolean;
    reason: string | undefined;
    statement: string | undefined;
    rows: SpeedRow[];
  };
  axeVersion: string | undefined;
  topFindings: ReportFinding[];
  tasks: FixTask[];
  /** The change since an earlier audit. Null when no comparison was asked for or possible. */
  comparison: Comparison | null;
}

function speedRows(run: AuditRun): SpeedRow[] {
  return (run.lab?.pages ?? []).flatMap((page): SpeedRow[] => {
    const result = page.result;
    if (!result) return [];
    const metrics = METRIC_NAMES.flatMap((name): SpeedMetric[] => {
      const metric = result.metrics[name];
      if (!metric) return [];
      const limits = metricLimits(name, page.strategy);
      return [
        {
          name,
          label: METRIC_SHORT[name],
          value: metric.value,
          display: formatMetric(metric),
          rating: rateMetric(name, page.strategy, metric.value),
          ...limits,
        },
      ];
    });
    return [
      {
        url: page.url,
        strategy: page.strategy,
        performance: result.categories.performance,
        engine: page.engine ?? result.engine,
        metrics,
      },
    ];
  });
}

/** Everything the report, the card and the social images show. It is built from the same data as audit.json. */
export function buildReportModel(
  run: AuditRun,
  settings: Settings,
  version: string,
  date: Date,
  comparison?: Comparison,
): ReportModel {
  const t = createTranslator(settings.language);
  const { scores } = run;
  const message = (finding: Parameters<typeof renderFinding>[0]): string =>
    renderFinding(finding, t);
  const sorted = sortFindings(
    run.modules.flatMap((result) => result.findings),
    scores.weights,
  );
  const toReportFinding = (finding: (typeof sorted)[number]): ReportFinding => ({
    code: finding.code,
    severity: finding.severity,
    message: message(finding),
    evidence: finding.evidence.slice(0, EVIDENCE_PER_FINDING),
    hidden: Math.max(
      0,
      Number(finding.data.count ?? finding.evidence.length) - EVIDENCE_PER_FINDING,
    ),
  });
  const modules: ReportModule[] = scores.modules.map((entry) => ({
    ...entry,
    reason: entry.reason === null ? null : translateReason(entry.reason, settings.language, t),
    label: t(`module.${entry.module}`),
    findingList: sorted.filter((finding) => finding.module === entry.module).map(toReportFinding),
  }));
  const counts: Record<Severity, number> = { critical: 0, important: 0, improvement: 0 };
  for (const finding of sorted) counts[finding.severity] += 1;
  const rows = speedRows(run);
  const speedEntry = scores.modules.find((entry) => entry.module === 'speed');
  const speedReason = speedEntry?.reason ?? run.lab?.reason ?? undefined;
  const axeFact = run.modules.find((result) => result.module === 'a11y')?.facts.axeVersion;
  const axeVersion = typeof axeFact === 'string' ? axeFact : undefined;

  return {
    language: settings.language,
    t,
    domain: run.crawl.host.canonicalHost,
    date: date.toISOString().slice(0, 10),
    version,
    preparedBy: settings.preparedBy,
    total: scores.total,
    coverage: scores.coverage,
    modules,
    partialModules: modules.filter((entry) => entry.partial),
    notMeasuredModules: modules.filter((entry) => entry.score === null),
    counts,
    pagesCrawled: run.crawl.pages.length,
    durationSeconds: (run.crawl.durationMs / 1000).toFixed(1),
    pageLimitReached: run.crawl.limits.pagesCapReached,
    crawlStopped: run.crawl.limits.stopped,
    speed: {
      measured: rows.length > 0 && speedEntry?.score !== null && speedEntry !== undefined,
      reason:
        speedReason === undefined ? undefined : translateReason(speedReason, settings.language, t),
      statement: run.lab ? describeMethod(run.lab.method) : undefined,
      rows,
    },
    axeVersion,
    topFindings: sorted.slice(0, 5).map(toReportFinding),
    tasks: buildFixTasks(run.modules, scores.weights),
    comparison: comparison ?? null,
  };
}

/** Fills {name} in a translated text. */
export function fillText(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = values[name];
    return value === undefined ? placeholder : String(value);
  });
}

/** The change of one module, or undefined when there is no comparison or the module is unknown. */
export function moduleChange(model: ReportModel, module: string): ScoreChange | undefined {
  return model.comparison?.modules.find((entry) => entry.module === module)?.score;
}

/** A delta as text with its sign, such as +3, -2 or 0. */
export function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : `${delta}`;
}
