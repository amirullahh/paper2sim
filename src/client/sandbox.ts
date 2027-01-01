import engine from '../sim/engine.js?raw';
import frame from '../sim/frame.js?raw';
import stage from '../sim/stage.js?raw';

const CSP = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'";

/** Use as <iframe sandbox="allow-scripts" srcDoc={...}>. Never add allow-same-origin. */
export function buildSandboxHtml(bundle: string): string {
  // Escaping "<" keeps generated code from closing the script tag.
  const source = JSON.stringify([engine, bundle, stage].join('\n;\n')).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}">
<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}canvas{width:100%;height:100%;display:block}</style></head>
<body><canvas></canvas><script type="application/json" id="source">${source}</script><script>${frame}</script></body></html>`;
}
