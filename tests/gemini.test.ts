import { beforeEach, expect, test, vi } from 'vitest';
import * as z from 'zod';

const create = vi.hoisted(() => vi.fn());
vi.mock('@google/genai', () => ({ GoogleGenAI: class { interactions = { create }; } }));
const { askGemini } = await import('../src/server/gemini');

const call = (models = ['m'], check?: (data: { a: number }) => string[]) => askGemini({ apiKey: 'k', models, timeoutMs: 9, check, stage: 's', thinking: 'low', system: '', prompt: 'p', schema: z.object({ a: z.number() }) });
const apiError = (status: number, body: string) => Object.assign(new Error('API error occurred'), { status, body });
beforeEach(() => { create.mockReset(); vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void) => { run(); return 0; }) as never); });

test('returns parsed data, and counts thinking as output tokens', async () => {
  create.mockResolvedValue({ output_text: '{"a":1}', usage: { total_input_tokens: 5, total_output_tokens: 2, total_thought_tokens: 3 } });
  expect(await call()).toMatchObject({ data: { a: 1 }, trace: { inputTokens: 5, outputTokens: 5 } });
});
test('retries a busy model, then succeeds', async () => {
  create.mockRejectedValueOnce(apiError(503, 'service_unavailable')).mockResolvedValue({ output_text: '{"a":1}' });
  await call();
  expect(create).toHaveBeenCalledTimes(2);
});
test.each([
  [429, 'rate_limit_exceeded', 'busy', 3],
  [429, '{"error":{"code":"quota_exceeded"}}', 'quota', 1],
  [429, 'Rate limit exceeded (limit: 20 requests per day on Free Tier)', 'quota', 1],
  [402, 'payment_required', 'quota', 1],
  [400, 'API key not valid', 'failed', 1],
])('status %i %s becomes %s after %i calls', async (status, body, code, calls) => {
  create.mockRejectedValue(apiError(status, body));
  await expect(call()).rejects.toMatchObject({ code });
  expect(create).toHaveBeenCalledTimes(calls);
});
test.each([[503, 'service_unavailable'], [429, 'quota_exceeded'], [undefined, 'timed out']])('moves to the next model on %s %s, and the trace names it', async (status, body) => {
  create.mockRejectedValueOnce(apiError(status as number, body)).mockResolvedValue({ output_text: '{"a":1}' });
  expect((await call(['deep', 'backup'])).trace.model).toBe('backup');
  expect(create.mock.calls.map(([request]) => request.model)).toEqual(['deep', 'backup']);
});
test('a backup model can think harder than the first choice', async () => {
  create.mockRejectedValueOnce(apiError(503, 'x')).mockResolvedValue({ output_text: '{"a":1}' });
  await askGemini({ apiKey: 'k', models: ['deep', 'backup'], timeoutMs: 9, stage: 's', thinking: 'medium', backupThinking: 'high', system: '', prompt: 'p', schema: z.object({ a: z.number() }) });
  expect(create.mock.calls.map(([request]) => request.generation_config.thinking_level)).toEqual(['medium', 'high']);
});
test('tells Gemini what was wrong before asking again', async () => {
  create.mockResolvedValueOnce({ output_text: '{"a":1}' }).mockResolvedValue({ output_text: '{"a":2}' });
  expect((await call(['m'], ({ a }) => (a === 1 ? ['a must not be 1'] : []))).data).toEqual({ a: 2 });
  expect(JSON.stringify(create.mock.calls[1][0].input)).toContain('a must not be 1');
});
test.each(['not json', '{"a":"x"}'])('rejects unusable output %s', async (output_text) => {
  create.mockResolvedValue({ output_text });
  await expect(call()).rejects.toMatchObject({ code: 'bad_output' });
});
test('sends no pattern keyword but still enforces it', async () => {
  create.mockResolvedValue({ output_text: '{"k":"NOT OK"}' });
  const schema = z.object({ k: z.string().regex(/^[a-z]+$/) });
  await expect(askGemini({ apiKey: 'k', models: ['m'], timeoutMs: 9, stage: 's', thinking: 'low', system: '', prompt: 'p', schema })).rejects.toMatchObject({ code: 'bad_output' });
  expect(JSON.stringify(create.mock.calls[0][0].response_format)).not.toContain('pattern');
});
