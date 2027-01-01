import { beforeEach, expect, test, vi } from 'vitest';
import * as z from 'zod';

const create = vi.hoisted(() => vi.fn());
vi.mock('@google/genai', () => ({ GoogleGenAI: class { interactions = { create }; } }));
const { askGemini } = await import('../src/server/gemini');

const call = () => askGemini({ apiKey: 'k', model: 'm', stage: 's', thinking: 'low', system: '', prompt: 'p', schema: z.object({ a: z.number() }) });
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
  [402, 'payment_required', 'quota', 1],
  [400, 'API key not valid', 'failed', 1],
])('status %i %s becomes %s after %i calls', async (status, body, code, calls) => {
  create.mockRejectedValue(apiError(status, body));
  await expect(call()).rejects.toMatchObject({ code });
  expect(create).toHaveBeenCalledTimes(calls);
});
test.each(['not json', '{"a":"x"}'])('rejects unusable output %s', async (output_text) => {
  create.mockResolvedValue({ output_text });
  await expect(call()).rejects.toMatchObject({ code: 'bad_output' });
});
test('sends no pattern keyword but still enforces it', async () => {
  create.mockResolvedValue({ output_text: '{"k":"NOT OK"}' });
  const schema = z.object({ k: z.string().regex(/^[a-z]+$/) });
  await expect(askGemini({ apiKey: 'k', model: 'm', stage: 's', thinking: 'low', system: '', prompt: 'p', schema })).rejects.toMatchObject({ code: 'bad_output' });
  expect(JSON.stringify(create.mock.calls[0][0].response_format)).not.toContain('pattern');
});
