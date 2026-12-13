import { interFontFaces } from './fonts.js';

/** Colors of the default theme (SCOPE.md section 11). A theme only has to change these values. */
export interface Palette {
  ink: string;
  accent: string;
  ok: string;
  warn: string;
  tint: string;
}

export const DEFAULT_PALETTE: Palette = {
  ink: '#1c2128',
  accent: '#e4501e',
  ok: '#2e7d5b',
  warn: '#b9770e',
  tint: '#f6f5f2',
};

function variables(palette: Palette): string {
  return `:root{--ink:${palette.ink};--accent:${palette.accent};--ok:${palette.ok};--warn:${palette.warn};--tint:${palette.tint};--muted:#6b7280;--line:#dcd9d2;--paper:#ffffff;}`;
}

const BASE = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--paper);color:var(--ink);font-family:'Inter',system-ui,sans-serif;font-size:14px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1,h2,h3{font-weight:700;line-height:1.2}
.muted{color:var(--muted)}
.tone-ok{--tone:var(--ok)}.tone-warn{--tone:var(--warn)}.tone-bad{--tone:var(--accent)}.tone-none{--tone:var(--muted)}
.tone-text{color:var(--tone)}
.gauge{display:block}
.gauge .track{stroke:var(--line)}
.gauge .arc{stroke:var(--tone)}
.gauge text{font-family:'Inter',system-ui,sans-serif;fill:var(--ink);font-weight:700}
.bar{position:relative;height:var(--bar-height,14px);background:var(--tint);border-radius:7px}
.bar .fill{position:absolute;left:0;top:0;bottom:0;border-radius:7px;background:var(--tone)}
.bar .tick{position:absolute;top:-4px;bottom:-4px;width:3px;background:var(--ink);border-radius:2px}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.85em;font-weight:600;color:#fff;background:var(--tone)}
table{border-collapse:collapse;width:100%}
th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:.8em;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);font-weight:600}
td.num,th.num{text-align:right}
`;

const REPORT = `
@page{size:A4;margin:16mm 14mm 18mm 14mm}
body{font-size:11.5px}
.page{break-after:page}
.page:last-child{break-after:auto}
.cover{min-height:255mm;display:flex;flex-direction:column;justify-content:space-between;padding:10mm 0}
.cover .rule{width:56px;height:6px;background:var(--accent);border-radius:3px;margin-bottom:18px}
.cover h1{font-size:34px;margin-bottom:10px}
.cover .domain{font-size:22px;font-weight:600;color:var(--accent)}
.cover .meta{margin-top:14px;color:var(--muted);font-size:13px;line-height:1.7}
.cover .score{display:flex;align-items:center;gap:28px}
.cover .score .label{font-size:15px;color:var(--muted)}
h2{font-size:20px;margin-bottom:12px;padding-bottom:6px;border-bottom:3px solid var(--accent)}
h3{font-size:14px;margin:16px 0 6px}
.lead{margin:10px 0 14px}
.figures{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:12px 0}
.figure{background:var(--tint);border-radius:10px;padding:12px 14px}
.figure .value{font-size:24px;font-weight:700}
.figure .caption{color:var(--muted);font-size:.9em}
.notice{background:var(--tint);border-left:5px solid var(--warn);padding:10px 14px;border-radius:6px;margin:12px 0}
.finding{padding:8px 0;border-bottom:1px solid var(--line);break-inside:avoid}
.finding .head{display:flex;gap:8px;align-items:baseline}
.finding .code{font-weight:700;white-space:nowrap}
.evidence{margin:4px 0 0 0;padding-left:16px;color:var(--muted);font-size:.92em;word-break:break-all}
.module-head{display:flex;justify-content:space-between;align-items:center;margin-top:18px;break-after:avoid}
.module-head h3{margin:0}
.speed-table td,.speed-table th{padding:5px 8px}
.rating-good{color:var(--ok);font-weight:600}.rating-needs-improvement{color:var(--warn);font-weight:600}.rating-poor{color:var(--accent);font-weight:600}
ul.plain{list-style:none}
ul.plain li{padding:3px 0}
.task-id{font-weight:700;margin-right:6px}
`;

const CARD = `
@page{size:1920px 1080px;margin:0}
body{width:1920px;height:1080px;overflow:hidden;background:var(--tint);padding:56px 72px;display:flex;flex-direction:column;gap:32px}
.top{display:flex;justify-content:space-between;align-items:flex-end}
.top h1{font-size:44px}
.top .domain{font-size:30px;font-weight:600;color:var(--accent);margin-top:6px}
.top .meta{text-align:right;color:var(--muted);font-size:20px;line-height:1.5}
.columns{display:grid;grid-template-columns:520px 1fr 1fr;gap:32px;flex:1;min-height:0}
.panel{background:var(--paper);border-radius:22px;padding:32px 36px;display:flex;flex-direction:column}
.panel h2{font-size:24px;margin-bottom:22px;border:0;padding:0;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;font-weight:600}
.hero{align-items:center;justify-content:center;gap:16px}
.hero .caption{font-size:22px;color:var(--muted)}
.hero .coverage{font-size:20px;color:var(--muted)}
.rows{display:flex;flex-direction:column;gap:17px}
.row{display:grid;grid-template-columns:230px 1fr 130px;align-items:center;gap:18px;font-size:22px}
.row .name{font-weight:600}
.row .value{text-align:right;font-weight:700}
.row .value.small{font-size:17px;font-weight:600}
.delta{display:inline;margin-left:8px;font-size:15px;font-weight:600;color:var(--muted)}
.delta-up{color:var(--ok)}
.delta-down{color:var(--accent)}
.row.off .name{color:var(--muted)}
.speed-rows{display:flex;flex-direction:column;gap:26px}
.speed-row{display:grid;grid-template-columns:90px 1fr 190px;align-items:center;gap:18px;font-size:22px}
.speed-row .name{font-weight:700}
.speed-row .value{text-align:right;font-weight:700}
.speed-row .bar{--bar-height:22px}
.legend{margin-top:auto;font-size:17px;color:var(--muted);display:flex;align-items:center;gap:10px}
.legend .tick-sample{display:inline-block;width:3px;height:18px;background:var(--ink);border-radius:2px}
.bottom{display:grid;grid-template-columns:repeat(3,1fr);gap:32px}
.bottom .figure{background:var(--paper);border-radius:22px;padding:22px 32px;display:flex;align-items:baseline;gap:22px}
.bottom .figure .value{font-size:60px;font-weight:700}
.bottom .figure .caption{font-size:24px;color:var(--muted)}
`;

const SOCIAL = `
@page{size:1080px 1350px;margin:0}
body{width:1080px;height:1350px;overflow:hidden;background:var(--tint);padding:72px 72px;display:flex;flex-direction:column}
.brand{font-size:26px;font-weight:600;color:var(--accent)}
.slide-title{font-size:56px;margin:14px 0 40px}
.slide-body{flex:1;background:var(--paper);border-radius:30px;padding:48px 52px;display:flex;flex-direction:column;justify-content:center}
.hero{align-items:center;gap:26px;text-align:center}
.hero .domain{font-size:52px;font-weight:700}
.hero .caption{font-size:30px;color:var(--muted)}
.hero .coverage{font-size:24px;color:var(--muted)}
.rows{display:flex;flex-direction:column;gap:24px}
.row{display:grid;grid-template-columns:280px 1fr 150px;align-items:center;gap:20px;font-size:30px}
.row .name{font-weight:600}
.row .value{text-align:right;font-weight:700}
.row .value.small{font-size:22px;font-weight:600}
.row.off .name{color:var(--muted)}
.speed-rows{display:flex;flex-direction:column;gap:40px}
.speed-row{display:grid;grid-template-columns:110px 1fr 220px;align-items:center;gap:20px;font-size:32px}
.speed-row .name{font-weight:700}
.speed-row .value{text-align:right;font-weight:700}
.speed-row .bar{--bar-height:28px}
.legend{margin-top:36px;font-size:22px;color:var(--muted);display:flex;align-items:center;gap:12px}
.legend .tick-sample{display:inline-block;width:3px;height:22px;background:var(--ink);border-radius:2px}
.foot{margin-top:28px;font-size:22px;color:var(--muted);display:flex;justify-content:space-between}
`;

export type PageKind = 'report' | 'card' | 'social';

export function stylesheet(kind: PageKind, palette: Palette = DEFAULT_PALETTE): string {
  const extra = kind === 'report' ? REPORT : kind === 'card' ? CARD : SOCIAL;
  return `${interFontFaces()}\n${variables(palette)}${BASE}${extra}`;
}
