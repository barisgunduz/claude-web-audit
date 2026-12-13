import { esc } from './html.js';

export type Tone = 'ok' | 'warn' | 'bad' | 'none';

/** 90 and above is ok, 50 to 89 warns, below 50 is highlighted in the accent color. */
export function scoreTone(score: number | null): Tone {
  if (score === null) return 'none';
  if (score >= 90) return 'ok';
  return score >= 50 ? 'warn' : 'bad';
}

export interface GaugeOptions {
  size: number;
  stroke: number;
  /** Text in the middle. Defaults to the score. */
  center?: string;
}

/** A ring gauge from 0 to 100. A score of null draws an empty ring, never a zero. */
export function gaugeSvg(score: number | null, options: GaugeOptions): string {
  const { size, stroke } = options;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = score === null ? 0 : (Math.min(Math.max(score, 0), 100) / 100) * circumference;
  const middle = size / 2;
  const text = options.center ?? (score === null ? '-' : String(score));
  const fontSize = Math.round(size * (text.length > 3 ? 0.14 : 0.3));
  return `<svg class="gauge tone-${scoreTone(score)}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(text)}">
<circle class="track" cx="${middle}" cy="${middle}" r="${radius}" fill="none" stroke-width="${stroke}"/>
<circle class="arc" cx="${middle}" cy="${middle}" r="${radius}" fill="none" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${filled.toFixed(2)} ${circumference.toFixed(2)}" transform="rotate(-90 ${middle} ${middle})"/>
<text x="${middle}" y="${middle}" text-anchor="middle" dominant-baseline="central" font-size="${fontSize}">${esc(text)}</text>
</svg>`;
}

/** A bar for a ratio from 0 to 1, with an optional target tick at its own ratio. */
export function barHtml(ratio: number, tone: Tone, tick?: number): string {
  const width = Math.min(Math.max(ratio, 0), 1) * 100;
  const tickHtml =
    tick === undefined
      ? ''
      : `<span class="tick" style="left:${(Math.min(Math.max(tick, 0), 1) * 100).toFixed(2)}%"></span>`;
  return `<div class="bar tone-${tone}"><span class="fill" style="width:${width.toFixed(2)}%"></span>${tickHtml}</div>`;
}

export function pillHtml(text: string, tone: Tone): string {
  return `<span class="pill tone-${tone}">${esc(text)}</span>`;
}
