import { useEffect, useRef } from 'react';
import type { ScientificModelSpec } from '../shared/schemas';
import { Equation } from './Equation';

export const sliderId = (key: string) => `param-${key}`;

export function EquationsPanel({ spec, activeKey }: { spec: ScientificModelSpec; activeKey: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    for (const el of box.current!.querySelectorAll<HTMLElement>('[data-var]')) el.classList.toggle('lit', el.dataset.var === activeKey);
  }, [activeKey, spec]);

  return (
    <section className="p-4">
      <h2 className="panel-title">Equations</h2>
      <div
        ref={box} tabIndex={0} role="group" aria-label="Model equations" className="mt-2 overflow-x-auto text-[0.9rem]"
        onClick={(event) => {
          const key = (event.target as Element).closest<HTMLElement>('[data-var]')?.dataset.var;
          if (key) document.getElementById(sliderId(key))?.focus();
        }}
      >
        {spec.equations.map((eq) => (
          <div key={eq.id} className="py-1">
            <Equation latex={eq.latex} label={eq.meaning} />
            <p className="text-xs text-muted">{eq.meaning}{eq.page !== null && ` (PDF page ${eq.page})`}</p>
          </div>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="link-like">Assumptions</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">{spec.assumptions.map((text) => <li key={text}>{text}</li>)}</ul>
      </details>
    </section>
  );
}
