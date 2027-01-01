import type { ScientificModelSpec } from '../shared/schemas';

type Params = Record<string, number>;

export function toShareUrl(origin: string, slug: string, spec: ScientificModelSpec, params: Params): string {
  const changed = spec.parameters.filter((p) => params[p.key] !== p.default).map((p) => `${p.key}:${params[p.key]}`);
  return `${origin}/sim/${slug}${changed.length ? `?p=${changed.join(',')}` : ''}`;
}

/** Starts from the defaults, clamps shared values, and ignores anything unknown. */
export function paramsFromSearch(search: string, spec: ScientificModelSpec): Params {
  const params: Params = Object.fromEntries(spec.parameters.map((p) => [p.key, p.default]));
  for (const pair of (new URLSearchParams(search).get('p') ?? '').split(',')) {
    const [key, text] = pair.split(':');
    const p = spec.parameters.find((item) => item.key === key);
    const value = Number(text);
    if (p && text && Number.isFinite(value)) params[key] = Math.min(p.max, Math.max(p.min, value));
  }
  return params;
}
