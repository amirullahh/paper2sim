import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { arxivAbsUrl, arxivPdfUrl, parseArxivId } from '../shared/arxiv';
import {
  cleanMetrics, codeSchema, isUnchanged, perturbationSchema, specProblems, specSchema, toPerturbation, verdictSchema,
  type Check, type Perturbation, type ScientificModelSpec, type Trace, type Verdict,
} from '../shared/schemas';
import { curatedSpecs } from '../shared/curated';
import { askGemini, GeminiError } from './gemini';
import * as prompts from './prompts';
import { sha256, take, visitorId } from './quota';

export type Env = {
  DB: D1Database;
  GEMINI_API_KEY: string;
  IP_SALT: string;
  TURNSTILE_SECRET?: string;
  UPLOADS: string;
  MODEL_DEEP: string;
  MODEL_FAST: string;
  COMPILES_PER_DAY: string;
  COMPILES_PER_VISITOR: string;
  CHALLENGES_PER_DAY: string;
  CHALLENGES_PER_VISITOR: string;
};

const MAX_PDF = 8 * 1024 * 1024;
const MAX_HEALS = 2;
const PIPELINE = 'v3'; // Bump when prompts or the runtime contract change, to retire cached results.

class UserError extends Error {
  constructor(public code: string, message: string, public status: 400 | 403 | 404 | 409 | 413 | 422 | 429 | 502 = 400) { super(message); }
}

const MESSAGES = {
  busy: 'Gemini is busy right now. Please try again in a minute.',
  quota: 'The Gemini quota for today is used up. Curated specimens and saved simulations still work.',
  bad_output: 'Gemini returned an unusable answer. Please try again.',
  failed: 'The Gemini request failed. Please try again.',
};

function toPublic(error: unknown) {
  if (error instanceof UserError) return { code: error.code, message: error.message, status: error.status };
  console.error(error);
  if (error instanceof GeminiError) return { code: `gemini_${error.code}`, message: MESSAGES[error.code], status: error.code === 'quota' ? 429 as const : 502 as const };
  return { code: 'internal', message: 'Something went wrong on our side.', status: 502 as const };
}

// Each variable lists models in order of preference, separated by commas.
const deep = (env: Env) => ({ apiKey: env.GEMINI_API_KEY, models: env.MODEL_DEEP.split(','), timeoutMs: 90_000 });
const fast = (env: Env) => ({ apiKey: env.GEMINI_API_KEY, models: env.MODEL_FAST.split(','), timeoutMs: 20_000 });

const app = new Hono<{ Bindings: Env }>();
app.onError((error, c) => {
  const { status, ...body } = toPublic(error);
  return c.json({ error: body }, status);
});
app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404));

async function spend(c: Context<{ Bindings: Env }>, kind: 'compile' | 'challenge') {
  const [total, each] = kind === 'compile'
    ? [c.env.COMPILES_PER_DAY, c.env.COMPILES_PER_VISITOR]
    : [c.env.CHALLENGES_PER_DAY, c.env.CHALLENGES_PER_VISITOR];
  const visitor = await visitorId(c.req.header('cf-connecting-ip') ?? 'local', c.env.IP_SALT);
  if (!(await take(c.env.DB, `${kind}:${visitor}`, Number(each)))) throw new UserError('visitor_limit', 'You reached your limit for today. Saved simulations still work.', 429);
  if (!(await take(c.env.DB, `${kind}:all`, Number(total)))) throw new UserError('daily_limit', 'The demo reached its limit for today. Curated specimens and saved simulations still work.', 429);
}

async function checkHuman(c: Context<{ Bindings: Env }>, token: unknown) {
  if (!c.env.TURNSTILE_SECRET) return;
  const reply = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: c.env.TURNSTILE_SECRET, response: typeof token === 'string' ? token : '' }),
  });
  if (!((await reply.json()) as { success: boolean }).success) throw new UserError('not_human', 'Please complete the human check and try again.', 403);
}

async function readPdf(body: ReadableStream<Uint8Array> | null): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (body) for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_PDF) throw new UserError('too_large', 'This PDF is larger than 8 MB.', 413);
    chunks.push(chunk);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new UserError('not_pdf', 'This file is not a PDF.');
  return bytes;
}

async function fetchArxiv(id: string): Promise<Uint8Array> {
  // The URL is built from a validated ID. Redirects are refused, so the request cannot leave arxiv.org.
  const reply = await fetch(arxivPdfUrl(id), { redirect: 'manual', headers: { 'user-agent': 'Paper2Sim/1.0' } });
  if (reply.status === 404) throw new UserError('arxiv_missing', 'arXiv has no PDF for this ID.', 404);
  if (!reply.ok) throw new UserError('arxiv_down', 'arXiv did not return the PDF. Please upload the file instead.', 502);
  return readPdf(reply.body);
}

type Row = { slug: string; source_url: string | null; title: string; spec_json: string; code: string; status: string; heal_attempts: number; token_hash: string; report_json: string | null; trace_json: string };
const toSimulation = (row: Row) => ({
  slug: row.slug,
  sourceUrl: row.source_url,
  spec: JSON.parse(row.spec_json) as ScientificModelSpec,
  code: row.code,
  status: row.status,
  healAttempts: row.heal_attempts,
  checks: JSON.parse(row.report_json ?? '[]') as Check[],
  traces: JSON.parse(row.trace_json) as Trace[],
});
const findPassed = (db: D1Database, slug: string) =>
  db.prepare(`SELECT * FROM simulations WHERE slug = ? AND status = 'passed'`).bind(slug).first<Row>();

app.get('/api/health', async (c) => {
  await c.env.DB.prepare('SELECT 1').first();
  return c.json({ ok: true, gemini: Boolean(c.env.GEMINI_API_KEY), models: { deep: deep(c.env).models, fast: fast(c.env).models } });
});

app.get('/api/sims', async (c) => {
  const { results } = await c.env.DB
    .prepare(`SELECT slug, title, source_url AS sourceUrl FROM simulations WHERE featured = 1 AND status = 'passed' ORDER BY created_at DESC LIMIT 12`).all();
  return c.json({ simulations: results, uploads: c.env.UPLOADS === 'on' });
});

app.get('/api/sims/:slug', async (c) => {
  const row = await findPassed(c.env.DB, c.req.param('slug'));
  if (!row) throw new UserError('not_found', 'This simulation does not exist or did not pass its checks.', 404);
  return c.json({ simulation: toSimulation(row) });
});

app.post('/api/compile', async (c) => {
  if (Number(c.req.header('content-length') ?? 0) > MAX_PDF + 64 * 1024) throw new UserError('too_large', 'This PDF is larger than 8 MB.', 413);
  const form = await c.req.formData();
  const file = form.get('file');
  if (file instanceof File && c.env.UPLOADS !== 'on') throw new UserError('uploads_off', 'PDF upload is turned off. Please use an arXiv link.', 403);
  const arxivId = file instanceof File ? null : parseArxivId(String(form.get('arxiv') ?? ''));
  if (!(file instanceof File) && !arxivId) throw new UserError('bad_arxiv', 'Enter an arXiv link or ID such as 2003.00122.');

  const upload = file instanceof File ? await readPdf(file.stream()) : null;
  const sourceKey = `${PIPELINE}:${upload ? await sha256(upload) : `arxiv:${arxivId}`}`;
  const cached = await c.env.DB
    .prepare(`SELECT * FROM simulations WHERE source_key = ? AND status = 'passed' ORDER BY created_at DESC LIMIT 1`).bind(sourceKey).first<Row>();
  if (!cached) {
    await checkHuman(c, form.get('turnstile'));
    await spend(c, 'compile');
  }

  return streamSSE(c, async (stream) => {
    const send = (event: string, data: unknown) => stream.writeSSE({ event, data: JSON.stringify(data) });
    if (cached) return send('result', { simulation: toSimulation(cached), cached: true, token: null });
    const beat = setInterval(() => void send('beat', {}), 10_000);
    try {
      await send('stage', { stage: 'extract' });
      const extract = (pdf: { uri: string } | { data: string }) => askGemini({
        ...deep(c.env), stage: 'extract', thinking: 'medium', schema: specSchema, check: specProblems,
        system: prompts.EXTRACT_SYSTEM, prompt: prompts.EXTRACT_PROMPT, pdf,
      });
      const inline = (bytes: Uint8Array) => extract({ data: Buffer.from(bytes).toString('base64') });
      // Gemini opens arXiv links itself, which keeps this Worker within the free plan's 10 ms of CPU.
      // Downloading here is the fallback, and it also tells a missing paper apart from a Gemini failure.
      const extracted = upload ? await inline(upload) : await extract({ uri: arxivPdfUrl(arxivId!) }).catch(async (error) => {
        if (!(error instanceof GeminiError) || error.code !== 'failed') throw error;
        return inline(await fetchArxiv(arxivId!));
      });
      const spec = extracted.data;
      if (!spec.simulatable) throw new UserError('not_simulatable', spec.rejection_reason || 'This paper has no model we can simulate.', 422);
      await send('extracted', { title: spec.title, equations: spec.equations, trace: extracted.trace });

      await send('stage', { stage: 'synthesize' });
      const made = await askGemini({ ...deep(c.env), stage: 'synthesize', thinking: 'medium', schema: codeSchema, system: prompts.SYNTH_SYSTEM, prompt: prompts.synthPrompt(spec) });

      const token = crypto.randomUUID();
      const row: Row = {
        slug: crypto.randomUUID().replaceAll('-', '').slice(0, 12),
        source_url: arxivId ? arxivAbsUrl(arxivId) : null,
        title: spec.title, spec_json: JSON.stringify(spec), code: made.data.code, status: 'pending', heal_attempts: 0,
        token_hash: await sha256(token), report_json: null, trace_json: JSON.stringify([extracted.trace, made.trace]),
      };
      await c.env.DB
        .prepare(`INSERT INTO simulations (slug, source_key, source_url, title, spec_json, code, status, token_hash, trace_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .bind(row.slug, sourceKey, row.source_url, row.title, row.spec_json, row.code, row.status, row.token_hash, row.trace_json, Date.now()).run();
      await send('stage', { stage: 'verify' });
      await send('result', { simulation: toSimulation(row), cached: false, token });
    } catch (error) {
      const { code, message } = toPublic(error);
      await send('error', { code, message });
    } finally {
      clearInterval(beat);
    }
  });
});

// Only the visitor who compiled a simulation holds its token, and only while it is pending.
app.post('/api/sims/:slug/report', async (c) => {
  const body = await c.req.json<{ token?: string; ok?: boolean; checks?: Check[]; error?: string }>();
  const row = await c.env.DB.prepare(`SELECT * FROM simulations WHERE slug = ?`).bind(c.req.param('slug')).first<Row>();
  if (!row || typeof body.token !== 'string' || (await sha256(body.token)) !== row.token_hash) throw new UserError('forbidden', 'This report is not allowed.', 403);
  if (row.status !== 'pending') throw new UserError('closed', 'This simulation is already final.', 409);

  const checks = (Array.isArray(body.checks) ? body.checks : []).slice(0, 10).map((k) => ({
    id: String(k.id).slice(0, 40), label: String(k.label).slice(0, 80), blocking: Boolean(k.blocking), pass: Boolean(k.pass), detail: String(k.detail).slice(0, 300),
  }));
  const save = (status: string) => c.env.DB
    .prepare(`UPDATE simulations SET status = ?, report_json = ? WHERE slug = ? AND status = 'pending'`).bind(status, JSON.stringify(checks), row.slug).run();

  if (body.ok === true && checks.length > 0 && checks.every((k) => k.pass || !k.blocking)) {
    await save('passed');
    return c.json({ simulation: toSimulation({ ...row, status: 'passed', report_json: JSON.stringify(checks) }) });
  }
  if (row.heal_attempts >= MAX_HEALS) {
    await save('failed');
    return c.json({ simulation: toSimulation({ ...row, status: 'failed', report_json: JSON.stringify(checks) }) });
  }

  // Claim the attempt first, so parallel reports cannot start extra Gemini calls.
  const claimed = await c.env.DB
    .prepare(`UPDATE simulations SET heal_attempts = heal_attempts + 1 WHERE slug = ? AND heal_attempts = ? AND status = 'pending' RETURNING heal_attempts`)
    .bind(row.slug, row.heal_attempts).first<{ heal_attempts: number }>();
  if (!claimed) throw new UserError('closed', 'A repair is already running.', 409);

  const problems = [...checks.filter((k) => !k.pass).map((k) => `${k.label}: ${k.detail}`), String(body.error ?? '').slice(0, 2000)].filter(Boolean).join('\n');
  const spec = JSON.parse(row.spec_json) as ScientificModelSpec;
  const healed = await askGemini({
    ...deep(c.env), stage: 'heal', thinking: 'medium', schema: codeSchema,
    system: prompts.HEAL_SYSTEM, prompt: prompts.healPrompt(spec, row.code, problems),
  });
  const traces = JSON.stringify([...JSON.parse(row.trace_json), healed.trace]);
  await c.env.DB.prepare(`UPDATE simulations SET code = ?, trace_json = ? WHERE slug = ?`).bind(healed.data.code, traces, row.slug).run();
  return c.json({ simulation: toSimulation({ ...row, code: healed.data.code, heal_attempts: claimed.heal_attempts, trace_json: traces }) });
});

async function loadSpec(db: D1Database, slug: string): Promise<ScientificModelSpec> {
  if (Object.hasOwn(curatedSpecs, slug)) return curatedSpecs[slug];
  const row = await findPassed(db, slug);
  if (!row) throw new UserError('not_found', 'This simulation does not exist.', 404);
  return JSON.parse(row.spec_json);
}

app.post('/api/challenges', async (c) => {
  const body = await c.req.json<{ slug?: string; prompt?: string; params?: Record<string, number>; duration?: number; timeUnit?: string }>();
  const text = String(body.prompt ?? '').trim();
  if (text.length < 3 || text.length > 300) throw new UserError('bad_prompt', 'Write a hypothesis of 3 to 300 characters.');
  const duration = body.duration;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) throw new UserError('bad_duration', 'The simulation has no valid run length.');
  const run = `${duration} ${String(body.timeUnit ?? '').slice(0, 20)}`.trim();
  const spec = await loadSpec(c.env.DB, String(body.slug));
  const params = Object.fromEntries(spec.parameters.map((p) => {
    const value = body.params?.[p.key];
    return [p.key, typeof value === 'number' && value >= p.min && value <= p.max ? value : p.default];
  }));
  await spend(c, 'challenge');

  const { data, trace } = await askGemini({
    ...fast(c.env), stage: 'perturb', thinking: 'low', schema: perturbationSchema,
    system: prompts.PERTURB_SYSTEM, prompt: prompts.perturbPrompt(spec, params, text, run),
  });
  const perturbation = toPerturbation(data, spec, params, duration);
  if (!perturbation) throw new UserError('unsupported', data.reason || 'This model cannot test that hypothesis.', 422);
  const id = crypto.randomUUID();
  await c.env.DB.prepare(`INSERT INTO challenges (id, slug, prompt, perturbation_json, created_at) VALUES (?,?,?,?,?)`)
    .bind(id, String(body.slug), text, JSON.stringify(perturbation), Date.now()).run();
  return c.json({ id, perturbation, trace });
});

// One verdict per challenge: the quota was paid when the challenge was created.
app.post('/api/challenges/:id/verdict', async (c) => {
  const body = await c.req.json<{ baseline?: unknown; counterfactual?: unknown }>();
  const row = await c.env.DB.prepare(`SELECT slug, prompt, perturbation_json FROM challenges WHERE id = ?`).bind(c.req.param('id'))
    .first<{ slug: string; prompt: string; perturbation_json: string }>();
  if (!row) throw new UserError('not_found', 'This challenge does not exist.', 404);
  const spec = await loadSpec(c.env.DB, row.slug);
  const baseline = cleanMetrics(body.baseline, spec);
  const counterfactual = cleanMetrics(body.counterfactual, spec);
  if (!baseline || !counterfactual) throw new UserError('bad_metrics', 'The simulation metrics are incomplete.');

  const claimed = await c.env.DB.prepare(`UPDATE challenges SET metrics_json = ? WHERE id = ? AND metrics_json IS NULL RETURNING id`)
    .bind(JSON.stringify({ baseline, counterfactual }), c.req.param('id')).first();
  if (!claimed) throw new UserError('closed', 'This challenge already has a verdict.', 409);

  const perturbation = JSON.parse(row.perturbation_json) as Perturbation;
  const claim = spec.claims.find((item) => item.id === perturbation.claimId) ?? spec.claims[0];
  let verdict: Verdict;
  let trace: Trace | null = null;
  if (isUnchanged(baseline, counterfactual)) {
    verdict = { status: 'no_effect', explanation: 'This change moved none of the measured results by more than 0.5% in this model, so it does not test the claim.' };
  } else {
    const metrics = spec.metrics.map((m) => ({ label: m.label, unit: m.unit, baseline: baseline[m.key], counterfactual: counterfactual[m.key], delta: counterfactual[m.key] - baseline[m.key] }));
    const reply = await askGemini({
      ...fast(c.env), stage: 'verdict', thinking: 'medium', schema: verdictSchema, system: prompts.VERDICT_SYSTEM,
      prompt: JSON.stringify({
        claim: claim.statement, quote: claim.quote, hypothesis: row.prompt, model: spec.summary, equations: spec.equations.map((e) => e.latex),
        parameters: spec.parameters.map((p) => ({ key: p.key, label: p.label, unit: p.unit, baseline: perturbation.from[p.key], changed: perturbation.overrides[p.key] ?? perturbation.from[p.key] })),
        change_starts_at: perturbation.startTime, metrics,
      }),
    });
    verdict = reply.data;
    trace = reply.trace;
  }
  await c.env.DB.prepare(`UPDATE challenges SET verdict_json = ? WHERE id = ?`).bind(JSON.stringify(verdict), c.req.param('id')).run();
  return c.json({ verdict, claim, trace });
});

export default app;
