import { GoogleGenAI } from '@google/genai';
import * as z from 'zod';
import type { Trace } from '../shared/schemas';

export class GeminiError extends Error {
  constructor(public code: 'busy' | 'quota' | 'bad_output' | 'failed', message: string) { super(message); }
}

type Options<T extends z.ZodType> = {
  apiKey: string;
  /** In order of preference. Later models are used when earlier ones are busy, slow or wrong. */
  models: string[];
  /** Longest wait for one call. */
  timeoutMs: number;
  stage: string;
  thinking: 'minimal' | 'low' | 'medium' | 'high';
  /** Used after the first try, when a smaller model takes over. */
  backupThinking?: 'high';
  system: string;
  prompt: string;
  /** A public HTTPS link that Gemini opens itself, or base64 data. */
  pdf?: { uri: string } | { data: string };
  schema: T;
  /** Rules beyond the shape. Returns problems, empty when usable. */
  check?: (data: z.infer<T>) => string[];
};

// Gemini does not document support for "pattern". Zod still enforces it on the reply.
const toGeminiSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { override: ({ jsonSchema }) => { delete jsonSchema.pattern; } }) as Record<string, unknown>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tries each model once, then the last one twice more. A busy, slow or wrong model never ends the request by itself. */
export async function askGemini<T extends z.ZodType>(o: Options<T>): Promise<{ data: z.infer<T>; trace: Trace }> {
  const ai = new GoogleGenAI({ apiKey: o.apiKey });
  const startedAt = Date.now();
  const document = o.pdf ? [{ type: 'document' as const, ...o.pdf, mime_type: 'application/pdf' as const }] : [];
  const last = o.models[o.models.length - 1];
  const queue = [...o.models, last, last];
  let feedback = '';

  for (let attempt = 0; ; attempt++) {
    const model = queue[attempt];
    let problem: GeminiError;
    try {
      const reply = await ai.interactions.create({
        model,
        store: false,
        system_instruction: o.system,
        input: [...document, { type: 'text', text: o.prompt + feedback }],
        generation_config: { thinking_level: attempt ? o.backupThinking ?? o.thinking : o.thinking },
        response_format: { type: 'text', mime_type: 'application/json', schema: toGeminiSchema(o.schema) },
      }, { maxRetries: 0, timeout: o.timeoutMs }); // Failed calls still count against quota, so this loop is the only retry.
      const result = read(reply.output_text, o);
      if ('data' in result) return {
        data: result.data,
        trace: {
          stage: o.stage,
          model,
          latencyMs: Date.now() - startedAt,
          inputTokens: reply.usage?.total_input_tokens ?? 0,
          outputTokens: (reply.usage?.total_output_tokens ?? 0) + (reply.usage?.total_thought_tokens ?? 0),
        },
      };
      problem = new GeminiError('bad_output', `${o.stage}: ${result.problem}`);
      feedback = `\n\nYour previous answer was rejected by a validator. Fix this:\n${result.problem.slice(0, 1500)}`;
    } catch (error) {
      // The SDK keeps the API's own error text in body; message only holds the status.
      const { status, body, message: summary } = error as Error & { status?: number; body?: string };
      const message = `${status ?? ''} ${body ?? summary}`.slice(0, 1000);
      if (status === 402) throw new GeminiError('quota', message); // An empty balance stops every model.
      // No status means a timeout or a dropped connection.
      if (status !== undefined && status !== 429 && status < 500) throw new GeminiError('failed', message);
      problem = new GeminiError(/quota_exceeded|per day/.test(message) ? 'quota' : 'busy', message);
    }
    console.warn(JSON.stringify({ stage: o.stage, model, attempt, code: problem.code, message: problem.message.slice(0, 500) }));
    const next = queue[attempt + 1];
    // A used-up daily quota is counted per model and does not recover within seconds.
    if (!next || (problem.code === 'quota' && next === model)) throw problem;
    if (next === model) await wait(1000 * 2 ** attempt + Math.random() * 500);
  }
}

function read<T extends z.ZodType>(text: string | undefined, o: Options<T>): { data: z.infer<T> } | { problem: string } {
  let json: unknown;
  try { json = JSON.parse(text ?? ''); } catch { return { problem: 'reply was not JSON' }; }
  const parsed = o.schema.safeParse(json);
  if (!parsed.success) return { problem: z.prettifyError(parsed.error) };
  const problems = o.check?.(parsed.data) ?? [];
  return problems.length ? { problem: problems.join('; ') } : { data: parsed.data };
}
