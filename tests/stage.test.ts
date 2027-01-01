import { expect, test } from 'vitest';
import engine from '../src/sim/engine.js?raw';
import sir from '../src/sim/sir.js?raw';
import stage from '../src/sim/stage.js?raw';
import { curatedSpecs } from '../src/shared/curated';

const spec = curatedSpecs['sir-1927'];
const params = Object.fromEntries(spec.parameters.map((p) => [p.key, p.default]));
const ctx = new Proxy({}, { get: () => () => undefined, set: () => true });
const canvas = { getContext: () => ctx };

/** Starts the worker code with a fake canvas and counts how often the model runs. */
function start(extra: object) {
  const sent: any[] = [];
  const count = `{ const init = globalThis.Paper2SimRuntime.init; globalThis.Paper2SimRuntime.init = (...a) => { globalThis.runs++; return init(...a); }; }`;
  const g = new Function('postMessage', `const globalThis = { Object, Math, Number, JSON, Array, String, structuredClone, runs: 0 };
    const requestAnimationFrame = () => 0; let onmessage;
    ${engine};\n const P2SEngine = globalThis.P2SEngine;\n${sir};\n${count}\n${stage};
    return { globalThis, post: (data) => onmessage({ data }) };`)((m: any) => sent.push(m));
  g.post({ type: 'start', canvas, size: { w: 600, h: 400, dpr: 1 }, theme: { chart: ['#000', '#000', '#000', '#000'] }, spec, params, paused: true, ...extra });
  return { sent, runs: () => g.globalThis.runs, post: g.post };
}

test('a simulation with a stored report opens after one run', () => {
  const checks = [{ id: 'contract', label: 'Runtime contract', blocking: true, pass: true, detail: '' }];
  const { sent, runs, post } = start({ checks });
  expect(sent.find((m) => m.type === 'verified').report).toEqual({ ok: true, checks });
  expect(sent.at(-1).type).toBe('ready');
  post({ type: 'params', params: { ...params } });
  post({ type: 'compare', change: null });
  expect(runs()).toBe(1);
  post({ type: 'params', params: { ...params, beta: 0.5 } });
  expect(runs()).toBe(2);
  post({ type: 'compare', change: { overrides: { beta: 0.2 }, time: 10 } });
  expect(runs()).toBe(4);
  post({ type: 'compare', change: null });
  expect(runs()).toBe(5);
});
test('a simulation without a stored report runs every check first', () => {
  const { sent, runs } = start({});
  expect(sent.find((m) => m.type === 'verified').report.checks.length).toBeGreaterThan(3);
  expect(runs()).toBeGreaterThan(5);
});
