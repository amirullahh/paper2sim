import { useEffect, useState, type FormEvent } from 'react';
import { parseArxivId } from '../shared/arxiv';
import { getFeatured } from './api';
import { Equation } from './Equation';
import { Link } from './Link';
import { SimStage, type Theme } from './SimStage';
import { specimens } from './specimens';
import { Thumbnail } from './Thumbnail';
import { useCompile, type CompileState } from './useCompile';

const STEPS = [['extract', 'Read the paper'], ['synthesize', 'Write the simulation'], ['verify', 'Check it in your browser']] as const;
const noop = () => {};

function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="font-mono tabular-nums">{seconds} s</span>;
}

function Progress({ state }: { state: CompileState }) {
  const active = STEPS.findIndex(([id]) => id === (state.phase === 'repair' ? 'verify' : state.phase));
  return (
    <div className="mt-8 border-t border-line pt-6">
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map(([id, label], i) => (
          <li key={id} aria-current={i === active ? 'step' : undefined} className={`border-t-2 pt-2 text-sm ${i < active ? 'border-green' : i === active ? 'border-blue' : 'border-line text-muted'}`}>
            {i + 1}. {label}{i < active && <span className="text-muted"> (done)</span>}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted"><Elapsed /> elapsed. This usually takes one to three minutes. Keep this tab open.</p>
      <div aria-live="polite">
        {state.phase === 'repair' && <p className="mt-3 text-sm">Fixing the simulation, attempt {(state.candidate?.healAttempts ?? 0) + 1} of 2</p>}
        {state.title && <h2 className="mt-6 font-display text-xl">{state.title}</h2>}
      </div>
      {state.equations.length > 0 && (
        <div tabIndex={0} role="group" aria-label="Extracted equations" className="mt-2 max-w-2xl overflow-x-auto">
          {state.equations.map((eq) => <div key={eq.id} className="py-1"><Equation latex={eq.latex} label={eq.meaning} /><p className="text-xs text-muted">{eq.meaning}</p></div>)}
        </div>
      )}
    </div>
  );
}

export function CompilerPage({ theme }: { theme: Theme }) {
  const [link, setLink] = useState('');
  const [hint, setHint] = useState('');
  const [featured, setFeatured] = useState<Awaited<ReturnType<typeof getFeatured>>>({ simulations: [], uploads: false });
  const { state, start, report } = useCompile();
  const busy = state.phase !== 'idle' && state.phase !== 'failed';
  useEffect(() => {
    document.title = 'Specimens | Paper2Sim';
    getFeatured().then(setFeatured, noop); // The curated list still works without the API.
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('file');
    const hasFile = file instanceof File && file.size > 0;
    if (!hasFile) form.delete('file');
    if (hasFile && file.size > 8 * 1024 * 1024) return setHint('This PDF is larger than 8 MB.');
    if (!hasFile && !parseArxivId(link)) return setHint('Enter an arXiv link or ID such as 2003.00122.');
    setHint('');
    void start(form);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pt-14">
      <h1 className="max-w-3xl font-display text-4xl leading-[1.05] sm:text-5xl">Paste a paper. Get a simulation you can argue with.</h1>
      <p className="mt-4 max-w-[62ch] text-muted">Gemini reads the paper, writes its model as a small simulation and repairs it until it passes the checks. It works best on papers with a clear set of equations or agent rules.</p>

      <form onSubmit={submit} className="mt-7 max-w-3xl" noValidate>
        <label htmlFor="arxiv" className="text-sm">arXiv link or ID</label>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row">
          <input id="arxiv" name="arxiv" className="field grow" value={link} placeholder="arxiv.org/abs/2003.00122" autoComplete="off" spellCheck={false}
            aria-invalid={hint !== ''} aria-describedby="arxiv-hint" disabled={busy} onChange={(event) => { setLink(event.target.value); setHint(''); }} />
          <button className="btn-primary" disabled={busy}>{busy ? 'Compiling…' : 'Compile paper'}</button>
        </div>
        {featured.uploads && (
          <div className="mt-3 text-sm">
            <label htmlFor="file">Or a PDF, up to 8 MB</label>
            <input id="file" name="file" type="file" accept=".pdf,application/pdf" disabled={busy} className="mt-1 block" />
            <p className="mt-1 max-w-[72ch] text-xs text-muted">The PDF is sent to the Gemini API and not stored. On the free tier Google may use it to improve its products. Do not upload confidential papers. Anyone with the link can open the result.</p>
          </div>
        )}
        <p id="arxiv-hint" role="alert" className="mt-2 text-sm text-orange">{hint}</p>
      </form>

      {state.phase === 'failed' && (
        <div role="alert" className="max-w-3xl border-l-2 border-orange pl-4 text-sm">
          <p>{state.error}</p>
          <p className="mt-1 text-muted">Try another paper, or open one of the simulations below.</p>
        </div>
      )}
      {busy && <Progress state={state} />}
      {state.candidate && (
        <div className="lab-grid stage-frame mt-4 h-80 max-w-2xl">
          <SimStage
            key={state.candidate.healAttempts} bundle={state.candidate.code} spec={state.candidate.spec} change={null} theme={theme} paused
            params={Object.fromEntries(state.candidate.spec.parameters.map((p) => [p.key, p.default]))}
            onChecks={(result) => void report(result.ok, result.checks)} onError={(error) => void report(false, [], `${error.message}\n${error.stack}`)}
            onReady={noop} onResult={noop} onFrame={noop}
          />
        </div>
      )}

      <h2 className="mt-14 font-display text-2xl">Ready to play</h2>
      <p className="mt-1 text-sm text-muted">Prepared in advance. Your challenges still go to Gemini live.</p>
      <ul className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {specimens.map((s) => (
          <li key={s.slug}>
            <Link href={`/sim/${s.slug}`} className="group block">
              <span className="lab-grid stage-frame block p-4 group-hover:border-blue"><Thumbnail slug={s.slug} theme={theme} /></span>
              <span className="mt-3 block font-display text-lg">{s.name}</span>
              <span className="mt-0.5 block text-sm text-muted">{s.spec.summary}</span>
            </Link>
          </li>
        ))}
      </ul>

      {featured.simulations.length > 0 && (
        <>
          <h2 className="mt-14 font-display text-2xl">Compiled from arXiv by Gemini</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {featured.simulations.map((s) => (
              <li key={s.slug} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
                <Link href={`/sim/${s.slug}`} className="link-like text-base">{s.title}</Link>
                {s.sourceUrl && <a href={s.sourceUrl} target="_blank" rel="noreferrer" className="text-sm text-muted underline underline-offset-4">Abstract on arXiv</a>}
              </li>
            ))}
          </ul>
        </>
      )}
      <footer className="mt-16 border-t border-line pt-4 text-xs text-muted">Thank you to arXiv for use of its open access interoperability.</footer>
    </div>
  );
}
