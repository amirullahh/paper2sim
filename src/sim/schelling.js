globalThis.Paper2SimRuntime = (function () {
  const SIZE = 40;
  const CELLS = SIZE * SIZE;

  /** Share of like agents among the occupied neighbors, or null without neighbors. */
  function likeShare(grid, i) {
    const x = i % SIZE, y = (i - x) / SIZE;
    let like = 0, all = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
      const other = grid[ny * SIZE + nx];
      if (!other) continue;
      all++;
      if (other === grid[i]) like++;
    }
    return all ? like / all : null;
  }
  function measure(grid, tolerance) {
    const unhappy = [];
    let sum = 0, counted = 0, agents = 0;
    for (let i = 0; i < CELLS; i++) {
      if (!grid[i]) continue;
      agents++;
      const share = likeShare(grid, i);
      if (share === null) continue;
      sum += share;
      counted++;
      if (share < tolerance) unhappy.push(i);
    }
    return { unhappy, similarity: (sum / Math.max(counted, 1)) * 100, unhappyShare: (unhappy.length / Math.max(agents, 1)) * 100 };
  }
  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  return {
    duration: 120,
    dt: 1,
    timeUnit: 'rounds',
    series: [
      { key: 'similarity', label: 'Like neighbors (%)', color: 0 },
      { key: 'unhappy', label: 'Unhappy (%)', color: 1 },
    ],
    init(p, rng) {
      const agents = Math.round(CELLS * (1 - p.vacancy));
      const first = Math.round(agents * p.share);
      const grid = shuffle(Array.from({ length: CELLS }, (_, i) => (i < first ? 1 : i < agents ? 2 : 0)), rng);
      const now = measure(grid, p.tolerance);
      return { grid, moves: 0, similarity: now.similarity, unhappy: now.unhappyShare };
    },
    step(s, dt, p, rng) {
      const grid = s.grid.slice();
      const empty = [];
      grid.forEach((cell, i) => { if (!cell) empty.push(i); });
      const movers = shuffle(measure(grid, p.tolerance).unhappy, rng);
      for (const from of movers) {
        const pick = Math.floor(rng() * empty.length);
        grid[empty[pick]] = grid[from];
        grid[from] = 0;
        empty[pick] = from;
      }
      const now = measure(grid, p.tolerance);
      return { grid, moves: s.moves + movers.length, similarity: now.similarity, unhappy: now.unhappyShare };
    },
    observe(s) {
      let first = 0, second = 0;
      for (const cell of s.grid) { if (cell === 1) first++; else if (cell === 2) second++; }
      return { similarity: s.similarity, unhappy: s.unhappy, moves: s.moves, first, second };
    },
    metrics(samples) {
      const end = samples[samples.length - 1].values;
      return { similarity: end.similarity, unhappy: end.unhappy, moves: end.moves };
    },
    checks(samples) {
      const start = samples[0].values;
      const kept = samples.every(({ values: v }) => v.first === start.first && v.second === start.second);
      return [{ label: 'Size of each group never changes', pass: kept, detail: start.first + ' and ' + start.second + ' agents' }];
    },
    render(ctx, w, h, s, theme) {
      const cell = Math.min(w, h) / SIZE;
      const left = (w - cell * SIZE) / 2, top = (h - cell * SIZE) / 2;
      s.grid.forEach((group, i) => {
        if (!group) return;
        ctx.fillStyle = theme.chart[group - 1];
        ctx.fillRect(left + (i % SIZE) * cell, top + Math.floor(i / SIZE) * cell, cell - 0.6, cell - 0.6);
      });
    },
  };
})();
