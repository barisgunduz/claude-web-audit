import { healthRowsHtml, speedBarsHtml } from './blocks.js';
import { gaugeSvg } from './components.js';
import { esc, htmlDocument } from './html.js';
import { fillText, formatDelta, type ReportModel } from './model.js';
import { stylesheet } from './theme.js';

function figure(value: number, caption: string): string {
  return `<div class="figure"><span class="value">${value}</span><span class="caption">${esc(caption)}</span></div>`;
}

/** The one-screen summary, 1920 by 1080. */
/** The total against the earlier audit. A total that cannot be compared says so and shows no number. */
function compareLine(model: ReportModel): string {
  if (model.comparison === null) return '';
  const { delta } = model.comparison.total;
  const params = { date: model.comparison.previous.date };
  const text =
    delta === null
      ? fillText(model.t('card.compareNone'), params)
      : fillText(model.t('card.compare'), { ...params, delta: formatDelta(delta) });
  return `<div class="coverage">${esc(text)}</div>`;
}

export function cardHtml(model: ReportModel): string {
  const { t } = model;
  const totalText = model.total === null ? t('report.summary.notScored') : undefined;
  const prepared =
    model.preparedBy === ''
      ? ''
      : `<div>${esc(fillText(t('report.cover.preparedBy'), { name: model.preparedBy }))}</div>`;
  const body = `
<div class="top">
  <div><h1>${esc(t('card.title'))}</h1><div class="domain">${esc(model.domain)}</div></div>
  <div class="meta"><div>${esc(model.date)}</div>${prepared}</div>
</div>
<div class="columns">
  <section id="card-score" class="panel hero">
    <h2>${esc(t('card.score'))}</h2>
    ${gaugeSvg(model.total, { size: 340, stroke: 34, ...(totalText !== undefined && { center: totalText }) })}
    <div class="coverage">${esc(t('report.summary.coverage'))}: ${model.coverage}%</div>${compareLine(model)}
  </section>
  <section id="card-health" class="panel">
    <h2>${esc(t('card.health'))}</h2>
    ${healthRowsHtml(model)}
  </section>
  <section id="card-speed" class="panel">
    <h2>${esc(t('card.speedMobile'))}</h2>
    ${speedBarsHtml(model)}
  </section>
</div>
<div class="bottom">
  ${figure(model.counts.critical + model.counts.important, t('card.figure.issues'))}
  ${figure(model.counts.improvement, t('card.figure.improvements'))}
  ${figure(model.pagesCrawled, t('card.figure.pages'))}
</div>`;
  return htmlDocument(model.language, t('card.title'), stylesheet('card'), body);
}
