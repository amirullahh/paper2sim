import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import type { Check, Metrics, ScientificModelSpec } from '../shared/schemas';
import { buildSandboxHtml } from './sandbox';

export type Change = { overrides: Record<string, number>; time: number };
export type Theme = { fg: string; muted: string; border: string; chart: [string, string, string, string] };
export type Series = { key: string; label: string; color: number };
export type StageHandle = { control(action: { playing?: boolean; speed?: number; reset?: boolean }): void };

type Props = {
  ref?: Ref<StageHandle>;
  bundle: string;
  spec: ScientificModelSpec;
  /** The stored report of a saved simulation. Without it the sandbox runs every check first. */
  checks?: Check[];
  params: Record<string, number>;
  /** Keep the same object between renders. A new object restarts the comparison. */
  change: Change | null;
  theme: Theme;
  paused: boolean;
  onReady(info: { duration: number; timeUnit: string; series: Series[] }): void;
  onChecks(report: { ok: boolean; checks: Check[] }): void;
  onResult(result: { baseline: Metrics; counterfactual: Metrics | null; change: Change | null }): void;
  onFrame(frame: { t: number; values: Record<string, number> }): void;
  onError(error: { message: string; stack: string }): void;
};

export function SimStage(props: Props) {
  const { bundle, spec, params, change, theme } = props;
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const html = useMemo(() => buildSandboxHtml(bundle), [bundle]);
  const [readyHtml, setReadyHtml] = useState<string | null>(null);
  const ready = readyHtml === html;
  const post = (data: object) => frame.current?.contentWindow?.postMessage(data, '*');

  useEffect(() => {
    const onMessage = ({ source, data }: MessageEvent) => {
      if (!frame.current || source !== frame.current.contentWindow || !data) return;
      const p = latest.current;
      switch (data.type) {
        case 'boot': return post({ type: 'start', spec: p.spec, checks: p.checks, params: p.params, theme: p.theme, paused: p.paused });
        case 'verified': return p.onChecks(data.report);
        case 'ready': setReadyHtml(html); return p.onReady(data);
        case 'result': return p.onResult(data);
        case 'frame': return p.onFrame(data);
        case 'error': return p.onError({ message: String(data.message), stack: String(data.stack) });
      }
    };
    addEventListener('message', onMessage);
    return () => removeEventListener('message', onMessage);
  }, [html]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => post({ type: 'params', params }), 80); // A run takes about 0.1 s, so dragging must not queue runs.
    return () => clearTimeout(timer);
  }, [ready, params]);
  useEffect(() => { if (ready) post({ type: 'compare', change }); }, [ready, change]);
  useEffect(() => { if (ready) post({ type: 'theme', theme }); }, [ready, theme]);
  useImperativeHandle(props.ref, () => ({ control: (action) => post({ type: 'control', ...action }) }), []);

  // The frame page is light. A different color-scheme would make browsers paint it opaque white.
  // A new key forces a new frame, so old generated code can never share a worker with new code.
  return <iframe key={html} ref={frame} title={`Simulation: ${spec.title}`} sandbox="allow-scripts" srcDoc={html} className="block h-full w-full border-0" style={{ colorScheme: 'light' }} />;
}
