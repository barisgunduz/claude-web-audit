import { barHtml, scoreTone, type Tone } from './components.js';
import { esc } from './html.js';
import { formatDelta, moduleChange, type ReportModel, type SpeedRow } from './model.js';

/** The small change next to a score. Nothing is shown without an earlier score or when the score did not change. */
export function deltaHtml(change: { delta: number | null } | undefined): string {
  if (change === undefined || change.delta === null || change.delta === 0) return '';
  const direction = change.delta > 0 ? 'up' : 'down';
  return `<span class="delta delta-${direction}">${formatDelta(change.delta)}</span>`;
}

/** One row per module: name, bar and score. A module without a score says so and has an empty bar. */
export function healthRowsHtml(model: ReportModel): string {
  const rows = model.modules.map((entry) => {
    const off = entry.score === null;
    const value = off
      ? `<span class="value small">${esc(model.t('status.notMeasured'))}</span>`
      : `<span class="value tone-text tone-${scoreTone(entry.score)}">${entry.score}${entry.partial ? '*' : ''}${deltaHtml(moduleChange(model, entry.module))}</span>`;
    return `<div class="row${off ? ' off' : ''}"><span class="name">${esc(entry.label)}</span>${barHtml((entry.score ?? 0) / 100, scoreTone(entry.score))}${value}</div>`;
  });
  const partial =
    model.partialModules.length > 0
      ? `<p class="legend">* ${esc(model.t('status.partial'))}</p>`
      : '';
  return `<div class="rows">${rows.join('')}</div>${partial}`;
}

/** The row for the mobile speed bars: the first mobile result, which is the home page. */
export function mobileSpeedRow(model: ReportModel): SpeedRow | undefined {
  return model.speed.rows.find((row) => row.strategy === 'mobile') ?? model.speed.rows.at(0);
}

/** A bar per metric with a tick at the good limit. A value above the target is drawn in the accent color. */
export function speedBarsHtml(model: ReportModel): string {
  const row = mobileSpeedRow(model);
  if (!row || row.metrics.length === 0) {
    return `<p class="muted">${esc(model.t('card.speedNotMeasured'))}</p>`;
  }
  const bars = row.metrics.map((metric) => {
    const scaleMax = metric.poor * 1.5;
    const tone: Tone = metric.rating === 'good' ? 'ok' : 'bad';
    return `<div class="speed-row"><span class="name">${esc(metric.label)}</span>${barHtml(metric.value / scaleMax, tone, metric.good / scaleMax)}<span class="value tone-text tone-${tone}">${esc(metric.display)}</span></div>`;
  });
  return `<div class="speed-rows">${bars.join('')}</div><p class="legend"><span class="tick-sample"></span>${esc(model.t('card.target'))}</p>`;
}
