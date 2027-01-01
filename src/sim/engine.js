// Runs inside the sandbox worker and in Node tests. Plain JS: it is loaded as raw text.
(function (g) {
  const MAX_STEPS = 20000;
  const MAX_FRAMES = 300;
  const MAX_RUN_MS = 1000; // Ten times the target, so that a slow phone does not reject a good model.
  const FUNCTIONS = ['init', 'step', 'observe', 'metrics', 'checks', 'render'];

  function createRng(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function assertFinite(values, where) {
    const entries = Object.entries(values || {});
    if (!entries.length) throw new Error(where + ' returned no values');
    for (const [key, value] of entries) {
      if (!Number.isFinite(value)) throw new Error(where + ' produced a non-finite value for "' + key + '"');
    }
  }

  // change: null | { overrides: Record<string, number>, time: number }
  function simulate(rt, params, change) {
    const steps = Math.round(rt.duration / rt.dt);
    if (!(steps > 0 && steps <= MAX_STEPS)) throw new Error('duration / dt must give 1 to ' + MAX_STEPS + ' steps');
    const stride = Math.ceil(steps / MAX_FRAMES);
    const rng = createRng(42);
    const changed = change ? { ...params, ...change.overrides } : params;
    const samples = [];
    const frames = [];
    let active = change && change.time <= 0 ? changed : params;
    let state = rt.init({ ...active }, rng);
    for (let i = 0; i <= steps; i++) {
      const t = i * rt.dt;
      active = change && t >= change.time ? changed : params;
      const values = rt.observe(state);
      assertFinite(values, 'observe()');
      samples.push({ t, values });
      if (i % stride === 0 || i === steps) frames.push({ t, values, state: structuredClone(state) });
      if (i < steps) state = rt.step(state, rt.dt, { ...active }, rng);
    }
    const metrics = rt.metrics(samples, { ...active });
    assertFinite(metrics, 'metrics()');
    return { samples, frames, metrics };
  }

  function verify(rt, spec) {
    const checks = [];
    const add = (id, label, blocking, run) => {
      try {
        const detail = run();
        checks.push({ id, label, blocking, pass: true, detail: detail || '' });
      } catch (error) {
        checks.push({ id, label, blocking, pass: false, detail: String((error && error.message) || error) });
      }
    };
    const need = (ok, message) => { if (!ok) throw new Error(message); };
    const defaults = Object.fromEntries(spec.parameters.map((p) => [p.key, p.default]));
    let base;

    add('contract', 'Runtime contract', true, () => {
      need(rt && typeof rt === 'object', 'Paper2SimRuntime is missing');
      for (const name of FUNCTIONS) need(typeof rt[name] === 'function', name + '() is missing');
      need(Array.isArray(rt.series) && rt.series.length > 0, 'series is missing');
    });
    add('finite', 'Finite results at paper defaults', true, () => {
      const started = Date.now();
      const run = simulate(rt, defaults, null);
      const took = Date.now() - started;
      need(took <= MAX_RUN_MS, 'One run took ' + took + ' ms, the target is 100 ms. Measure expensive quantities such as clusters in metrics() or only every few steps, and avoid all-pairs loops');
      base = run;
      for (const s of rt.series) need(s.key in base.samples[0].values, 'observe() has no "' + s.key + '"');
      for (const m of spec.metrics) need(m.key in base.metrics, 'metrics() has no "' + m.key + '"');
    });
    if (base) {
      add('deterministic', 'Same inputs give the same result', true, () => {
        need(JSON.stringify(simulate(rt, defaults, null).metrics) === JSON.stringify(base.metrics), 'Two identical runs differ');
      });
      add('range', 'Stable across every slider range', true, () => {
        let responds = false;
        for (const p of spec.parameters) {
          for (const value of [p.min, p.max]) {
            const run = simulate(rt, { ...defaults, [p.key]: value }, null);
            if (JSON.stringify(run.metrics) !== JSON.stringify(base.metrics)) responds = true;
          }
        }
        need(responds, 'No parameter changes any metric');
      });
      add('science', 'Conservation and model laws', true, () => {
        const laws = rt.checks(base.samples, { ...defaults });
        need(Array.isArray(laws) && laws.length > 0, 'checks() returned nothing');
        const broken = laws.filter((law) => !law.pass);
        need(!broken.length, broken.map((law) => law.label + ': ' + law.detail).join('; '));
        return laws.map((law) => law.label).join(', ');
      });
      if (spec.reference) {
        // Not blocking: an honest mismatch is shown to the user, never hidden or "healed" away.
        add('reference', 'Matches the value reported in the paper', false, () => {
          const { metric_key, expected, tolerance_pct } = spec.reference;
          const actual = base.metrics[metric_key];
          const off = (Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-9)) * 100;
          const detail = 'paper ' + expected + ', simulated ' + Number(actual).toPrecision(4);
          need(off <= tolerance_pct, detail);
          return detail;
        });
      }
    }
    return { ok: checks.every((c) => c.pass || !c.blocking), checks };
  }

  g.P2SEngine = { createRng, simulate, verify, MAX_STEPS };
})(globalThis);
