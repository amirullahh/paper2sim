import { useEffect, useMemo, useRef, useState } from 'react';
import type { Check, Metrics, ScientificModelSpec, Trace } from '../shared/schemas';
import { getSimulation } from './api';
import { ChallengePanel } from './ChallengePanel';
import { Dock } from './Dock';
import { EquationsPanel } from './EquationsPanel';
import { formatNumber, formatValue } from './format';
import { Link } from './Link';
import { ParametersPanel } from './ParametersPanel';
import { paramsFromSearch, toShareUrl } from './shareLink';
import { SimStage, type Series, type StageHandle, type Theme } from './SimStage';
import { defaultPresets, specimens } from './specimens';
import { Traces } from './Traces';
import { useChallenge } from './useChallenge';

type Model = { slug: string; spec: ScientificModelSpec; bundle: string; presets: string[]; sourceUrl: string | null; traces: Trace[] | null; checks?: Check[] };

function findCurated(slug: string): Model | null {
  const found = specimens.find((item) => item.slug === slug);
  return found ? { ...found, sourceUrl: null, traces: null } : null;
}

export function WorkbenchPage({ slug, theme }: { slug: string; theme: Theme }) {
  const [model, setModel] = useState(() => findCurated(slug));
  const [error, setError] = useState('');
  useEffect(() => {
    if (model) return;
    getSimulation(slug).then(
      ({ simulation: s }) => setModel({ slug, spec: s.spec, bundle: s.code, presets: defaultPresets(s.spec), sourceUrl: s.sourceUrl, traces: s.traces, checks: s.checks }),
      (reason) => setError(reason.message),
    );
  }, [slug, model]);

  if (error) return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <h1 className="font-display text-3xl">This simulation did not open</h1>
      <p className="mt-3 text-muted">{error}</p>
      <Link href="/specimens" className="btn-primary mt-6">Browse specimens</Link>
    </div>
  );
  return model ? <Workbench model={model} theme={theme} /> : <p role="status" className="px-4 py-20 text-center text-muted">Loading simulation…</p>;
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
type Result = { baseline: Metrics; counterfactual: Metrics | null };

function Workbench({ model, theme }: { model: Model; theme: Theme }) {
  const { spec, slug } = model;
  const [params, setParams] = useState(() => paramsFromSearch(location.search, spec));
  const [info, setInfo] = useState<{ duration: number; timeUnit: string; series: Series[] } | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [crash, setCrash] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [startPaused] = useState(reducedMotion);
  const [playing, setPlaying] = useState(!startPaused);
  const [speed, setSpeed] = useState(1);
  const [compare, setCompare] = useState(true);
  const [shared, setShared] = useState<'' | 'copied' | 'manual'>('');

  const stage = useRef<StageHandle>(null);
  const time = useRef<HTMLSpanElement>(null);
  const values = useRef<Record<string, HTMLElement | null>>({});
  const input = useRef<HTMLTextAreaElement>(null);
  const challenge = useChallenge(slug);
  const { change, perturbation } = challenge.state;

  useEffect(() => { document.title = `${spec.title} | Paper2Sim`; }, [spec]);

  const play = (on: boolean) => { setPlaying(on); stage.current?.control({ playing: on }); };
  const keys = useRef({ toggle: () => {}, restart: () => {} });
  keys.current = { toggle: () => play(!playing), restart: () => stage.current?.control({ reset: true }) };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.target as Element).closest('input, textarea, button, select, a, summary')) return;
      if (event.key === ' ') keys.current.toggle();
      else if (event.key === 'r' || event.key === 'R') keys.current.restart();
      else if (event.key === '/') input.current?.focus();
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const changeParams = (next: Record<string, number>) => { challenge.reset(); setParams(next); setShared(''); };
  const submit = (prompt: string) => {
    if (!info) return;
    setCompare(true);
    play(!reducedMotion());
    void challenge.submit(prompt, params, info);
  };
  const shareUrl = toShareUrl(location.origin, slug, spec, params);
  const share = () => navigator.clipboard.writeText(shareUrl).then(() => setShared('copied'), () => setShared('manual'));

  const shownChange = compare ? change : null;
  const passed = checks?.filter((c) => c.pass).length ?? 0;
  const summary = useMemo(() => {
    if (!result) return '';
    const read = (metrics: Metrics) => spec.metrics.map((m) => `${m.label} ${formatValue(metrics[m.key], m.unit)}`).join(', ');
    return `Simulation finished. ${read(result.baseline)}.${result.counterfactual ? ` With your change: ${read(result.counterfactual)}.` : ''}`;
  }, [result, spec]);

  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-10 pt-4 sm:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-4xl">
          <h1 className="font-display text-2xl leading-tight sm:text-3xl">{spec.title}</h1>
          <p className="mt-1 text-sm text-muted">{spec.authors}</p>
          <p className="mt-1 max-w-[72ch] text-sm text-muted">{spec.summary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {model.sourceUrl && <a className="btn" href={model.sourceUrl} target="_blank" rel="noreferrer">Read on arXiv</a>}
          <Link href="/specimens" className="btn">Paste arXiv link</Link>
          <button className="btn-primary" onClick={share}>Share</button>
          <span role="status" className="text-sm text-muted">{shared === 'copied' && 'Link copied'}</span>
        </div>
        {shared === 'manual' && (
          <label className="w-full text-sm text-muted">Copy this link
            <input className="field mt-1 w-full font-mono" readOnly value={shareUrl} onFocus={(event) => event.target.select()} />
          </label>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="stage-frame lg:sticky lg:top-18">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-b border-line bg-elevated px-3 py-2 text-sm">
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {info?.series.map((s) => (
                <li key={s.key} className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ background: theme.chart[s.color % 4] }} />
                  {s.label} <span ref={(el) => { values.current[s.key] = el; }} className="min-w-[5ch] font-mono tabular-nums" />
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-4">
              {checks && (
                <details className="popover">
                  <summary className="link-like">{`Checks passed ${passed}/${checks.length}`}</summary>
                  <ul>
                    {checks.map((c) => (
                      <li key={c.id}><strong className={c.pass ? 'text-green' : 'text-orange'}>{c.pass ? 'Pass' : 'Miss'}</strong> {c.label}{c.detail && <span className="block text-xs text-muted">{c.detail}</span>}</li>
                    ))}
                    {model.traces && <li className="text-xs text-muted">Gemini wrote the model checks too. They catch numerical errors, not a misread paper.</li>}
                  </ul>
                </details>
              )}
              {model.traces
                ? <details className="popover"><summary className="link-like">Gemini trace</summary><div><Traces traces={model.traces} /></div></details>
                : <span className="text-muted">Curated · no live Gemini call</span>}
            </div>
          </div>

          <div className="lab-grid relative h-[440px] lg:h-[clamp(420px,calc(100dvh-20rem),760px)]">
            {crash ? (
              <div className="grid h-full place-content-center gap-3 p-6 text-center">
                <p>The simulation stopped: {crash}</p>
                <button className="btn mx-auto" onClick={() => location.reload()}>Reload</button>
              </div>
            ) : (
              <SimStage
                ref={stage} bundle={model.bundle} spec={spec} checks={model.checks} params={params} change={shownChange} theme={theme} paused={startPaused}
                onReady={setInfo}
                onChecks={(report) => {
                  setChecks(report.checks);
                  if (!report.ok) setCrash(report.checks.filter((c) => c.blocking && !c.pass).map((c) => c.detail).join('; '));
                }}
                onResult={(next) => { setResult(next); void challenge.onResult(next); }}
                onFrame={(frame) => {
                  if (time.current) time.current.textContent = frame.t.toFixed(info && info.duration < 50 ? 1 : 0);
                  for (const [key, el] of Object.entries(values.current)) if (el) el.textContent = formatNumber(frame.values[key]);
                }}
                onError={({ message }) => { setCrash(message); challenge.abort('The simulation stopped. Reload the page and try again.'); }}
              />
            )}
            {!info && !crash && <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">{model.checks ? 'Running the simulation…' : 'Running the checks…'}</p>}
          </div>
          <Dock
            playing={playing} speed={speed} compare={compare} canCompare={change !== null} timeRef={time} timeUnit={info?.timeUnit ?? ''}
            onPlay={() => play(!playing)} onRestart={() => stage.current?.control({ reset: true })}
            onSpeed={(next) => { setSpeed(next); stage.current?.control({ speed: next }); }} onCompare={setCompare}
          />
          <p className="sr-only" role="status">{summary}</p>
        </div>

        <aside className="divide-y divide-line rounded-lg border border-line bg-elevated">
          <ChallengePanel
            spec={spec} presets={model.presets} timeUnit={info?.timeUnit ?? ''} state={challenge.state} ready={info !== null && !crash} inputRef={input}
            onSubmit={submit} onClear={challenge.reset}
          />
          <ParametersPanel
            spec={spec} params={params} baseline={result?.baseline ?? null} counterfactual={shownChange && perturbation ? result?.counterfactual ?? null : null}
            onChange={changeParams} onActive={setActiveKey}
          />
          <EquationsPanel spec={spec} activeKey={activeKey} />
        </aside>
      </div>
    </div>
  );
}
