import { useRef, useState } from 'react';
import type { Metrics, Perturbation, ScientificModelSpec, Trace, Verdict } from '../shared/schemas';
import { ApiError, createChallenge, getVerdict } from './api';
import type { Change } from './SimStage';

type Result = { baseline: Metrics; counterfactual: Metrics | null; change: Change | null };
export type Outcome = { verdict: Verdict; claim: ScientificModelSpec['claims'][number]; baseline: Metrics; counterfactual: Metrics; traces: Trace[] };
export type ChallengeState = {
  phase: 'idle' | 'translating' | 'running' | 'judging' | 'done' | 'failed';
  perturbation: Perturbation | null;
  change: Change | null;
  outcome: Outcome | null;
  error: string;
  /** The model has no parameter for this hypothesis. */
  unsupported: boolean;
};
const IDLE: ChallengeState = { phase: 'idle', perturbation: null, change: null, outcome: null, error: '', unsupported: false };

export function useChallenge(slug: string) {
  const [state, setState] = useState(IDLE);
  // Replies that belong to an older run are dropped by comparing this object.
  const current = useRef<{ id?: string; change?: Change; trace?: Trace } | null>(null);

  const fail = (run: object, error: unknown) => {
    if (current.current !== run) return;
    current.current = null;
    setState((s) => ({ ...s, phase: 'failed', error: (error as Error).message, unsupported: error instanceof ApiError && error.code === 'unsupported' }));
  };

  async function submit(prompt: string, params: Record<string, number>, info: { duration: number; timeUnit: string }) {
    const run: { id?: string; change?: Change; trace?: Trace } = {};
    current.current = run;
    setState({ ...IDLE, phase: 'translating' });
    try {
      const { id, perturbation, trace } = await createChallenge({ slug, prompt, params, duration: info.duration, timeUnit: info.timeUnit });
      if (current.current !== run) return;
      run.id = id;
      run.trace = trace;
      run.change = { overrides: perturbation.overrides, time: perturbation.startTime };
      setState({ ...IDLE, phase: 'running', perturbation, change: run.change });
    } catch (error) { fail(run, error); }
  }

  /** The stage sends a result for every run. Only the run with this challenge's change is judged. */
  async function onResult({ baseline, counterfactual, change }: Result) {
    const run = current.current;
    if (!run?.id || !run.change || !counterfactual || JSON.stringify(change) !== JSON.stringify(run.change)) return;
    const { id, trace } = run;
    run.id = undefined; // One verdict per challenge.
    setState((s) => ({ ...s, phase: 'judging' }));
    try {
      const reply = await getVerdict(id, { baseline, counterfactual });
      if (current.current !== run) return;
      const traces = [trace, reply.trace].filter((item) => item != null);
      setState((s) => ({ ...s, phase: 'done', outcome: { verdict: reply.verdict, claim: reply.claim, baseline, counterfactual, traces } }));
    } catch (error) { fail(run, error); }
  }

  const reset = () => {
    current.current = null;
    setState((s) => (s === IDLE ? s : IDLE));
  };
  const abort = (message: string) => { if (current.current) fail(current.current, new Error(message)); };
  return { state, submit, onResult, reset, abort };
}
