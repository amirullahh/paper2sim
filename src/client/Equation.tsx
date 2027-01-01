import katex from 'katex';
import { useMemo } from 'react';

/** Parameters are wrapped as \htmlData{var=key}{symbol}, which KaTeX renders as data-var="key". */
export function renderEquation(latex: string): string {
  return katex.renderToString(latex, {
    displayMode: true,
    throwOnError: false,
    strict: false,
    trust: (context) => context.command === '\\htmlData',
  });
}

export function Equation({ latex, label }: { latex: string; label: string }) {
  const html = useMemo(() => renderEquation(latex), [latex]);
  return <div role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: html }} />;
}
