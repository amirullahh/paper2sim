import { expect, test, vi } from 'vitest';
import engine from '../src/sim/engine.js?raw';
import lotka from '../src/sim/lotka.js?raw';
import pendulum from '../src/sim/pendulum.js?raw';
import schelling from '../src/sim/schelling.js?raw';
import sir from '../src/sim/sir.js?raw';
import { curatedSpecs } from '../src/shared/curated';
import { specProblems } from '../src/shared/schemas';

const load = (bundle: string) =>
  new Function(`const globalThis = { Object, Math, Number, JSON, Array, String, structuredClone };\n${engine};\n${bundle};\nreturn globalThis;`)() as any;
const spec = curatedSpecs['sir-1927'];
const defaults = Object.fromEntries(spec.parameters.map((p) => [p.key, p.default]));

const bundles: Record<string, string> = { 'sir-1927': sir, 'lotka-volterra': lotka, 'double-pendulum': pendulum, 'schelling-1971': schelling };
test.each(Object.entries(bundles))('%s is valid and passes every blocking check', (slug, bundle) => {
  const g = load(bundle);
  expect(specProblems(curatedSpecs[slug])).toEqual([]);
  const report = g.P2SEngine.verify(g.Paper2SimRuntime, curatedSpecs[slug]);
  expect(report.checks.filter((c: any) => !c.pass)).toEqual([]);
});

const runs = (slug: string, overrides: Record<string, number>, time: number) => {
  const g = load(bundles[slug]);
  const params = Object.fromEntries(curatedSpecs[slug].parameters.map((p) => [p.key, p.default]));
  return [null, { overrides, time }].map((change) => g.P2SEngine.simulate(g.Paper2SimRuntime, params, change));
};
test('a change at time 0 also applies to starting conditions', () => {
  const [base, higher] = runs('sir-1927', { i0: 0.05 }, 0);
  expect(higher.samples[0].values.I).toBe(0.05);
  expect(base.samples[0].values.I).toBe(0.001);
});
test('one degree makes the double pendulum diverge', () => {
  const [base, near] = runs('double-pendulum', { theta1: 121 }, 0);
  const gap = (t: number) => Math.abs(base.samples[t / 0.005].values.theta2 - near.samples[t / 0.005].values.theta2);
  expect(gap(1)).toBeLessThan(10);
  expect(Math.max(...[10, 12, 14, 16, 18, 20].map(gap))).toBeGreaterThan(90);
});
test('predator mean approaches alpha / beta, whatever the other rates are', () => {
  const [base] = runs('lotka-volterra', {}, 0);
  expect(base.metrics.predator_mean).toBeGreaterThan(2.5);
  expect(base.metrics.predator_mean).toBeLessThan(3);
});
test('mild preferences still segregate the Schelling grid', () => {
  const [base, strong] = runs('schelling-1971', { tolerance: 0.6 }, 0);
  expect(base.samples[0].values.similarity).toBeLessThan(55);
  expect(base.metrics.similarity).toBeGreaterThan(65);
  expect(strong.metrics.similarity).toBeGreaterThan(base.metrics.similarity);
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

test('verify rejects a model that is too slow to explore', () => {
  const g = load(sir);
  let now = 0;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => (now += 2000));
  const report = g.P2SEngine.verify(g.Paper2SimRuntime, spec);
  clock.mockRestore();
  expect(report.ok).toBe(false);
  expect(report.checks.at(-1).detail).toMatch(/One run took 2000 ms/);
});
test('a missed paper value is reported but does not block', () => {
  const g = load(sir);
  const reference = { metric_key: 'peak_infected', expected: 90, tolerance_pct: 5, quote: '', page: null };
  const report = g.P2SEngine.verify(g.Paper2SimRuntime, { ...spec, reference });
  expect(report.ok).toBe(true);
  expect(report.checks.find((c: any) => c.id === 'reference').pass).toBe(false);
});
