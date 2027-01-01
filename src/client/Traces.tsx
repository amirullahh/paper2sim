import type { Trace } from '../shared/schemas';

const STAGES: Record<string, string> = { extract: 'Read paper', synthesize: 'Write simulation', heal: 'Repair', perturb: 'Translate hypothesis', verdict: 'Judge claim' };

export function Traces({ traces }: { traces: Trace[] }) {
  return (
    <ul className="space-y-1.5 text-xs">
      {traces.map((t, i) => (
        <li key={i} className="flex flex-wrap justify-between gap-x-3">
          <span>{STAGES[t.stage] ?? t.stage} <span className="text-muted">with {t.model}</span></span>
          <span className="font-mono tabular-nums text-muted">{(t.latencyMs / 1000).toFixed(1)} s, {(t.inputTokens + t.outputTokens).toLocaleString('en-US')} tokens</span>
        </li>
      ))}
    </ul>
  );
}
