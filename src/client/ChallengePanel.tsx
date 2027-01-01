import { useState, type FormEvent, type Ref } from 'react';
import type { ScientificModelSpec } from '../shared/schemas';
import { formatChange, formatValue, plainQuote } from './format';
import { Traces } from './Traces';
import type { ChallengeState } from './useChallenge';

const STATUS = {
  holds: ['Claim holds', 'text-green'],
  weakened: ['Claim weakened', 'text-orange'],
  reversed: ['Claim reversed', 'text-pink'],
  no_effect: ['No measurable effect', 'text-muted'],
  inconclusive: ['Inconclusive', 'text-muted'],
} as const;
const PROGRESS = { translating: 'Gemini is turning your hypothesis into parameter changes', running: 'Running both versions in your browser', judging: 'Gemini is judging the claim from the results' };

type Props = {
  spec: ScientificModelSpec;
  presets: string[];
  timeUnit: string;
  state: ChallengeState;
  ready: boolean;
  inputRef: Ref<HTMLTextAreaElement>;
  onSubmit(prompt: string): void;
  onClear(): void;
};

export function ChallengePanel({ spec, presets, timeUnit, state, ready, inputRef, onSubmit, onClear }: Props) {
  const [text, setText] = useState('');
  const { phase, perturbation, outcome, error, unsupported } = state;
  const busy = phase === 'translating' || phase === 'running' || phase === 'judging';
  const claim = outcome?.claim ?? spec.claims[0];
  const health = /epidemi|health|disease|medic|infect/i.test(`${spec.domain} ${spec.title}`);

  const send = (prompt: string) => {
    if (busy || !ready || prompt.trim().length < 3) return;
    onSubmit(prompt.trim());
  };
  const submit = (event: FormEvent) => { event.preventDefault(); send(text); };

  return (
    <section className="p-4">
      <h2 className="panel-title">Challenge the paper</h2>
      <p className="mt-2 text-sm">{claim.statement}</p>
      {claim.quote && <blockquote className="mt-1 border-l-2 border-line pl-3 text-xs text-muted">“{plainQuote(claim.quote)}”{claim.page !== null && ` (PDF page ${claim.page})`}</blockquote>}

      <form onSubmit={submit} className="mt-3">
        <label htmlFor="hypothesis" className="text-sm text-muted">What would you change?</label>
        <textarea
          id="hypothesis" ref={inputRef} rows={2} minLength={3} maxLength={300} required value={text} placeholder={presets[0]}
          className="field mt-1 w-full resize-none"
          onChange={(event) => { setText(event.target.value); if (busy) onClear(); }}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}
        />
        <button className="btn-primary mt-2 w-full" disabled={busy || !ready || text.trim().length < 3}>{busy ? 'Testing…' : 'Test hypothesis'}</button>
      </form>
      <ul className="mt-2 flex flex-wrap gap-2">
        {presets.map((preset) => (
          <li key={preset}><button className="chip" disabled={busy || !ready} onClick={() => { setText(preset); send(preset); }}>{preset}</button></li>
        ))}
      </ul>

      <div aria-live="polite">
        {busy && <p className="mt-4 text-sm text-muted">{PROGRESS[phase]}…</p>}
        {phase === 'failed' && (
          <div className="mt-4 text-sm">
            <p>{error}</p>
            {unsupported && <p className="mt-1 text-muted">You can change: {spec.parameters.map((p) => p.label).join(', ')}.</p>}
          </div>
        )}
        {outcome && perturbation && (
          <div className="mt-4 border-t border-line pt-4">
            <p className={`font-display text-xl ${STATUS[outcome.verdict.status][1]}`}>{STATUS[outcome.verdict.status][0]}</p>
            <p className="mt-1 text-sm">{outcome.verdict.explanation}</p>
            <p className="mt-3 text-xs text-muted">
              {Object.entries(perturbation.overrides).map(([key, value]) => {
                const p = spec.parameters.find((item) => item.key === key)!;
                return `${p.label} ${formatValue(perturbation.from[key], p.unit)} to ${formatValue(value, p.unit)}`;
              }).join(', ')}
              {perturbation.startTime > 0 ? `, starting at ${formatValue(perturbation.startTime, timeUnit)}` : ', from the start'}
            </p>
            <table className="mt-2 w-full text-left text-xs">
              <thead className="text-muted"><tr><th className="py-1 font-normal">Result</th><th className="font-normal">Baseline</th><th className="font-normal">Yours</th><th className="font-normal">Change</th></tr></thead>
              <tbody className="font-mono tabular-nums">
                {spec.metrics.map((m) => (
                  <tr key={m.key} className="border-t border-line">
                    <th className="py-1.5 pr-2 font-sans font-normal">{m.label}</th>
                    <td className="pr-2">{formatValue(outcome.baseline[m.key], m.unit)}</td>
                    <td className="pr-2">{formatValue(outcome.counterfactual[m.key], m.unit)}</td>
                    <td>{formatChange(outcome.baseline[m.key], outcome.counterfactual[m.key], m.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details className="mt-3 text-sm"><summary className="link-like">Gemini calls</summary><div className="mt-2"><Traces traces={outcome.traces} /></div></details>
          </div>
        )}
      </div>
      {health && <p className="mt-4 text-xs text-muted">Educational model. Not public-health guidance.</p>}
    </section>
  );
}
