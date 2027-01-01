globalThis.Paper2SimRuntime = (function () {
  const flow = (s, p) => ({ x: p.alpha * s.x - p.beta * s.x * s.y, y: p.delta * s.x * s.y - p.gamma * s.y });
  const move = (s, d, k) => ({ x: s.x + d.x * k, y: s.y + d.y * k });
  const golden = 0.618033988749895;

  return {
    duration: 60,
    dt: 0.02,
    timeUnit: 'years',
    series: [
      { key: 'prey', label: 'Prey', color: 0 },
      { key: 'predators', label: 'Predators', color: 1 },
    ],
    init: () => ({ x: 10, y: 5, t: 0 }),
    step(s, dt, p) {
      const k1 = flow(s, p);
      const k2 = flow(move(s, k1, dt / 2), p);
      const k3 = flow(move(s, k2, dt / 2), p);
      const k4 = flow(move(s, k3, dt), p);
      const next = { t: s.t + dt };
      for (const k of ['x', 'y']) next[k] = s[k] + (dt / 6) * (k1[k] + 2 * k2[k] + 2 * k3[k] + k4[k]);
      return next;
    },
    observe: (s) => ({ prey: s.x, predators: s.y }),
    metrics(samples) {
      let prey = 0, predators = 0, sum = 0;
      for (const { values: v } of samples) {
        prey = Math.max(prey, v.prey);
        predators = Math.max(predators, v.predators);
        sum += v.predators;
      }
      return { prey_peak: prey, predator_peak: predators, predator_mean: sum / samples.length };
    },
    checks(samples, p) {
      // V = delta x - gamma ln x + beta y - alpha ln y is constant along every orbit.
      const law = (v) => p.delta * v.prey - p.gamma * Math.log(v.prey) + p.beta * v.predators - p.alpha * Math.log(v.predators);
      const first = law(samples[0].values);
      let drift = 0, lowest = Infinity;
      for (const { values: v } of samples) {
        drift = Math.max(drift, Math.abs(law(v) - first) / Math.max(1, Math.abs(first)));
        lowest = Math.min(lowest, v.prey, v.predators);
      }
      return [
        { label: 'Lotka-Volterra conserved quantity', pass: drift < 1e-3, detail: 'max drift ' + drift.toExponential(1) },
        { label: 'Populations stay positive', pass: lowest > 0, detail: 'lowest ' + lowest.toExponential(1) },
      ];
    },
    render(ctx, w, h, s, theme) {
      const herd = (count, color, radius, shift, speed) => {
        ctx.fillStyle = theme.chart[color];
        for (let i = 0; i < count; i++) {
          const x = (i * golden + shift + s.t * speed * (i % 2 ? 1 : -1) + 100) % 1;
          const y = (i * golden * golden * 1.7 + shift + 0.02 * Math.sin(s.t * 2 + i)) % 1;
          ctx.beginPath();
          ctx.arc(10 + x * (w - 20), 12 + Math.abs(y) * (h - 24), radius, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      herd(Math.min(260, Math.round(s.x * 5)), 0, 3, 0.1, 0.004);
      herd(Math.min(260, Math.round(s.y * 5)), 1, 5, 0.37, 0.012);
    },
  };
})();
