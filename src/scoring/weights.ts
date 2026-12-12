import { MODULE_NAMES, isModuleName, type ModuleName } from '../modules/names.js';
import type { WeightTable } from './types.js';

export class ScoringError extends Error {
  override readonly name = 'ScoringError';
}

/** Checks a weight table and returns it. Throws a ScoringError that names the problem. */
export function validateWeights(weights: Readonly<Record<string, number>>): WeightTable {
  for (const name of Object.keys(weights)) {
    if (!isModuleName(name)) throw new ScoringError(`Unknown module "${name}" in the weights.`);
  }
  const table = {} as Record<ModuleName, number>;
  for (const name of MODULE_NAMES) {
    const weight = weights[name];
    if (weight === undefined) throw new ScoringError(`The weight for module "${name}" is missing.`);
    if (!Number.isFinite(weight) || weight < 0)
      throw new ScoringError(`The weight for module "${name}" must be a number of 0 or more.`);
    table[name] = weight;
  }
  if (MODULE_NAMES.every((name) => table[name] === 0))
    throw new ScoringError('At least one module weight must be above 0.');
  return table;
}
