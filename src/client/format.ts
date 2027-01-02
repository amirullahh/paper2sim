export function formatNumber(value: number): string {
  const size = Math.abs(value);
  if (size < 1e-12) return '0'; // Rounding noise, not a measurement.
  if (size < 0.001 || size >= 1e6) return value.toExponential(1);
  const digits = size >= 100 ? 0 : size >= 10 ? 1 : size >= 1 ? 2 : size >= 0.01 ? 3 : 4;
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

const NO_UNIT = /^(dimensionless|unitless|none|count|n\/a|-|1)$/i;
export function formatValue(value: number, unit: string): string {
  const clean = NO_UNIT.test(unit.trim()) ? '' : unit.trim().replace(/\^2\b/g, '²').replace(/\^3\b/g, '³');
  return formatNumber(value) + (!clean || /^[%°/]/.test(clean) ? clean : ` ${clean}`);
}

export function formatChange(from: number, to: number, unit: string): string {
  const delta = to - from;
  return (delta > 0 ? '+' : '') + formatValue(delta, unit === '%' ? 'points' : unit);
}

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', rho: 'ρ', sigma: 'σ', tau: 'τ',
  phi: 'φ', varphi: 'φ', omega: 'ω', pi: 'π', infty: '∞', ge: '≥', geq: '≥', le: '≤', leq: '≤', approx: '≈', simeq: '≃', sim: '∼', to: '→', times: '×', pm: '±', cdot: '·', neq: '≠',
};
/** Models sometimes copy a quote with LaTeX commands. The quote is shown as text, so turn them into characters. */
export const plainQuote = (quote: string) =>
  quote.replace(/\\([A-Za-z]+)/g, (_, name: string) => SYMBOLS[name] ?? '').replace(/[${}]/g, '').replace(/\s+/g, ' ').trim();
