import { useEffect, useRef, useState } from 'react';
import type { Check, ScientificModelSpec } from '../shared/schemas';
import { compilePaper, sendReport, type Simulation } from './api';
import { navigate } from './Link';

export type CompileState = {
  phase: 'idle' | 'extract' | 'synthesize' | 'verify' | 'repair' | 'failed';
  title: string;
  equations: ScientificModelSpec['equations'];
  /** The bundle to check in the sandbox. */
  candidate: Simulation | null;
  error: string;
};
const IDLE: CompileState = { phase: 'idle', title: '', equations: [], candidate: null, error: '' };

export function useCompile() {
  const [state, setState] = useState(IDLE);
  const patch = (next: Partial<CompileState>) => setState((s) => ({ ...s, ...next }));
  const run = useRef<{ stop: AbortController; token: string; reported: number } | null>(null);
  useEffect(() => () => { run.current?.stop.abort(); run.current = null; }, []);

  const fail = (mine: object, error: unknown) => {
    if (run.current !== mine) return;
    run.current = null;
    patch({ phase: 'failed', candidate: null, error: (error as Error).message });
  };

  async function start(form: FormData) {
    const mine = { stop: new AbortController(), token: '', reported: -1 };
    run.current = mine;
    setState({ ...IDLE, phase: 'extract' });
    try {
      for await (const { event, data } of compilePaper(form, mine.stop.signal)) {
        if (run.current !== mine) return;
        if (event === 'stage') patch({ phase: data.stage });
        if (event === 'extracted') patch({ title: data.title, equations: data.equations });
        if (event === 'error') return fail(mine, data);
        if (event === 'result') {
          if (!data.token) return navigate(`/sim/${data.simulation.slug}`);
          mine.token = data.token;
          patch({ phase: 'verify', candidate: data.simulation });
        }
      }
    } catch (error) { fail(mine, error); }
  }

  /** One report per bundle: a single failure can raise both a failed check and an error. */
  async function report(ok: boolean, checks: Check[], error?: string) {
    const mine = run.current;
    const sim = state.candidate;
    if (!mine || !sim || mine.reported === sim.healAttempts) return;
    mine.reported = sim.healAttempts;
    if (!ok && sim.healAttempts < 2) patch({ phase: 'repair' });
    try {
      const { simulation } = await sendReport(sim.slug, { token: mine.token, ok, checks, error });
      if (run.current !== mine) return;
      if (simulation.status === 'passed') return navigate(`/sim/${simulation.slug}`);
      if (simulation.status === 'failed') {
        const reasons = checks.filter((c) => c.blocking && !c.pass).map((c) => `${c.label}: ${c.detail}`).join('; ');
        return fail(mine, new Error(`The simulation still failed its checks after two repairs. ${reasons || error || ''}`));
      }
      patch({ phase: 'verify', candidate: simulation });
    } catch (reason) { fail(mine, reason); }
  }

  return { state, start, report };
}
