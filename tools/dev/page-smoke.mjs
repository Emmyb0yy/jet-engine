// Runs js/app.js against a tiny fake DOM in Node, to catch runtime errors
// without a browser. WebGL from headless-gl, 2D from @napi-rs/canvas.
// Clicks every control the overlay draws, drags the throttle and orbits.
//   xvfb-run -a node tools/dev/page-smoke.mjs
import createGL from 'gl';
import { createCanvas } from '@napi-rs/canvas';
import { registerFonts } from '../fonts-node.mjs';
registerFonts();
const W = +(process.env.W || 1440), H = +(process.env.H || 900);
const listeners = {};
function el(id) {
  let cw = W, ch = H, c2d = null, glc = null;
  const e = {
    id, style: {}, textContent: '', remove() {},
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener(t, f) { (e._l ||= {})[t] = f; }, setPointerCapture() {},
    getBoundingClientRect: () => ({ width: W, height: H, left: 0, top: 0 }),
    get width() { return cw; }, set width(v) { cw = v; c2d = null; },
    get height() { return ch; }, set height(v) { ch = v; c2d = null; },
    getContext(type) {
      if (type === '2d') { if (!c2d) c2d = createCanvas(cw, ch).getContext('2d'); return c2d; }
      if (type === 'webgl2') return null;
      if (type === 'webgl' || type === 'experimental-webgl') { if (!glc) glc = createGL(cw, ch, { preserveDrawingBuffer: true }); return glc; }
      return null;
    },
  };
  return e;
}
const els = {};
globalThis.document = { getElementById: (id) => (els[id] ||= el(id)), fonts: { ready: Promise.resolve() } };
let rafs = [];
globalThis.window = globalThis;
globalThis.innerWidth = W; globalThis.innerHeight = H;
globalThis.devicePixelRatio = 1;
globalThis.addEventListener = (t, f) => { (listeners[t] ||= []).push(f); };
globalThis.requestAnimationFrame = (f) => { rafs.push(f); return rafs.length; };
globalThis.self = globalThis;
let now = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true });
const errors = [];
process.on('uncaughtException', (e) => { errors.push(e); console.error(e); });
await import('../../js/app.js');
const tick = (n) => { for (let i = 0; i < n; i++) { now += 16.7; const r = rafs; rafs = []; r.forEach((f) => f(now)); } };
await new Promise((r) => setTimeout(r, 50));
tick(60 * 12); // let the film run 12 s
const ui = els.ui;
const press = (x, y) => { ui._l.pointerdown({ offsetX: x, offsetY: y, pointerId: 1 }); ui._l.pointerup({}); };
const { layout } = await import('../../js/overlay.js');
// find controls by painting once more and reading the app's hit boxes is private, so probe the strip row by row
const L = layout(W, H);
let clicks = 0;
for (let y = L.strip.y; y < L.strip.y + L.strip.h; y += 12) for (let x = L.strip.x; x < L.strip.x + L.strip.w; x += 24) { press(x, y); tick(8); clicks++; }
// orbit and zoom
ui._l.pointerdown({ offsetX: W * 0.6, offsetY: H * 0.4, pointerId: 1 });
for (let i = 0; i < 20; i++) { ui._l.pointermove({ offsetX: W * 0.6 - i * 8, offsetY: H * 0.4 + i * 2 }); tick(1); }
ui._l.pointerup({});
ui._l.wheel({ deltaY: 200, preventDefault() {} }); tick(30);
for (const k of [' ', ' ', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'c', 'a', 'a', 'l', 'f']) { listeners.keydown.forEach((f) => f({ key: k, preventDefault() {} })); tick(40); }
tick(60 * 50); // the film to its end
console.log(`clicked ${clicks} points, ${errors.length} errors`);
console.log(errors.length ? 'smoke FAILED' : 'smoke ok');
process.exit(errors.length ? 1 : 0);
