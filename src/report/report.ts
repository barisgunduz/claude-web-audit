import type { FindingRef } from '../compare/types.js';
import { barHtml, gaugeSvg, pillHtml, scoreTone } from './components.js';
import { esc, htmlDocument } from './html.js';
import {
  fillText,
  formatDelta,
  moduleChange,
  type ReportFinding,
  type ReportModel,
  type ReportModule,
} from './model.js';
import { stylesheet } from './theme.js';
import type { Priority } from '../fixplan/index.js';

const PRIORITIES: readonly Priority[] = ['P0', 'P1', 'P2', 'P3'];
const TASKS_PER_PRIORITY = 8;
const SEVERITY_TONE = { critical: 'bad', important: 'warn', improvement: 'none' } as const;

function severityPill(model: ReportModel, finding: ReportFinding): string {
  return pillHtml(model.t(`severity.${finding.severity}`), SEVERITY_TONE[finding.severity]);
}

function findingHtml(model: ReportModel, finding: ReportFinding): string {
  const evidence = finding.evidence.map((item) => `<li>${esc(item)}</li>`).join('');
  const more =
    finding.hidden > 0
      ? `<li>${esc(fillText(model.t('report.findings.more'), { count: finding.hidden }))}</li>`
      : '';
  return `<div class="finding">
<div class="head"><span class="code">${esc(finding.code)}</span>${severityPill(model, finding)}<span>${esc(finding.message)}</span></div>
${evidence === '' ? '' : `<ul class="evidence">${evidence}${more}</ul>`}
</div>`;
}

function statusText(model: ReportModel, entry: ReportModule): string {
  if (entry.score === null) return model.t('status.notMeasured');
  return entry.partial ? model.t('status.partial') : model.t('status.measured');
}

function scoreCell(entry: ReportModule): string {
  if (entry.score === null) return '<span class="muted">-</span>';
  return `<strong class="tone-text tone-${scoreTone(entry.score)}">${entry.score}</strong>`;
}

function cover(model: ReportModel): string {
  const { t } = model;
  const center = model.total === null ? t('report.summary.notScored') : undefined;
  const prepared =
    model.preparedBy === ''
      ? ''
      : `<div>${esc(fillText(t('report.cover.preparedBy'), { name: model.preparedBy }))}</div>`;
  return `<section id="cover" class="page cover">
<div>
<div class="rule"></div>
<h1>${esc(t('report.title'))}</h1>
<div class="domain">${esc(model.domain)}</div>
<div class="meta"><div>${esc(fillText(t('report.cover.date'), { date: model.date }))}</div>${prepared}</div>
</div>
<div class="score">
${gaugeSvg(model.total, { size: 200, stroke: 22, ...(center !== undefined && { center }) })}
<div><div class="label">${esc(t('report.summary.total'))}</div><div class="label">${esc(t('report.summary.coverage'))}: ${model.coverage}%</div></div>
</div>
</section>`;
}

function summary(model: ReportModel): string {
  const { t } = model;
  const figures = [
    [
      model.total === null ? t('report.summary.notScored') : `${model.total}`,
      t('report.summary.total'),
    ],
    [model.counts.critical, t('severity.critical')],
    [model.counts.important, t('severity.important')],
    [model.counts.improvement, t('severity.improvement')],
    [model.pagesCrawled, t('report.summary.pagesCrawled')],
  ] as const;
  const warning =
    model.partialModules.length + model.notMeasuredModules.length > 0
      ? `<div class="notice">${esc(t('report.summary.partialWarning'))}</div>`
      : '';
  const top =
    model.topFindings.length === 0
      ? `<p>${esc(t('report.summary.noFindings'))}</p>`
      : model.topFindings.map((finding) => findingHtml(model, finding)).join('');
  return `<section id="executive-summary" class="page">
<h2>${esc(t('report.summary.title'))}</h2>
<div class="figures">${figures.map(([value, caption]) => `<div class="figure"><div class="value">${value}</div><div class="caption">${esc(caption)}</div></div>`).join('')}</div>
<p class="muted">${esc(`${t('report.summary.coverage')}: ${model.coverage}%. ${t('report.summary.coverageNote')}`)}</p>
${warning}
<h3>${esc(t('report.summary.topFindings'))}</h3>
${top}
</section>`;
}

function beforeAndChange(model: ReportModel, entry: ReportModule): string {
  if (model.comparison === null) return '';
  const change = moduleChange(model, entry.module);
  if (!change) return '<td></td><td></td>';
  const before =
    change.before === null ? model.t('report.compare.notMeasured') : `${change.before}`;
  const delta = change.delta === null ? '' : formatDelta(change.delta);
  return `<td class="num">${esc(before)}</td><td class="num">${esc(delta)}</td>`;
}

function moduleTable(model: ReportModel): string {
  const { t } = model;
  const compared = model.comparison !== null;
  const rows = model.modules.map(
    (entry) => `<tr>
<td><strong>${esc(entry.label)}</strong></td>
<td class="num">${scoreCell(entry)}</td>
${beforeAndChange(model, entry)}
<td>${barHtml((entry.score ?? 0) / 100, scoreTone(entry.score))}</td>
<td>${esc(statusText(model, entry))}</td>
<td class="num">${entry.weight}</td>
<td class="num">${entry.findings.critical} / ${entry.findings.important} / ${entry.findings.improvement}</td>
<td>${entry.reason === null ? '' : esc(entry.reason)}</td>
</tr>`,
  );
  return `<section id="module-scores" class="page">
<h2>${esc(t('report.modules.title'))}</h2>
<table>
<tr><th>${esc(t('report.col.module'))}</th><th class="num">${esc(t('report.col.score'))}</th>${compared ? `<th class="num">${esc(t('report.compare.before'))}</th><th class="num">${esc(t('report.compare.change'))}</th>` : ''}<th style="width:22%"></th><th>${esc(t('report.col.status'))}</th><th class="num">${esc(t('report.col.weight'))}</th><th class="num">${esc(t('severity.critical'))} / ${esc(t('severity.important'))} / ${esc(t('severity.improvement'))}</th><th>${esc(t('report.col.note'))}</th></tr>
${rows.join('')}
</table>
</section>`;
}

function findingList(model: ReportModel, title: string, list: readonly FindingRef[]): string {
  if (list.length === 0) return '';
  const label = (name: string): string =>
    model.modules.find((entry) => entry.module === name)?.label ?? name;
  const items = list.map(
    (f) => `<li>${esc(`${f.code}, ${model.t(`severity.${f.severity}`)}, ${label(f.module)}`)}</li>`,
  );
  return `<h3>${esc(title)}</h3><ul>${items.join('')}</ul>`;
}

/** What changed since the earlier audit. Findings of a module that was not fully measured are never called resolved. */
function changes(model: ReportModel): string {
  const { comparison, t } = model;
  if (comparison === null) return '';
  const { resolved, added, changed, unconfirmed, caveats } = comparison;
  const none = resolved.length + added.length + changed.length + unconfirmed.length === 0;
  const counts = changed.map(
    (f) =>
      `<li>${esc(fillText(t('report.compare.changedLine'), { code: f.code, before: f.before, count: f.count }))}</li>`,
  );
  const warnings =
    caveats.length === 0
      ? ''
      : `<div class="notice">${esc(t('report.compare.caveats'))}<ul>${caveats.map((c) => `<li>${esc(t(`report.caveat.${c.code}`))}</li>`).join('')}</ul></div>`;
  return `<section id="changes" class="page">
<h2>${esc(fillText(t('report.compare.title'), { date: comparison.previous.date }))}</h2>
${warnings}
${none ? `<p>${esc(t('report.compare.none'))}</p>` : ''}
${findingList(model, t('report.compare.resolved'), resolved)}
${findingList(model, t('report.compare.added'), added)}
${counts.length > 0 ? `<h3>${esc(t('report.compare.changed'))}</h3><ul>${counts.join('')}</ul>` : ''}
${findingList(model, t('report.compare.unconfirmed'), unconfirmed)}
</section>`;
}

function speed(model: ReportModel): string {
  const { t } = model;
  const head = `<h2>${esc(t('report.speed.title'))}</h2>`;
  if (!model.speed.measured) {
    const reason = model.speed.reason ?? '';
    return `<section id="speed" class="page">${head}<div class="notice">${esc(fillText(t('report.speed.notMeasured'), { reason }))}</div></section>`;
  }
  const rows = model.speed.rows.map((row) => {
    const metrics = row.metrics
      .map((metric) => `<td class="num rating-${metric.rating}">${esc(metric.display)}</td>`)
      .join('');
    return `<tr><td>${esc(row.url)}</td><td>${esc(t(`strategy.${row.strategy}`))}</td><td class="num"><strong>${row.performance ?? '-'}</strong></td>${metrics}</tr>`;
  });
  const metricHead = (model.speed.rows[0]?.metrics ?? [])
    .map((metric) => `<th class="num">${esc(metric.label)}</th>`)
    .join('');
  return `<section id="speed" class="page">${head}
<p class="lead">${esc(model.speed.statement ?? '')}</p>
<table class="speed-table">
<tr><th>${esc(t('report.col.page'))}</th><th>${esc(t('report.col.strategy'))}</th><th class="num">${esc(t('report.col.performance'))}</th>${metricHead}</tr>
${rows.join('')}
</table>
<p class="muted" style="margin-top:8px">${esc(t('report.speed.targetNote'))}</p>
</section>`;
}

function findingsByModule(model: ReportModel): string {
  const { t } = model;
  const parts = model.modules.map((entry) => {
    const note =
      entry.score === null
        ? `<p class="muted">${esc(t('report.findings.notMeasured'))}${entry.reason === null ? '' : ` ${esc(entry.reason)}`}</p>`
        : entry.findingList.length > 0
          ? entry.findingList.map((finding) => findingHtml(model, finding)).join('')
          : `<p class="muted">${esc(entry.partial ? t('report.findings.nonePartial') : t('report.findings.none'))}</p>`;
    return `<div class="module-head"><h3>${esc(entry.label)}</h3><span>${scoreCell(entry)}</span></div>${note}`;
  });
  return `<section id="findings" class="page"><h2>${esc(t('report.findings.title'))}</h2>${parts.join('')}</section>`;
}

function priorities(model: ReportModel): string {
  const { t } = model;
  const groups = PRIORITIES.map((priority) => {
    const tasks = model.tasks.filter((task) => task.priority === priority);
    if (tasks.length === 0) return '';
    const shown = tasks.slice(0, TASKS_PER_PRIORITY).map((task) => {
      const input = task.needsUserInput
        ? ` <span class="muted">(${esc(t('report.priorities.input'))})</span>`
        : '';
      return `<li><span class="task-id">${esc(task.id)}</span>${esc(task.title)}${input}</li>`;
    });
    const more =
      tasks.length > TASKS_PER_PRIORITY
        ? `<li class="muted">${esc(fillText(t('report.priorities.more'), { count: tasks.length - TASKS_PER_PRIORITY }))}</li>`
        : '';
    return `<h3>${esc(t(`report.priority.${priority}`))}</h3><ul class="plain">${shown.join('')}${more}</ul>`;
  }).join('');
  return `<section id="priorities" class="page"><h2>${esc(t('report.priorities.title'))}</h2><p class="lead muted">${esc(t('report.priorities.intro'))}</p>${groups === '' ? `<p>${esc(t('report.priorities.none'))}</p>` : groups}</section>`;
}

function methodAndLimits(model: ReportModel): string {
  const { t } = model;
  const lines = [
    fillText(t('report.method.crawl'), {
      pages: model.pagesCrawled,
      seconds: model.durationSeconds,
    }),
    ...(model.crawlStopped ? [t('report.method.stopped')] : []),
    ...(model.pageLimitReached ? [t('report.method.pageLimit')] : []),
    ...(model.speed.statement === undefined
      ? []
      : [fillText(t('report.method.speed'), { statement: model.speed.statement })]),
    ...(model.axeVersion === undefined
      ? []
      : [fillText(t('report.method.axe'), { version: model.axeVersion })]),
    t('report.method.scoring'),
  ];
  const limits = [
    t('report.limits.automated'),
    t('report.limits.lab'),
    t('report.limits.heuristic'),
  ];
  const unmeasured = [...model.notMeasuredModules, ...model.partialModules];
  const list =
    unmeasured.length === 0
      ? `<p>${esc(t('report.notMeasured.none'))}</p>`
      : `<ul class="plain">${unmeasured.map((entry) => `<li><strong>${esc(entry.label)}</strong>: ${esc(statusText(model, entry))}${entry.reason === null ? '' : `. ${esc(entry.reason)}`}</li>`).join('')}</ul>`;
  return `<section id="method" class="page">
<h2>${esc(t('report.method.title'))}</h2>
${lines.map((line) => `<p class="lead">${esc(line)}</p>`).join('')}
<h3>${esc(t('report.limits.title'))}</h3>
<ul class="plain">${limits.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
<h3>${esc(t('report.notMeasured.title'))}</h3>
${list}
</section>`;
}

/** The full report, as one HTML document that Chrome turns into report.pdf. */
export function reportHtml(model: ReportModel): string {
  const body = [
    cover(model),
    summary(model),
    moduleTable(model),
    changes(model),
    speed(model),
    findingsByModule(model),
    priorities(model),
    methodAndLimits(model),
  ].join('\n');
  return htmlDocument(
    model.language,
    `${model.t('report.title')} ${model.domain}`,
    stylesheet('report'),
    body,
  );
}

/** The footer of every PDF page. It uses the template markup of Chrome and system fonts. */
export function reportFooter(model: ReportModel): string {
  const text = esc(
    fillText(model.t('report.footer'), { version: model.version, domain: model.domain }),
  );
  return `<div style="width:100%;font-size:8px;color:#6b7280;padding:0 14mm;display:flex;justify-content:space-between;font-family:system-ui,sans-serif"><span>${text}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
}
