// Worker entry: owns the canvas, the clock and every call into generated code.
(function () {
  const FONT = '12px ui-sans-serif, system-ui, sans-serif';
  const engine = P2SEngine;
  const rt = globalThis.Paper2SimRuntime;
  let canvas, ctx, size, theme, spec, params, change = null;
  let base, alt, rows, frame = 0, playing = true, speed = 1, last = 0;

  const send = (type, data) => postMessage({ type, ...data });
  const fail = (error) => send('error', { message: String((error && error.message) || error), stack: String((error && error.stack) || '').slice(0, 2000) });

  function run() {
    base = engine.simulate(rt, params, null);
    alt = change ? engine.simulate(rt, params, change) : null;
    rows = lanes();
    send('result', { baseline: base.metrics, counterfactual: alt ? alt.metrics : null, change });
  }

  function resize() {
    canvas.width = Math.round(size.w * size.dpr);
    canvas.height = Math.round(size.h * size.dpr);
  }

  const axisLabel = (v) => (Math.abs(v) < 1e-12 ? '0' : Math.abs(v) >= 1e5 || Math.abs(v) < 0.01 ? v.toExponential(1) : String(Number(v.toPrecision(3))));

  function rangeOf(list) {
    let lo = Infinity, hi = -Infinity;
    for (const r of [base, alt]) if (r) for (const f of r.frames) for (const s of list) {
      lo = Math.min(lo, f.values[s.key]);
      hi = Math.max(hi, f.values[s.key]);
    }
    return { list, lo, hi };
  }

  /** One shared axis, or one lane per series when a shared axis would flatten the small ones. */
  function lanes() {
    const sizes = rt.series.map((s) => rangeOf([s])).map(({ lo, hi }) => Math.max(Math.abs(lo), Math.abs(hi))).filter((v) => v > 0);
    return Math.max(...sizes) > 20 * Math.min(...sizes) ? rt.series.map((s) => rangeOf([s])) : [rangeOf(rt.series)];
  }

  function plot(x, top, w, height) {
    const px = (t) => x + (t / rt.duration) * w;
    const gap = 14;
    const h = (height - gap * (rows.length - 1)) / rows.length;
    ctx.font = FONT;
    rows.forEach(({ list, lo, hi }, n) => {
      const y = top + n * (h + gap);
      const span = hi - lo || 1;
      const py = (v) => y + h - ((v - lo) / span) * h;
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'left';
      ctx.fillText(axisLabel(hi), 8, y + 4);
      if (h > 24) ctx.fillText(axisLabel(lo), 8, y + h);
      const line = (r, dashed) => list.forEach((s) => {
        ctx.beginPath();
        ctx.setLineDash(dashed ? [5, 4] : []);
        ctx.globalAlpha = dashed ? 0.55 : 1;
        ctx.lineWidth = 2;
        ctx.strokeStyle = theme.chart[s.color % theme.chart.length];
        r.frames.forEach((f, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, px(f.t), py(f.values[s.key])));
        ctx.stroke();
      });
      line(base, Boolean(alt));
      if (alt) line(alt, false);
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    });
    const bottom = top + height;
    ctx.fillStyle = theme.muted;
    ctx.fillText('0', x, bottom + 16);
    ctx.textAlign = 'right';
    ctx.fillText(axisLabel(rt.duration) + ' ' + (rt.timeUnit || ''), x + w, bottom + 16);
    ctx.textAlign = 'left';
    ctx.lineWidth = 1;
    const mark = (at, color, dash) => {
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.beginPath(); ctx.moveTo(at, top); ctx.lineTo(at, bottom); ctx.stroke();
      ctx.setLineDash([]);
    };
    mark(px(base.frames[Math.floor(frame)].t), theme.fg, []);
    if (alt) mark(px(change.time), theme.muted, [2, 4]);
  }

  function draw() {
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const i = Math.floor(frame);
    const sceneH = h * 0.55;
    const scenes = alt ? [base, alt] : [base];
    const sceneW = w / scenes.length;
    scenes.forEach((r, n) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(n * sceneW, 0, sceneW, sceneH);
      ctx.clip();
      ctx.translate(n * sceneW, 0);
      rt.render(ctx, sceneW, sceneH, r.frames[i].state, theme);
      ctx.restore();
      if (!alt) return;
      ctx.font = FONT;
      ctx.fillStyle = theme.fg;
      ctx.fillText(n ? 'With your change' : 'Baseline (dashed)', n * sceneW + 12, 20);
      if (n) { ctx.fillStyle = theme.border; ctx.fillRect(sceneW, 0, 1, sceneH); }
    });
    plot(52, sceneH + 18, w - 68, h - sceneH - 44);
  }

  function tick(now) {
    try {
      const elapsed = Math.min(Math.max(now - last, 0), 100); // The first frame time can precede last.
      last = now;
      if (playing) frame = (frame + (elapsed / 1000) * 30 * speed) % base.frames.length;
      draw();
      const f = (alt || base).frames[Math.floor(frame)];
      send('frame', { t: f.t, values: f.values });
      requestAnimationFrame(tick);
    } catch (error) { fail(error); }
  }

  onmessage = ({ data }) => {
    try {
      if (data.type === 'ping') return send('pong', {});
      if (data.type === 'start') {
        ({ canvas, size, theme, spec, params } = data);
        ctx = canvas.getContext('2d');
        resize();
        // Saved simulations passed the checks when they were compiled.
        const report = data.checks ? { ok: true, checks: data.checks } : engine.verify(rt, spec);
        send('verified', { report });
        if (!report.ok) return;
        run();
        draw();
        send('ready', { duration: rt.duration, timeUnit: rt.timeUnit, series: rt.series });
        playing = !data.paused;
        last = performance.now();
        requestAnimationFrame(tick);
      }
      if (data.type === 'params' && JSON.stringify(data.params) !== JSON.stringify(params)) { params = data.params; run(); }
      if (data.type === 'compare' && (data.change || change)) { change = data.change; frame = 0; run(); }
      if (data.type === 'theme') theme = data.theme;
      if (data.type === 'resize') { size = data.size; resize(); }
      if (data.type === 'control') {
        if ('playing' in data) playing = data.playing;
        if ('speed' in data) speed = data.speed;
        if (data.reset) frame = 0;
      }
    } catch (error) { fail(error); }
  };
})();
