import type { Ref } from 'react';

type Props = {
  playing: boolean; speed: number; compare: boolean; canCompare: boolean; timeRef: Ref<HTMLSpanElement>; timeUnit: string;
  onPlay(): void; onRestart(): void; onSpeed(speed: number): void; onCompare(on: boolean): void;
};
const SPEEDS = [0.5, 1, 2];

export function Dock(p: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-elevated px-3 py-2 text-sm">
      <div className="flex gap-2">
        <button className="btn min-w-18" onClick={p.onPlay}>{p.playing ? 'Pause' : 'Play'}</button>
        <button className="btn" onClick={p.onRestart}>Restart</button>
      </div>
      <div role="group" aria-label="Playback speed" className="flex">
        {SPEEDS.map((speed) => (
          <button key={speed} className="btn-quiet font-mono" aria-pressed={p.speed === speed} onClick={() => p.onSpeed(speed)}>{speed}×</button>
        ))}
      </div>
      {p.canCompare && (
        <label className="flex min-h-9 cursor-pointer items-center gap-2 max-md:min-h-11">
          <input type="checkbox" className="size-4 accent-blue" checked={p.compare} onChange={(event) => p.onCompare(event.target.checked)} />
          Compare with baseline
        </label>
      )}
      <p className="ml-auto text-muted"><span ref={p.timeRef} className="font-mono tabular-nums text-fg">0</span> {p.timeUnit}</p>
    </div>
  );
}
