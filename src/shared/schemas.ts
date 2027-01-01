import * as z from 'zod';

const key = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);
const finite = z.number();

export const specSchema = z.object({
  simulatable: z.boolean(),
  rejection_reason: z.string(),
  title: z.string(),
  authors: z.string(),
  domain: z.string(),
  summary: z.string(),
  equations: z.array(z.object({
    id: z.string(),
    latex: z.string(),
    meaning: z.string(),
    page: z.number().nullable(),
  })),
  parameters: z.array(z.object({
    key,
    symbol: z.string(),
    label: z.string(),
    unit: z.string(),
    min: finite,
    max: finite,
    step: finite,
    default: finite,
    origin: z.enum(['paper', 'assumed']),
    page: z.number().nullable(),
  })),
  metrics: z.array(z.object({ key, label: z.string(), unit: z.string() })),
  claims: z.array(z.object({
    id: z.string(),
    statement: z.string(),
    quote: z.string(),
    page: z.number().nullable(),
    metric_key: key,
  })),
  assumptions: z.array(z.string()),
  reference: z.object({
    metric_key: key,
    expected: finite,
    tolerance_pct: finite,
    quote: z.string(),
    page: z.number().nullable(),
  }).nullable(),
});
export type ScientificModelSpec = z.infer<typeof specSchema>;

/** Rules the model output must meet beyond its shape. Returns problems, empty when usable. */
export function specProblems(spec: ScientificModelSpec): string[] {
  if (!spec.simulatable) return [];
  const problems: string[] = [];
  if (spec.parameters.length < 1 || spec.parameters.length > 6) problems.push('needs 1 to 6 parameters');
  if (spec.metrics.length !== 3) problems.push('needs exactly 3 metrics');
  if (spec.equations.length < 1) problems.push('needs at least 1 equation');
  if (spec.claims.length < 1) problems.push('needs at least 1 claim');
  for (const p of spec.parameters) {
    if (!(p.min < p.max && p.step > 0 && p.default >= p.min && p.default <= p.max)) problems.push(`bad range for ${p.key}`);
  }
  const metrics = new Set(spec.metrics.map((m) => m.key));
  for (const c of spec.claims) if (!metrics.has(c.metric_key)) problems.push(`claim ${c.id} uses unknown metric`);
  if (spec.reference && !metrics.has(spec.reference.metric_key)) problems.push('reference uses unknown metric');
  return problems;
}

export const codeSchema = z.object({ code: z.string() });

export const perturbationSchema = z.object({
  supported: z.boolean(),
  reason: z.string(),
  label: z.string(),
  overrides: z.array(z.object({ key, value: finite })),
  start_time: finite,
  claim_id: z.string(),
});
export type Perturbation = { label: string; reason: string; overrides: Record<string, number>; /** In the model's own time unit. */ startTime: number; /** Values before the change. */ from: Record<string, number>; claimId: string };

/** Drops unknown parameters and clamps values. Returns null when nothing usable is left. */
export function toPerturbation(raw: z.infer<typeof perturbationSchema>, spec: ScientificModelSpec, params: Record<string, number>, duration: number): Perturbation | null {
  if (!raw.supported) return null;
  const overrides: Record<string, number> = {};
  for (const { key: name, value } of raw.overrides) {
    const p = spec.parameters.find((item) => item.key === name);
    if (p) overrides[name] = Math.min(p.max, Math.max(p.min, value));
  }
  if (!Object.keys(overrides).length) return null;
  const claimId = spec.claims.find((c) => c.id === raw.claim_id)?.id ?? spec.claims[0].id;
  return { label: raw.label, reason: raw.reason, overrides, startTime: Math.min(0.9 * duration, Math.max(0, raw.start_time)), from: params, claimId };
}

export const verdictSchema = z.object({
  status: z.enum(['holds', 'weakened', 'reversed', 'no_effect', 'inconclusive']),
  explanation: z.string(),
});
export type Verdict = z.infer<typeof verdictSchema>;

export type Metrics = Record<string, number>;
export function cleanMetrics(input: unknown, spec: ScientificModelSpec): Metrics | null {
  if (!input || typeof input !== 'object') return null;
  const out: Metrics = {};
  for (const { key: name } of spec.metrics) {
    const value = (input as Metrics)[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    out[name] = value;
  }
  return out;
}

/** True when every metric moved by less than 0.5%. The model is not asked to judge this case. */
export const isUnchanged = (a: Metrics, b: Metrics) =>
  Object.keys(a).every((k) => Math.abs(b[k] - a[k]) <= 0.005 * Math.max(Math.abs(a[k]), 1e-9));

export type Trace = { stage: string; model: string; latencyMs: number; inputTokens: number; outputTokens: number };
export type Check = { id: string; label: string; blocking: boolean; pass: boolean; detail: string };
