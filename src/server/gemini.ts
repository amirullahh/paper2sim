import { GoogleGenAI } from '@google/genai';
import * as z from 'zod';
import type { Trace } from '../shared/schemas';

export class GeminiError extends Error {
  constructor(public code: 'busy' | 'quota' | 'bad_output' | 'failed', message: string) { super(message); }
}

type Options<T extends z.ZodType> = {
  apiKey: string;
  model: string;
  stage: string;
  thinking: 'minimal' | 'low' | 'medium' | 'high';
  system: string;
  prompt: string;
  /** A public HTTPS link that Gemini opens itself, or base64 data. */
  pdf?: { uri: string } | { data: string };
  schema: T;
};

// Gemini does not document support for "pattern". Zod still enforces it on the reply.
const toGeminiSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { override: ({ jsonSchema }) => { delete jsonSchema.pattern; } }) as Record<string, unknown>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function askGemini<T extends z.ZodType>(o: Options<T>): Promise<{ data: z.infer<T>; trace: Trace }> {
  const ai = new GoogleGenAI({ apiKey: o.apiKey });
  const startedAt = Date.now();
  const document = o.pdf ? [{ type: 'document' as const, ...o.pdf, mime_type: 'application/pdf' as const }] : [];

  for (let attempt = 0; ; attempt++) {
    try {
      const reply = await ai.interactions.create({
        model: o.model,
        store: false,
        system_instruction: o.system,
        input: [...document, { type: 'text', text: o.prompt }],
        generation_config: { thinking_level: o.thinking },
        response_format: { type: 'text', mime_type: 'application/json', schema: toGeminiSchema(o.schema) },
      }, { maxRetries: 0 }); // Failed calls still count against quota, so this loop is the only retry.
      let json: unknown;
      try { json = JSON.parse(reply.output_text ?? ''); } catch { throw new GeminiError('bad_output', `${o.stage}: reply was not JSON`); }
      const parsed = o.schema.safeParse(json);
      if (!parsed.success) throw new GeminiError('bad_output', `${o.stage}: ${z.prettifyError(parsed.error)}`);
      return {
        data: parsed.data,
        trace: {
          stage: o.stage,
          model: o.model,
          latencyMs: Date.now() - startedAt,
          inputTokens: reply.usage?.total_input_tokens ?? 0,
          outputTokens: (reply.usage?.total_output_tokens ?? 0) + (reply.usage?.total_thought_tokens ?? 0),
        },
      };
    } catch (error) {
      if (error instanceof GeminiError) throw error;
      // The SDK keeps the API's own error text in body; message only holds the status.
      const { status, body, message: summary } = error as Error & { status?: number; body?: string };
      const message = `${status ?? ''} ${body ?? summary}`.slice(0, 1000);
      // A used-up daily quota or empty balance does not recover within seconds.
      if (status === 402 || /quota_exceeded/.test(message)) throw new GeminiError('quota', message);
      if (status !== 429 && status !== 503) throw new GeminiError('failed', message);
      if (attempt === 2) throw new GeminiError('busy', message);
      await wait(1000 * 2 ** attempt + Math.random() * 500);
    }
  }
}
