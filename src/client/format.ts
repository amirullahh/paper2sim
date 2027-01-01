export function formatNumber(value: number): string {
  const size = Math.abs(value);
  if (size !== 0 && (size < 0.001 || size >= 1e6)) return value.toExponential(1);
  const digits = size >= 100 ? 0 : size >= 10 ? 1 : size >= 1 ? 2 : size >= 0.01 ? 3 : 4;
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

const NO_UNIT = /^(dimensionless|unitless|none|n\/a|-|1)$/i;
export function formatValue(value: number, unit: string): string {
  const clean = NO_UNIT.test(unit.trim()) ? '' : unit.trim();
  return formatNumber(value) + (!clean || /^[%°/]/.test(clean) ? clean : ` ${clean}`);
}

export function formatChange(from: number, to: number, unit: string): string {
  const delta = to - from;
  return (delta > 0 ? '+' : '') + formatValue(delta, unit === '%' ? 'points' : unit);
}
