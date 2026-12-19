// The page: the engine numbers, the director, the 3D scene and the overlay,
// wired to the pointer, the keyboard and the clock.
import { THREE } from './look.js';
import { createEngine } from './sim.js';
import { createScene, poseScene } from './scene.js';
import { createDirector, labelItems, CHAPTERS, BUTTONS, TOUR } from './director.js';
import { paint, paintPaper, layout, hitTest } from './overlay.js';
import { createPlayer } from './audio.js';

const $ = (id) => document.getElementById(id);
const paperC = $('paper'), glC = $('gl'), uiC = $('ui'), note = $('note');

// ---------- renderer, with a WebGL 1 fallback ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: glC, antialias: true, alpha: true });
} catch (e) {
  try { renderer = new THREE.WebGL1Renderer({ canvas: glC, antialias: true, alpha: true }); }
  catch (e2) { note.textContent = 'This engine needs WebGL. Turn on hardware acceleration, or open it in Chrome, Safari or Firefox.'; throw e2; }
}
renderer.setClearColor(0x000000, 0);
renderer.localClippingEnabled = true;

const S = createScene();
const eng = createEngine({ throttle: 0 });
const dir = createDirector({ engine: S.engine, plane: S.plane, eng });
const player = createPlayer();

const ui = {
  labelsOn: true, soundOn: false, touring: true, tourT: 0, lastChapter: 'thrust', labelAlpha: 0,
};
let L, dpr = 1, hits = {};

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = innerWidth, H = innerHeight;
  for (const c of [paperC, uiC]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  L = layout(W, H);
  const pc = paperC.getContext('2d'); pc.setTransform(dpr, 0, 0, dpr, 0, 0); paintPaper(pc, W, H);
}
addEventListener('resize', resize);
resize();

// ---------- the film ----------
function startTour() {
  ui.touring = true; ui.tourT = 0; ui.tourStep = 0;
  eng.setThrottle(0); eng.st.playing = true;
  dir.go('wing', { dur: 1.2 });
}
function stopTour() { ui.touring = false; }
function tourTick(dt) {
  if (!ui.touring) return;
  ui.tourT += dt;
  const t = ui.tourT;
  if (t > 1.6 && t < 3.4) eng.setThrottle(Math.min(1, (t - 1.6) / 1.5));
  while (ui.tourStep < TOUR.length && t >= TOUR[ui.tourStep][0]) {
    const id = TOUR[ui.tourStep][1];
    ui.tourStep++;
    if (id === 'end') { ui.touring = false; break; }
    dir.go(id);
  }
}

// ---------- actions ----------
function goChapter(id) {
  stopTour();
  if (BUTTONS.includes(id)) ui.lastChapter = id;
  dir.go(id);
  if (id === 'wing') eng.setSlow(1);
}
function act(key) {
  if (!key) return;
  if (key === 'tour') { ui.touring ? stopTour() : startTour(); return; }
  if (key === 'play') { eng.st.playing = !eng.st.playing; return; }
  stopTour();
  if (key.startsWith('ch:')) goChapter(key.slice(3));
  else if (key.startsWith('speed:')) eng.setSlow(+key.slice(6));
  else if (key === 'tg:cut') {
    const ch = CHAPTERS[dir.D.id];
    const now = dir.D.userCut ?? (ch.cut ?? 1);
    dir.D.userCut = now > 0.5 ? 0 : 1;
  } else if (key === 'tg:apart') {
    if (isApart()) { dir.go(ui.lastChapter, { keepSpeed: true }); dir.D.userApart = 0; }
    else dir.go('apart', { keepSpeed: true });
  } else if (key === 'tg:labels') ui.labelsOn = !ui.labelsOn;
  else if (key === 'tg:sound') { ui.soundOn = !ui.soundOn; player.enable(ui.soundOn); }
}
const isApart = () => (dir.D.userApart ?? (CHAPTERS[dir.D.id].explode ?? 0)) > 0.5;
const isCut = () => (dir.D.userCut ?? (CHAPTERS[dir.D.id].cut ?? 1)) > 0.5 && !isApart();

// ---------- pointer ----------
let drag = null;
uiC.addEventListener('pointerdown', (e) => {
  const x = e.offsetX, y = e.offsetY;
  const k = hitTest(hits, x, y);
  uiC.setPointerCapture(e.pointerId);
  if (k === 'throttle') { stopTour(); drag = { kind: 'throttle' }; setThrottleAt(x); return; }
  if (k) { act(k); return; }
  drag = { kind: 'orbit', x, y, az: dir.D.orbit.az, el: dir.D.orbit.el };
  uiC.classList.add('drag');
});
uiC.addEventListener('pointermove', (e) => {
  const x = e.offsetX, y = e.offsetY;
  if (!drag) { uiC.classList.toggle('btn', !!hitTest(hits, x, y)); return; }
  if (drag.kind === 'throttle') setThrottleAt(x);
  else {
    if (Math.abs(x - drag.x) + Math.abs(y - drag.y) > 4) stopTour();
    dir.D.orbit.az = drag.az - (x - drag.x) * 0.3;
    dir.D.orbit.el = Math.max(-60, Math.min(60, drag.el + (y - drag.y) * 0.25));
  }
});
const endDrag = () => { drag = null; uiC.classList.remove('drag'); };
uiC.addEventListener('pointerup', endDrag);
uiC.addEventListener('pointercancel', endDrag);
uiC.addEventListener('wheel', (e) => {
  e.preventDefault(); stopTour();
  dir.D.orbit.zoom = Math.max(-1.2, Math.min(1.6, dir.D.orbit.zoom + e.deltaY * 0.0012));
}, { passive: false });
function setThrottleAt(x) {
  const tr = hits.throttle && hits.throttle.track; if (!tr) return;
  eng.setThrottle((x - tr.x) / tr.w);
}
addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); act('play'); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const i = Math.max(0, BUTTONS.indexOf(dir.D.id));
    const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + BUTTONS.length) % BUTTONS.length;
    goChapter(BUTTONS[j]);
  } else if (e.key === 'f' || e.key === 'F') act('tour');
  else if (e.key === 'c' || e.key === 'C') act('tg:cut');
  else if (e.key === 'a' || e.key === 'A') act('tg:apart');
  else if (e.key === 'l' || e.key === 'L') act('tg:labels');
});

// ---------- loop ----------
const ctx = uiC.getContext('2d');
let last = performance.now(), first = true;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tourTick(dt);
  eng.step(dt);
  dir.update(dt);
  const W = L.W, H = L.H;
  S.camera.fov = L.portrait ? 44 : 30;
  dir.aim(S.camera, W, H, L.centre[0], L.centre[1], L.portrait ? 1.28 : 1);
  const fovK = 2 * Math.tan(S.camera.fov * Math.PI / 360);
  poseScene(S, eng, dir, { dpr, outlinePx: 1.4 * fovK / H });
  renderer.render(S.scene, S.camera);
  player.update(eng);

  const want = dir.D.k > 0.75 && dir.D.t > 0.4 ? 1 : 0;
  ui.labelAlpha += (want - ui.labelAlpha) * (1 - Math.exp(-dt * (want ? 4 : 14)));
  const ch = CHAPTERS[dir.D.id];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  hits = paint(ctx, L, {
    eng, chapterId: dir.D.id, typing: dir.D.t, labels: labelItems(S.engine, ch.labels || [], S.camera, W, H),
    labelAlpha: ui.labelAlpha, labelsOn: ui.labelsOn, touring: ui.touring, cut: isCut(), apart: isApart(), soundOn: ui.soundOn,
  });
  if (first) { first = false; note.remove(); }
  requestAnimationFrame(frame);
}
startTour();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(frame));
