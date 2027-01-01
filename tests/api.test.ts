import { beforeEach, expect, test, vi } from 'vitest';
import { curatedSpecs } from '../src/shared/curated';
import { GeminiError } from '../src/server/gemini';
import { take } from '../src/server/quota';
import { testDb } from './d1';

const ask = vi.hoisted(() => vi.fn());
vi.stubGlobal('fetch', vi.fn(async () => new Response('%PDF-1.7 x')));
vi.mock('../src/server/gemini', async (original) => ({ ...(await original<object>()), askGemini: ask }));
const { default: app } = await import('../src/server/index');

const spec = curatedSpecs['sir-1927'];
const trace = { stage: 'x', model: 'm', latencyMs: 1, inputTokens: 1, outputTokens: 1 };
const replies: Record<string, unknown> = {
  extract: spec, synthesize: { code: 'code-1' }, heal: { code: 'code-2' },
  perturb: { supported: true, reason: '', label: 'Masks', overrides: [{ key: 'beta', value: 99 }, { key: 'evil', value: 1 }], start_time: 18, claim_id: 'threshold' },
  verdict: { status: 'weakened', explanation: 'ok' },
};
let env: any;
beforeEach(() => {
  ask.mockReset();
  ask.mockImplementation(async ({ stage }: { stage: string }) => ({ data: replies[stage], trace }));
  env = { DB: testDb(), GEMINI_API_KEY: 'k', IP_SALT: 's', UPLOADS: 'on', MODEL_DEEP: 'd', MODEL_FAST: 'f', COMPILES_PER_DAY: '2', COMPILES_PER_VISITOR: '2', CHALLENGES_PER_DAY: '3', CHALLENGES_PER_VISITOR: '3' };
});

const post = (path: string, body: unknown) => app.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, env);
async function compile(content = '%PDF-1.7 a') {
  const form = new FormData();
  form.set('file', new File([content], 'p.pdf'));
  const reply = await app.request('/api/compile', { method: 'POST', body: form }, env);
  const text = await reply.text();
  const result = text.match(/event: result\ndata: (.*)/);
  return { status: reply.status, text, result: result && JSON.parse(result[1]) };
}
const good = [{ id: 'finite', label: 'Finite', blocking: true, pass: true, detail: '' }];
const bad = [{ ...good[0], pass: false, detail: 'NaN' }];

test('quota stops exactly at the limit', async () => {
  const taken = await Promise.all(Array.from({ length: 5 }, () => take(env.DB, 'b', 3)));
  expect(taken.filter(Boolean)).toHaveLength(3);
});

test('a compiled simulation is hidden until it passes, then cached for free', async () => {
  const { result } = await compile();
  const { slug } = result.simulation;
  expect((await app.request(`/api/sims/${slug}`, {}, env)).status).toBe(404);
  expect((await post(`/api/sims/${slug}/report`, { token: result.token, ok: true, checks: good })).status).toBe(200);
  expect((await app.request(`/api/sims/${slug}`, {}, env)).status).toBe(200);
  const again = await compile();
  expect(again.result).toMatchObject({ cached: true, token: null });
  expect(ask).toHaveBeenCalledTimes(2);
});

test('reports need the token and a passed simulation cannot be changed', async () => {
  const { result } = await compile();
  const path = `/api/sims/${result.simulation.slug}/report`;
  expect((await post(path, { token: 'wrong', ok: true, checks: good })).status).toBe(403);
  await post(path, { token: result.token, ok: true, checks: good });
  expect((await post(path, { token: result.token, ok: false, checks: bad })).status).toBe(409);
});

test('healing stops after two attempts', async () => {
  const { result } = await compile();
  const report = async () => (await (await post(`/api/sims/${result.simulation.slug}/report`, { token: result.token, ok: false, checks: bad, code: 'evil' })).json() as any).simulation;
  expect(await report()).toMatchObject({ healAttempts: 1, code: 'code-2', status: 'pending' });
  expect(await report()).toMatchObject({ healAttempts: 2 });
  expect(await report()).toMatchObject({ status: 'failed' });
  expect(ask.mock.calls.filter(([o]) => o.stage === 'heal')).toHaveLength(2);
  expect(JSON.stringify(ask.mock.calls)).not.toContain('evil');
});

test('compile enforces the daily limit and rejects bad input before spending quota', async () => {
  expect((await compile('not a pdf')).status).toBe(400);
  await compile('%PDF-1'); await compile('%PDF-2');
  expect((await compile('%PDF-3')).status).toBe(429);
});

const sirRun = { slug: 'sir-1927', duration: 120, timeUnit: 'days' };
test('Gemini is told the run length, and the start time stays inside the run', async () => {
  const made = await (await post('/api/challenges', { ...sirRun, prompt: 'Masks from day 18' })).json() as any;
  expect(made.perturbation.startTime).toBe(18);
  expect(ask.mock.calls[0][0].prompt).toContain('120 days');
  const short = await (await post('/api/challenges', { ...sirRun, duration: 10, prompt: 'Masks from day 18' })).json() as any;
  expect(short.perturbation.startTime).toBe(9);
  expect((await post('/api/challenges', { ...sirRun, duration: -1, prompt: 'Masks' })).status).toBe(400);
});
test('challenge clamps values, drops unknown keys, and gives one verdict', async () => {
  const made = await (await post('/api/challenges', { ...sirRun, prompt: 'What if people wear masks?' })).json() as any;
  expect(made.perturbation.overrides).toEqual({ beta: 0.8 });
  const metrics = { baseline: { peak_infected: 32, peak_day: 30, final_size: 95 }, counterfactual: { peak_infected: 14, peak_day: 36, final_size: 80 } };
  expect((await post(`/api/challenges/${made.id}/verdict`, { baseline: {}, counterfactual: {} })).status).toBe(400);
  expect((await (await post(`/api/challenges/${made.id}/verdict`, metrics)).json() as any).verdict.status).toBe('weakened');
  expect((await post(`/api/challenges/${made.id}/verdict`, metrics)).status).toBe(409);
});

test('no change gives no_effect without asking Gemini', async () => {
  const made = await (await post('/api/challenges', { ...sirRun, prompt: 'Nothing happens' })).json() as any;
  const same = { peak_infected: 32, peak_day: 30, final_size: 95 };
  const reply = await (await post(`/api/challenges/${made.id}/verdict`, { baseline: same, counterfactual: same })).json() as any;
  expect(reply.verdict.status).toBe('no_effect');
  expect(ask).toHaveBeenCalledTimes(1);
});

const compileArxiv = async () => {
  const form = new FormData();
  form.set('arxiv', 'https://arxiv.org/abs/2003.00122');
  return (await app.request('/api/compile', { method: 'POST', body: form }, env)).text();
};
test('Gemini opens arXiv papers itself, so the Worker downloads nothing', async () => {
  vi.mocked(fetch).mockClear();
  expect(await compileArxiv()).toContain('event: result');
  expect(ask.mock.calls[0][0].pdf).toEqual({ uri: 'https://arxiv.org/pdf/2003.00122' });
  expect(fetch).not.toHaveBeenCalled();
});
test('the Worker downloads the paper when Gemini cannot open the link', async () => {
  ask.mockRejectedValueOnce(new GeminiError('failed', 'cannot fetch'));
  expect(await compileArxiv()).toContain('event: result');
  expect(ask.mock.calls[1][0].pdf).toHaveProperty('data');
});
test('a used-up quota is reported without a second attempt', async () => {
  ask.mockRejectedValueOnce(new GeminiError('quota', 'x'));
  expect(await compileArxiv()).toContain('gemini_quota');
  expect(ask).toHaveBeenCalledTimes(1);
});
test.each(['{broken', 'null', '[]', '"text"', ''])('a malformed body %s is a client error', async (body) => {
  for (const path of ['/api/challenges', '/api/challenges/x/verdict', '/api/sims/x/report']) {
    const reply = await app.request(path, { method: 'POST', body }, env);
    expect(reply.status).toBeGreaterThanOrEqual(400);
    expect(reply.status).toBeLessThan(500);
  }
});
test('uploads can be turned off', async () => {
  env.UPLOADS = 'off';
  expect((await compile()).status).toBe(403);
  expect(ask).not.toHaveBeenCalled();
});
