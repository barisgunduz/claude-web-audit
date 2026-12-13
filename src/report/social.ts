import { healthRowsHtml, speedBarsHtml } from './blocks.js';
import { gaugeSvg } from './components.js';
import { esc, htmlDocument } from './html.js';
import { fillText, type ReportModel } from './model.js';
import { stylesheet } from './theme.js';

function slide(model: ReportModel, title: string, content: string, className = ''): string {
  const prepared =
    model.preparedBy === ''
      ? ''
      : `<span>${esc(fillText(model.t('report.cover.preparedBy'), { name: model.preparedBy }))}</span>`;
  const body = `
<div class="brand">${esc(model.domain)}</div>
<h1 class="slide-title">${esc(title)}</h1>
<section class="slide-body ${className}">${content}</section>
<div class="foot"><span>${esc(model.date)}</span>${prepared}</div>`;
  return htmlDocument(model.language, title, stylesheet('social'), body);
}

/** Three 4:5 slides, 1080 by 1350: score hero, mobile speed and site health. */
export function socialHtml(model: ReportModel): [string, string, string] {
  const { t } = model;
  const center = model.total === null ? t('report.summary.notScored') : undefined;
  const hero = `
${gaugeSvg(model.total, { size: 520, stroke: 52, ...(center !== undefined && { center }) })}
<div class="domain">${esc(model.domain)}</div>
<div class="caption">${esc(t('social.caption'))}</div>
<div class="coverage">${esc(t('report.summary.coverage'))}: ${model.coverage}%</div>`;
  return [
    slide(model, t('social.caption'), hero, 'hero'),
    slide(model, t('card.speedMobile'), speedBarsHtml(model)),
    slide(model, t('card.health'), healthRowsHtml(model)),
  ];
}
