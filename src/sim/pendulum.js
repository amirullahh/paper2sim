globalThis.Paper2SimRuntime = (function () {
  const G = 9.81;
  const RAD = Math.PI / 180;
  const KEYS = ['a', 'b', 'va', 'vb'];
  // Two equal masses. The first arm is 1 m long, the second is r metres long.
  const flow = (s, r) => {
    const gap = s.a - s.b;
    const d = 3 - Math.cos(2 * gap);
    return {
      a: s.va,
      b: s.vb,
      va: (-3 * G * Math.sin(s.a) - G * Math.sin(s.a - 2 * s.b) - 2 * Math.sin(gap) * (s.vb * s.vb * r + s.va * s.va * Math.cos(gap))) / d,
      vb: (2 * Math.sin(gap) * (2 * s.va * s.va + 2 * G * Math.cos(s.a) + s.vb * s.vb * r * Math.cos(gap))) / (r * d),
    };
  };
  const move = (s, d, k) => Object.fromEntries(KEYS.map((key) => [key, s[key] + d[key] * k]));
  const energy = (s, r) =>
    s.va * s.va + 0.5 * r * r * s.vb * s.vb + r * s.va * s.vb * Math.cos(s.a - s.b) - 2 * G * Math.cos(s.a) - G * r * Math.cos(s.b);

  return {
    duration: 20,
    dt: 0.005,
    timeUnit: 'seconds',
    series: [
      { key: 'theta1', label: 'First arm (°)', color: 0 },
      { key: 'theta2', label: 'Second arm (°)', color: 1 },
    ],
    init: (p) => ({ a: p.theta1 * RAD, b: p.theta2 * RAD, va: 0, vb: 0, r: p.length_ratio, n: 0, trail: [] }),
    step(s, dt, p) {
      const r = p.length_ratio;
      const k1 = flow(s, r);
      const k2 = flow(move(s, k1, dt / 2), r);
      const k3 = flow(move(s, k2, dt / 2), r);
      const k4 = flow(move(s, k3, dt), r);
      const next = { r, n: s.n + 1, trail: s.trail };
      for (const k of KEYS) next[k] = s[k] + (dt / 6) * (k1[k] + 2 * k2[k] + 2 * k3[k] + k4[k]);
      if (next.n % 6 === 0) next.trail = [...s.trail.slice(-69), [Math.sin(next.a) + r * Math.sin(next.b), Math.cos(next.a) + r * Math.cos(next.b)]];
      return next;
    },
    observe: (s) => ({ theta1: s.a / RAD, theta2: s.b / RAD, speed: Math.abs(s.vb), height: -Math.cos(s.a) - s.r * Math.cos(s.b), energy: energy(s, s.r) }),
    metrics(samples) {
      const turn = (v) => Math.floor((v.theta2 + 180) / 360);
      let flips = 0, fastest = 0, above = 0;
      samples.forEach(({ values: v }, i) => {
        if (i && turn(v) !== turn(samples[i - 1].values)) flips++;
        fastest = Math.max(fastest, v.speed);
        if (v.height > 0) above++;
      });
      return { flips, max_speed: fastest, time_above: (above / samples.length) * 100 };
    },
    checks(samples, p) {
      const first = samples[0].values.energy;
      const scale = G * (2 + p.length_ratio);
      let drift = 0;
      for (const { values: v } of samples) drift = Math.max(drift, Math.abs(v.energy - first) / scale);
      return [{ label: 'Total energy', pass: drift < 1e-3, detail: 'max drift ' + drift.toExponential(1) }];
    },
    render(ctx, w, h, s, theme) {
      const unit = (Math.min(w, h) / 2 - 12) / (1 + s.r);
      const at = (x, y) => [w / 2 + x * unit, h / 2 + y * unit];
      const elbow = at(Math.sin(s.a), Math.cos(s.a));
      const tip = at(Math.sin(s.a) + s.r * Math.sin(s.b), Math.cos(s.a) + s.r * Math.cos(s.b));
      const path = s.trail.map((q) => at(q[0], q[1]));
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.chart[1];
      for (let i = 1; i < path.length; i++) {
        ctx.globalAlpha = i / path.length;
        ctx.beginPath(); ctx.moveTo(...path[i - 1]); ctx.lineTo(...path[i]); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.strokeStyle = theme.fg;
      ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(...elbow); ctx.lineTo(...tip); ctx.stroke();
      for (const [point, color] of [[elbow, 0], [tip, 1]]) {
        ctx.fillStyle = theme.chart[color];
        ctx.beginPath(); ctx.arc(point[0], point[1], 8, 0, Math.PI * 2); ctx.fill();
      }
    },
  };
})();
