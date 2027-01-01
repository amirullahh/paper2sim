import type { Metrics, ScientificModelSpec } from '../shared/schemas';
import { Symbol } from './Equation';
import { sliderId } from './EquationsPanel';
import { formatChange, formatValue } from './format';

type Props = {
  spec: ScientificModelSpec;
  params: Record<string, number>;
  baseline: Metrics | null;
  counterfactual: Metrics | null;
  onChange(params: Record<string, number>): void;
  onActive(key: string | null): void;
};

export function ParametersPanel({ spec, params, baseline, counterfactual, onChange, onActive }: Props) {
  const changed = spec.parameters.some((p) => params[p.key] !== p.default);
  return (
    <section className="p-4">
      <div className="flex min-h-6 items-center justify-between">
        <h2 className="panel-title">Parameters</h2>
        {changed && (
          <button className="link-like text-sm" onClick={() => onChange(Object.fromEntries(spec.parameters.map((p) => [p.key, p.default])))}>Reset to defaults</button>
        )}
      </div>
      {spec.parameters.map((p) => (
        <div
          key={p.key} className="mt-3"
          onPointerEnter={() => onActive(p.key)} onPointerDown={() => onActive(p.key)} onPointerLeave={() => onActive(null)}
          onFocus={() => onActive(p.key)} onBlur={() => onActive(null)}
        >
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <label htmlFor={sliderId(p.key)}>{p.label} <Symbol latex={p.symbol} /></label>
            <span className="shrink-0 font-mono tabular-nums">{formatValue(params[p.key], p.unit)}</span>
          </div>
          <input
            id={sliderId(p.key)} type="range" className="slider" min={p.min} max={p.max} step={p.step} value={params[p.key]}
            aria-valuetext={formatValue(params[p.key], p.unit)}
            onChange={(event) => onChange({ ...params, [p.key]: Number(event.target.value) })}
          />
          <p className="text-xs text-muted">{p.origin === 'paper' ? `Default from the paper${p.page !== null ? `, PDF page ${p.page}` : ''}` : 'Assumed default'}</p>
        </div>
      ))}
      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3">
        {spec.metrics.map((m) => (
          <div key={m.key} className="min-w-0">
            <dt className="text-xs text-muted">{m.label}</dt>
            <dd className="mt-0.5 font-mono text-base tabular-nums">
              {baseline ? formatValue((counterfactual ?? baseline)[m.key], m.unit) : '…'}
              {baseline && counterfactual && <span className="block text-xs text-muted">{formatChange(baseline[m.key], counterfactual[m.key], m.unit)}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
