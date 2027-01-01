// Runs in the sandboxed frame page. Relays messages and kills the worker when generated code hangs.
(function () {
  const WATCHDOG_MS = 8000;
  const CHECKS_MS = 20000; // The checks run the model many times in a row, which is slow on phones.
  const source = JSON.parse(document.getElementById('source').textContent);
  const post = (data) => parent.postMessage(data, '*');
  const canvas = document.querySelector('canvas');
  const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
  const size = () => ({ w: innerWidth, h: innerHeight, dpr: Math.min(devicePixelRatio || 1, 2) });
  let alive = Date.now();
  let started = false;
  let ready = false;

  const stop = (message) => {
    clearInterval(timer);
    worker.terminate();
    post({ type: 'error', message, stack: '' });
  };
  const timer = setInterval(() => {
    if (!started || document.hidden) { alive = Date.now(); return; }
    if (Date.now() - alive > (ready ? WATCHDOG_MS : CHECKS_MS)) return stop('The simulation stopped responding. Its code is too slow at some slider value or never ends');
    worker.postMessage({ type: 'ping' });
  }, 500);

  worker.onmessage = ({ data }) => {
    alive = Date.now();
    if (data.type === 'ready') ready = true;
    if (data.type !== 'pong') post(data);
  };
  worker.onerror = (event) => { event.preventDefault(); stop(event.message || 'Simulation failed to load'); };
  addEventListener('resize', () => { if (started) worker.postMessage({ type: 'resize', size: size() }); });
  addEventListener('message', (event) => {
    if (event.source !== parent) return;
    if (event.data.type !== 'start') { worker.postMessage(event.data); return; }
    if (started) return;
    started = true;
    alive = Date.now();
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage({ ...event.data, size: size(), canvas: offscreen }, [offscreen]);
  });
  post({ type: 'boot' });
})();
