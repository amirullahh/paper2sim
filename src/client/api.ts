import type { Check, Metrics, Perturbation, ScientificModelSpec, Trace, Verdict } from '../shared/schemas';

export type Simulation = {
  slug: string; sourceUrl: string | null; spec: ScientificModelSpec; code: string;
  status: 'pending' | 'passed' | 'failed'; healAttempts: number; checks: Check[]; traces: Trace[];
};
export type CompileEvent =
  | { event: 'stage'; data: { stage: 'extract' | 'synthesize' | 'verify' } }
  | { event: 'extracted'; data: { title: string; equations: ScientificModelSpec['equations']; trace: Trace } }
  | { event: 'beat'; data: object }
  | { event: 'result'; data: { simulation: Simulation; cached: boolean; token: string | null } }
  | { event: 'error'; data: { code: string; message: string } };

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let reply: Response;
  try { reply = await fetch(path, init); } catch { throw new ApiError('offline', 'You appear to be offline. Check your connection and try again.'); }
  if (reply.ok) return reply;
  const body = (await reply.json().catch(() => null)) as { error?: { code: string; message: string } } | null;
  throw new ApiError(body?.error?.code ?? 'internal', body?.error?.message ?? 'Something went wrong. Please try again.');
}
const post = <T,>(path: string, body: unknown): Promise<T> =>
  request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json() as Promise<T>);

export const getFeatured = (): Promise<{ simulations: { slug: string; title: string; sourceUrl: string | null }[]; uploads: boolean }> => request('/api/sims').then((r) => r.json());
export const getSimulation = (slug: string): Promise<{ simulation: Simulation }> => request(`/api/sims/${encodeURIComponent(slug)}`).then((r) => r.json());
export const sendReport = (slug: string, body: { token: string; ok: boolean; checks: Check[]; error?: string }): Promise<{ simulation: Simulation }> => post(`/api/sims/${slug}/report`, body);
export const createChallenge = (body: { slug: string; prompt: string; params: Record<string, number>; duration: number; timeUnit: string }): Promise<{ id: string; perturbation: Perturbation; trace: Trace }> => post('/api/challenges', body);
export const getVerdict = (id: string, body: { baseline: Metrics; counterfactual: Metrics }): Promise<{ verdict: Verdict; claim: ScientificModelSpec['claims'][number]; trace: Trace | null }> => post(`/api/challenges/${id}/verdict`, body);

/** Yields server-sent events from a POST, which EventSource cannot do. */
export async function* compilePaper(form: FormData, signal?: AbortSignal): AsyncGenerator<CompileEvent> {
  const reply = await request('/api/compile', { method: 'POST', body: form, signal });
  const reader = reply.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let finished = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop()!;
    for (const block of blocks) {
      const event = block.match(/^event: (.*)$/m)?.[1];
      const data = block.match(/^data: (.*)$/m)?.[1];
      if (!event || !data) continue;
      if (event === 'result' || event === 'error') finished = true;
      yield { event, data: JSON.parse(data) } as CompileEvent;
    }
  }
  if (!finished) throw new ApiError('interrupted', 'The connection closed before the simulation was ready. Please try again.');
}
