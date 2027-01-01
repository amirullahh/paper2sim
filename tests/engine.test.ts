import { expect, test } from 'vitest';
import engine from '../src/sim/engine.js?raw';
import sir from '../src/sim/sir.js?raw';
import { curatedSpecs } from '../src/shared/curated';
import { specProblems } from '../src/shared/schemas';

const load = (bundle: string) =>
  new Function(`const globalThis = { Object, Math, Number, JSON, Array, String, structuredClone };\n${engine};\n${bundle};\nreturn globalThis;`)() as any;
const spec = curatedSpecs['sir-1927'];
const defaults = Object.fromEntries(spec.parameters.map((p) => [p.key, p.default]));

test('SIR spec is valid and passes every blocking check', () => {
  const g = load(sir);
  expect(specProblems(spec)).toEqual([]);
  const report = g.P2SEngine.verify(g.Paper2SimRuntime, spec);
  expect(report.checks.filter((c: any) => !c.pass)).toEqual([]);
  expect(report.ok).toBe(true);
});

test('SIR demo perturbations visibly change the peak', () => {
  const g = load(sir);
  const run = (change: unknown) => g.P2SEngine.simulate(g.Paper2SimRuntime, defaults, change).metrics.peak_infected;
  const base = run(null);
  expect(base).toBeGreaterThan(30);
  expect(run({ overrides: { beta: 0.21 }, time: 18 })).toBeLessThan(base * 0.6);
  expect(run({ overrides: { beta: 0.61 }, time: 18 })).toBeGreaterThan(base * 1.3);
});

test.each([
  ['NaN', sir.replace('I: infect - recover', 'I: NaN'), 'finite'],
  ['a broken law', sir.replace('R: recover };', 'R: recover * 2 };'), 'science'],
  ['Math.random', sir.replace('infect - recover', 'infect - recover * (1 + Math.random() * 1e-3)'), 'deterministic'],
  ['a missing function', sir.replace('render(ctx', 'draw(ctx'), 'contract'],
])('verify rejects %s', (_, bundle, id) => {
  const g = load(bundle);
  const report = g.P2SEngine.verify(g.Paper2SimRuntime, spec);
  expect(report.ok).toBe(false);
  expect(report.checks.find((c: any) => c.id === id).pass).toBe(false);
});

test('a missed paper value is reported but does not block', () => {
  const g = load(sir);
  const reference = { metric_key: 'peak_infected', expected: 90, tolerance_pct: 5, quote: '', page: null };
  const report = g.P2SEngine.verify(g.Paper2SimRuntime, { ...spec, reference });
  expect(report.ok).toBe(true);
  expect(report.checks.find((c: any) => c.id === 'reference').pass).toBe(false);
});
