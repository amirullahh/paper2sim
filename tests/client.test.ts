import { afterEach, expect, test, vi } from 'vitest';
import { compilePaper } from '../src/client/api';
import { renderEquation } from '../src/client/Equation';
import { defaultPresets } from '../src/client/specimens';
import { formatNumber, formatValue, plainQuote } from '../src/client/format';
import { paramsFromSearch, toShareUrl } from '../src/client/shareLink';
import { curatedSpecs } from '../src/shared/curated';

const spec = curatedSpecs['sir-1927'];
const defaults = { beta: 0.38, gamma: 0.12, i0: 0.001 };
afterEach(() => vi.unstubAllGlobals());

test('a shared link restores its values', () => {
  const url = new URL(toShareUrl('https://x.test', 'sir-1927', spec, { ...defaults, beta: 0.21 }));
  expect(url.href).toBe('https://x.test/sim/sir-1927?p=beta:0.21');
  expect(paramsFromSearch(url.search, spec)).toEqual({ ...defaults, beta: 0.21 });
});
test.each([
  ['', defaults], ['?p=', defaults], ['?p=beta:', defaults], ['?p=beta:abc,evil:1,__proto__:1', defaults],
  ['?p=beta:99', { ...defaults, beta: 0.8 }], ['?p=beta:-5', { ...defaults, beta: 0.05 }],
])('link parameters %s are safe', (search, expected) => expect(paramsFromSearch(search, spec)).toEqual(expected));

test('presets offer both directions of the first parameter and never the current value', () => {
  const [beta, gamma, i0] = spec.parameters;
  const numbers = (parameters: typeof spec.parameters) => defaultPresets({ ...spec, parameters }).map((text) => text.match(/ to ([\d.]+)/)![1]);
  expect(numbers([{ ...beta, unit: '' }, gamma, i0]).slice(0, 2).map(Number).sort()).toEqual([beta.min, beta.max].sort());
  expect(defaultPresets({ ...spec, parameters: [{ ...beta, default: beta.max }] })).toHaveLength(1);
});

test('numbers and quotes read as plain text', () => {
  expect([6.7e-16, -1e-17, 2e-5, 0.25].map(formatNumber)).toEqual(['0', '0', '2.0e-5', '0.25']);
  expect(plainQuote('For about $\\varepsilon \\ge 0.19$ consensus is \\emph{reached} at R_0')).toBe('For about ε ≥ 0.19 consensus is reached at R_0');
});

test('units read naturally', () => {
  expect([formatValue(1, 'count'), formatValue(0.5, 'rad^2'), formatValue(12, 'days')]).toEqual(['1', '0.5 rad²', '12 days']);
});

test('equations expose parameters for highlighting and block links', () => {
  expect(renderEquation(spec.equations[0].latex)).toContain('data-var="beta"');
  expect(renderEquation('\\href{javascript:alert(1)}{x}')).not.toContain('href=');
  expect(renderEquation('<img src=x onerror=alert(1)>')).not.toContain('<img');
});

const stream = (...chunks: string[]) => vi.stubGlobal('fetch', async () => new Response(new Blob(chunks).stream()));
test('compile events survive being split across chunks', async () => {
  stream('event: stage\nda', 'ta: {"stage":"fetch"}\n', '\nevent: error\ndata: {"code":"x","message":"y"}\n\n');
  const events = [];
  for await (const event of compilePaper(new FormData())) events.push(event.event);
  expect(events).toEqual(['stage', 'error']);
});
test('a cut connection is an error, not an endless wait', async () => {
  stream('event: stage\ndata: {"stage":"fetch"}\n\n');
  await expect(async () => { for await (const _ of compilePaper(new FormData())); }).rejects.toMatchObject({ code: 'interrupted' });
});
