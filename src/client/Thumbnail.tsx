import type { Theme } from './SimStage';

/** Small drawings of each curated model. Decorative: the card has its own text. */
export function Thumbnail({ slug, theme }: { slug: string; theme: Theme }) {
  const [blue, orange, green] = theme.chart;
  const line = (d: string, stroke: string) => <path d={d} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />;
  return (
    <svg viewBox="0 0 180 90" className="h-24 w-full" aria-hidden="true">
      {slug === 'sir-1927' && <>{line('M6 8C50 9 58 30 72 58S120 82 174 83', blue)}{line('M6 84C44 83 50 48 68 48S108 82 174 84', orange)}{line('M6 85C62 84 66 58 84 34S130 12 174 11', green)}</>}
      {slug === 'lotka-volterra' && <>{line('M6 60C18 20 26 10 34 30S50 80 66 72S82 14 92 24S108 82 124 72S142 12 152 26S166 74 174 74', blue)}{line('M6 76C24 76 32 40 44 48S60 82 84 76S100 42 104 50S124 82 142 76S160 42 174 56', orange)}</>}
      {slug === 'double-pendulum' && <>{line('M52 62C70 90 118 82 128 52S98 14 84 36S112 78 138 66', orange)}<path d="M90 12L112 42L138 66" fill="none" stroke={theme.fg} strokeWidth="2.5" /><circle cx="112" cy="42" r="6" fill={blue} /><circle cx="138" cy="66" r="6" fill={orange} /></>}
      {slug === 'schelling-1971' && Array.from({ length: 98 }, (_, i) => {
        const x = i % 14, y = Math.floor(i / 14);
        if ((i * 7) % 11 === 3) return null;
        const first = Math.sin(x * 0.55 + 0.6) + Math.cos(y * 0.9 + x * 0.2) > 0.25;
        return <rect key={i} x={7 + x * 12} y={4 + y * 12} width="10" height="10" fill={first ? blue : orange} />;
      })}
    </svg>
  );
}
