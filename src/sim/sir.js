globalThis.Paper2SimRuntime = (function () {
  const N = 140;
  const flow = (s, p) => {
    const infect = p.beta * s.S * s.I;
    const recover = p.gamma * s.I;
    return { S: -infect, I: infect - recover, R: recover };
  };
  const move = (s, d, k) => ({ S: s.S + d.S * k, I: s.I + d.I * k, R: s.R + d.R * k });

  return {
    duration: 120,
    dt: 0.25,
    timeUnit: 'days',
    series: [
      { key: 'S', label: 'Susceptible', color: 0 },
      { key: 'I', label: 'Infected', color: 1 },
      { key: 'R', label: 'Recovered', color: 2 },
    ],
    init(p, rng) {
      const dots = Array.from({ length: N }, () => ({ x: rng(), y: rng(), vx: (rng() - 0.5) * 0.02, vy: (rng() - 0.5) * 0.02 }));
      return { S: 1 - p.i0, I: p.i0, R: 0, dots };
    },
    step(s, dt, p) {
      const k1 = flow(s, p);
      const k2 = flow(move(s, k1, dt / 2), p);
      const k3 = flow(move(s, k2, dt / 2), p);
      const k4 = flow(move(s, k3, dt), p);
      const next = { dots: s.dots };
      for (const k of ['S', 'I', 'R']) next[k] = s[k] + (dt / 6) * (k1[k] + 2 * k2[k] + 2 * k3[k] + k4[k]);
      next.dots = s.dots.map((d) => {
        const vx = d.x + d.vx < 0 || d.x + d.vx > 1 ? -d.vx : d.vx;
        const vy = d.y + d.vy < 0 || d.y + d.vy > 1 ? -d.vy : d.vy;
        return { x: d.x + vx, y: d.y + vy, vx, vy };
      });
      return next;
    },
    observe: (s) => ({ S: s.S, I: s.I, R: s.R }),
    metrics(samples, p) {
      let peak = samples[0];
      for (const s of samples) if (s.values.I > peak.values.I) peak = s;
      return {
        peak_infected: peak.values.I * 100,
        peak_day: peak.t,
        final_size: samples[samples.length - 1].values.R * 100,
      };
    },
    checks(samples, p) {
      const first = samples[0].values;
      // S + I - (gamma / beta) ln S is constant along every SIR trajectory.
      const law = (v) => v.S + v.I - (p.gamma / p.beta) * Math.log(v.S);
      let population = 0;
      let integral = 0;
      for (const { values: v } of samples) {
        population = Math.max(population, Math.abs(v.S + v.I + v.R - 1));
        integral = Math.max(integral, Math.abs(law(v) - law(first)));
      }
      return [
        { label: 'S + I + R = 1', pass: population < 1e-6, detail: 'max drift ' + population.toExponential(1) },
        { label: 'SIR first integral', pass: integral < 1e-4, detail: 'max drift ' + integral.toExponential(1) },
      ];
    },
    render(ctx, w, h, s, theme) {
      const infected = Math.round(s.I * N);
      const recovered = Math.round(s.R * N);
      s.dots.forEach((d, i) => {
        const sick = i < infected;
        ctx.fillStyle = theme.chart[sick ? 1 : i < infected + recovered ? 2 : 0];
        ctx.beginPath();
        ctx.arc(8 + d.x * (w - 16), 8 + d.y * (h - 16), sick ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    },
  };
})();
