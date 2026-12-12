import { createTranslator } from '../i18n/index.js';
import { renderFinding } from '../i18n/messages.js';
import type { Finding, ModuleResult, Severity } from '../model/finding.js';
import type { AuditScores, WeightTable } from '../scoring/index.js';
import specs from './tasks.json' with { type: 'json' };
import { cleanValue, placeholderValue } from './sanitize.js';
import type { FixTask, Priority, TaskSpec } from './types.js';

const SPECS: Readonly<Record<string, TaskSpec>> = specs;

/** Modules with a weight below this treat an improvement as P3 and not P2. */
const LOW_WEIGHT_LIMIT = 10;
const PRIORITY_ORDER: readonly Priority[] = ['P0', 'P1', 'P2', 'P3'];

export function hasTaskSpec(code: string): boolean {
  return Object.hasOwn(SPECS, code);
}

export function priorityFor(severity: Severity, moduleWeight: number): Priority {
  if (severity === 'critical') return 'P0';
  if (severity === 'important') return 'P1';
  return moduleWeight < LOW_WEIGHT_LIMIT ? 'P3' : 'P2';
}

/**
 * Fills {name} from the finding data. The data can come from the audited site, so every value is
 * cleaned and checked against a pattern first. A name without data stays as it is, and a test catches that.
 */
function fill(template: string, finding: Finding): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = finding.data[name];
    return value === undefined ? placeholder : placeholderValue(name, value);
  });
}

/** A copy of the finding whose data and evidence are safe to write into the file. */
function sanitizeFinding(finding: Finding): Finding {
  return {
    ...finding,
    evidence: finding.evidence.map((item) => cleanValue(item)),
    data: Object.fromEntries(
      Object.entries(finding.data).map(([key, value]) => [
        key,
        typeof value === 'string' ? placeholderValue(key, value) : value,
      ]),
    ),
  };
}

function specFor(finding: Finding): TaskSpec {
  const spec = Object.hasOwn(SPECS, finding.code) ? SPECS[finding.code] : undefined;
  if (spec) return spec;
  // A code without a spec still gets a task, so that a finding is never dropped from the plan.
  return {
    title: `Resolve ${finding.code}`,
    userInput: true,
    steps: ['Read the finding in audit.json and decide how to fix it.'],
    acceptance: [],
  };
}

interface Draft extends Omit<FixTask, 'id'> {
  moduleRank: number;
}

/**
 * One task per finding, ordered for work: priority first, then module (so tasks on the same files
 * sit together), then code. Tasks that need input from the user come last.
 */
export function buildFixTasks(
  modules: readonly ModuleResult[],
  weights: WeightTable,
  language = 'en',
): FixTask[] {
  const translate = createTranslator(language);
  const moduleOrder = [...Object.keys(weights)].sort(
    (a, b) =>
      weights[b as keyof WeightTable] - weights[a as keyof WeightTable] || a.localeCompare(b),
  );
  const drafts: Draft[] = modules.flatMap((result) =>
    result.findings.map((original): Draft => {
      const finding = sanitizeFinding(original);
      const spec = specFor(finding);
      return {
        code: finding.code,
        module: finding.module,
        severity: finding.severity,
        priority: priorityFor(finding.severity, weights[finding.module]),
        title: fill(spec.title, finding),
        needsUserInput: spec.userInput,
        evidence: finding.evidence,
        count: Number(finding.data.count ?? finding.evidence.length),
        why: renderFinding(finding, translate),
        steps: spec.steps.map((step) => fill(step, finding)),
        acceptance: [
          ...spec.acceptance.map((line) => fill(line, finding)),
          `The check no longer reports ${finding.code} for the listed evidence.`,
        ],
        verify: '',
        moduleRank: moduleOrder.indexOf(finding.module),
      };
    }),
  );
  drafts.sort(
    (a, b) =>
      Number(a.needsUserInput) - Number(b.needsUserInput) ||
      PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) ||
      a.moduleRank - b.moduleRank ||
      a.code.localeCompare(b.code),
  );
  return drafts.map((draft, index) => {
    const id = `T-${String(index + 1).padStart(3, '0')}`;
    return {
      id,
      code: draft.code,
      module: draft.module,
      severity: draft.severity,
      priority: draft.priority,
      title: draft.title,
      needsUserInput: draft.needsUserInput,
      evidence: draft.evidence,
      count: draft.count,
      why: draft.why,
      steps: draft.steps,
      acceptance: draft.acceptance,
      verify: `/cwa verify ${id}`,
    };
  });
}

/** Modules that must not be read as clean, with the reason. */
export function unmeasuredNotes(scores: AuditScores): string[] {
  return scores.modules
    .filter((entry) => entry.score === null || entry.partial)
    .map(
      (entry) =>
        `${entry.module}: ${entry.score === null ? 'not measured' : 'partly measured'}${entry.reason ? `. ${entry.reason}` : ''}`,
    );
}
