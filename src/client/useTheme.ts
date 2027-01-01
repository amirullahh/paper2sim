import { useEffect, useMemo, useState } from 'react';
import type { Theme } from './SimStage';

const MODES = ['dark', 'light', 'system'] as const;
export type Mode = (typeof MODES)[number];

// The canvas lives in another document and cannot read CSS variables, so these repeat styles.css.
const COLORS: Record<'dark' | 'light', Theme> = {
  dark: { fg: '#fafafa', muted: '#96969d', border: '#2b2b2f', chart: ['#3291ff', '#f97316', '#10b981', '#ec4899'] },
  light: { fg: '#18181b', muted: '#6b6b72', border: '#d9d9dc', chart: ['#1d4ed8', '#b93c0a', '#047857', '#be185d'] },
};
const light = matchMedia('(prefers-color-scheme: light)');

function savedMode(): Mode {
  try {
    const saved = localStorage.getItem('theme') as Mode;
    if (MODES.includes(saved)) return saved;
  } catch { /* Storage can be blocked. */ }
  return 'dark';
}

export function useTheme() {
  const [mode, setMode] = useState(savedMode);
  const [systemLight, setSystemLight] = useState(light.matches);
  useEffect(() => {
    const update = () => setSystemLight(light.matches);
    light.addEventListener('change', update);
    return () => light.removeEventListener('change', update);
  }, []);
  const name = mode === 'system' ? (systemLight ? 'light' : 'dark') : mode;
  useEffect(() => {
    document.documentElement.dataset.theme = name;
    try { localStorage.setItem('theme', mode); } catch { /* Storage can be blocked. */ }
  }, [mode, name]);
  const next = () => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
  return useMemo(() => ({ mode, next, theme: COLORS[name] }), [mode, name]);
}
