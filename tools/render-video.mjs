// Frame-exact demo video of the page. It runs the same engine numbers,
// director, 3D scene and overlay painter as the page, moves a drawn pointer
// that presses the page's own controls, and pipes frames to ffmpeg.
//
//   xvfb-run -a -s "-screen 0 1280x1024x24" node tools/render-video.mjs landscape
//   xvfb-run -a -s "-screen 0 1280x1024x24" node tools/render-video.mjs portrait
//   STILLS=2,10,20 ... writes PNGs at those seconds instead
//
// Needs ffmpeg, plus the dev packages "gl" and "@napi-rs/canvas".
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createCanvas, ImageData } from '@napi-rs/canvas';
import { makeRenderer } from './gl-node.mjs';
import { registerFonts } from './fonts-node.mjs';
import { createEngine } from '../js/sim.js';
import { createScene, poseScene } from '../js/scene.js';
import { createDirector, labelItems, CHAPTERS } from '../js/director.js';
import { paint, paintPaper, layout, PAL } from '../js/overlay.js';
import { synthTrack, wavBytes } from '../js/audio.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORMAT = process.argv[2] || 'landscape';
const FPS = +(process.env.FPS || 60);
const STILLS = process.env.STILLS ? process.env.STILLS.split(',').map(Number) : null;
const OUT = process.env.OUT || path.join(root, 'media');
registerFonts();

const V = FORMAT === 'portrait' ? { W: 1080, H: 1920, LW: 675, LH: 1200 } : { W: 1920, H: 1080, LW: 1600, LH: 900 };
const SC = V.W / V.LW;

// ---------- the pointer's script ----------
// go: a hit key ('ch:suck', 'speed:200', 'tg:apart', 'throttle', 'stage'), at t seconds
const SCRIPT = [
  { t: 1.2, go: 'throttle', drag: [0, 1], dur: 1.5 },
  { t: 6.0, go: 'speed:200', act: (A) => A.dir.go('slow') },
  { t: 10.0, go: 'ch:suck' },
  { t: 16.0, go: 'ch:squeeze' },
  { t: 21.8, go: 'ch:bang' },
  { t: 27.0, go: 'ch:blow' },
  { t: 30.2, go: 'stage', orbit: [-90, 12], dur: 1.2 },
  { t: 33.4, go: 'ch:thrust' },
  { t: 38.8, go: 'tg:apart', act: (A) => A.dir.go('apart') },
  { t: 44.0, go: 'tg:apart', act: (A) => { A.dir.go('thrust', { dur: 1.6 }); A.dir.D.userApart = 0; } },
  { t: 46.6, go: 'speed:1', act: (A) => A.dir.go('outro') },
];
const DURATION = 55;
const MOVE = 0.75;

const easeIO = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function drawPointer(ctx, x, y, press) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1 - press * 0.12, 1 - press * 0.12);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 19); ctx.lineTo(4.6, 14.8); ctx.lineTo(8, 22); ctx.lineTo(11, 20.6); ctx.lineTo(7.6, 13.6); ctx.lineTo(13.6, 13.4); ctx.closePath();
  ctx.fillStyle = PAL.ink; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}
function drawRipple(ctx, x, y, age) {
  if (age < 0 || age > 0.5) return;
  const k = age / 0.5;
  ctx.strokeStyle = `rgba(229,72,47,${(1 - k).toFixed(3)})`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 6 + 22 * k, 0, Math.PI * 2); ctx.stroke();
}

async function main() {
  const L = layout(V.LW, V.LH);
  const { renderer, read } = makeRenderer(V.W, V.H);
  const S = createScene();
  const eng = createEngine({ throttle: 0 });
  const dir = createDirector({ engine: S.engine, plane: S.plane, eng });
  dir.go('wing', { dur: 0.01 });
  const A = { dir, eng };

  const frame = createCanvas(V.W, V.H), ctx = frame.getContext('2d');
  const glImg = createCanvas(V.W, V.H), glCtx = glImg.getContext('2d');

  fs.mkdirSync(OUT, { recursive: true });
  const base = FORMAT === 'portrait' ? 'jet-ig-portrait-1080x1920' : 'jet-x-landscape-1920x1080';
  const silent = path.join(OUT, base + '.silent.mp4');
  let ff = null;
  if (!STILLS) {
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${V.W}x${V.H}`, '-r', String(FPS), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
  }
  const total = Math.round(DURATION * FPS);
  const stillSet = STILLS ? new Set(STILLS.map((s) => Math.round(s * FPS))) : null;
  const lastStill = STILLS ? Math.max(...stillSet) : total;
  const pointer = { x: L.W * 0.62, y: L.H * 0.62 };
  const steps = SCRIPT.map((s) => ({ ...s }));
  const audio = [], clicks = [];
  let hits = {};
  { // controls sit still, so one dry paint gives the pointer its targets from the first frame
    const sc = createCanvas(V.W, V.H).getContext('2d'); sc.setTransform(SC, 0, 0, SC, 0, 0);
    hits = paint(sc, L, { eng, chapterId: 'wing', typing: 0, labels: [], labelAlpha: 0, labelsOn: true, cut: false, apart: false, soundOn: true });
  }
  const t0 = Date.now();
  const dt = 1 / FPS;
  let labelAlpha = 0, lastLabelKey = '';

  for (let f = 0; f <= Math.min(total, lastStill); f++) {
    const T = f / FPS;
    // ---- pointer ----
    let press = 0, ripple = null;
    for (const st of steps) {
      if (T < st.t) continue;
      if (!st.from) st.from = { ...pointer };
      if (st.finished) continue;
      const target = () => {
        if (st.go === 'throttle') { const tr = hits.throttle && hits.throttle.track; return tr ? { x: tr.x + tr.w * eng.st.throttle, y: tr.y } : pointer; }
        if (st.go === 'stage') return { x: L.centre[0] + 60, y: L.centre[1] + 40 };
        const r = hits[st.go]; return r ? { x: r.x + r.w * 0.5, y: r.y + r.h * 0.55 } : pointer;
      };
      const k = Math.min(1, (T - st.t) / MOVE);
      if (k < 1 || (!st.drag && !st.orbit)) {
        const tg = target(), e = easeIO(k);
        pointer.x = st.from.x + (tg.x - st.from.x) * e; pointer.y = st.from.y + (tg.y - st.from.y) * e;
      }
      if (k < 1) continue;
      const a = T - st.t - MOVE;
      if (st.drag || st.orbit) {
        press = a > 0 && a < st.dur + 0.25 ? 1 : 0;
        if (!st.started && a >= 0.05) { st.started = true; clicks.push(T); st.o0 = { ...pointer }; st.az0 = dir.D.orbit.az; st.el0 = dir.D.orbit.el; }
        const p = easeIO(Math.max(0, Math.min(1, (a - 0.1) / st.dur)));
        if (st.drag) {
          eng.setThrottle(st.drag[0] + (st.drag[1] - st.drag[0]) * p);
          const tr = hits.throttle.track; pointer.x = tr.x + tr.w * eng.st.throttle; pointer.y = tr.y;
        } else if (st.o0) {
          pointer.x = st.o0.x + st.orbit[0] * p; pointer.y = st.o0.y + st.orbit[1] * p;
          dir.D.orbit.az = st.az0 - st.orbit[0] * p * 0.3; dir.D.orbit.el = st.el0 + st.orbit[1] * p * 0.25;
        }
        if (a > st.dur + 0.4) st.finished = true;
      } else {
        press = a < 0.12 ? Math.sin(Math.PI * a / 0.12) : 0;
        if (!st.done && a >= 0.06) {
          st.done = true; clicks.push(T);
          if (st.act) st.act(A);
          else if (st.go.startsWith('ch:')) dir.go(st.go.slice(3));
          else if (st.go.startsWith('speed:')) eng.setSlow(+st.go.slice(6));
        }
        ripple = { x: pointer.x, y: pointer.y, age: a - 0.06 };
        if (a > 0.7) st.finished = true;
      }
    }

    // ---- simulate ----
    eng.step(dt);
    dir.update(dt);
    const distMul = L.portrait ? 1.28 : 1;
    S.camera.fov = L.portrait ? 44 : 30;
    dir.aim(S.camera, L.W, L.H, L.centre[0], L.centre[1], distMul);
    const fovK = 2 * Math.tan(S.camera.fov * Math.PI / 360);
    poseScene(S, eng, dir, { dpr: SC, outlinePx: 1.5 * fovK / L.H });
    audio.push({ n1: eng.st.n1, n2: eng.st.n2, vol: 1 });

    const ch = CHAPTERS[dir.D.id];
    const key = dir.D.id;
    if (key !== lastLabelKey) { lastLabelKey = key; }
    const want = dir.D.k > 0.75 && dir.D.t > 0.4 ? 1 : 0;
    labelAlpha += (want - labelAlpha) * (1 - Math.exp(-dt * (want ? 4 : 14)));

    if (stillSet && !stillSet.has(f)) continue;
    renderer.render(S.scene, S.camera);

    // ---- compose ----
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    paintPaper(ctx, L.W, L.H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    glCtx.putImageData(new ImageData(read(), V.W, V.H), 0, 0);
    ctx.drawImage(glImg, 0, 0);
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    const labels = labelItems(S.engine, ch.labels || [], S.camera, L.W, L.H);
    hits = paint(ctx, L, {
      eng, chapterId: dir.D.id, typing: dir.D.t, labels, labelAlpha, labelsOn: true,
      touring: false, cut: (dir.D.userCut ?? (ch.cut ?? 1)) > 0.5 && !(dir.D.explode > 0.5), apart: (dir.D.userApart ?? (ch.explode ?? 0)) > 0.5, soundOn: true,
    });
    if (ripple) drawRipple(ctx, ripple.x, ripple.y, ripple.age);
    drawPointer(ctx, pointer.x, pointer.y, press);

    if (STILLS) {
      fs.writeFileSync(`/tmp/jstill-${FORMAT}-${T.toFixed(1)}.png`, frame.toBuffer('image/png'));
      console.log('still', T.toFixed(1), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
      continue;
    }
    const img = ctx.getImageData(0, 0, V.W, V.H);
    if (!ff.stdin.write(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength))) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % (FPS * 5) === 0) console.log(`[${FORMAT}] ${T.toFixed(1)} s, ${((Date.now() - t0) / 1000).toFixed(0)} s elapsed`);
  }
  if (STILLS) process.exit(0);
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  const wav = path.join(OUT, base + '.wav');
  fs.writeFileSync(wav, wavBytes(synthTrack(audio, FPS, 48000, clicks), 48000));
  const out = path.join(OUT, base + '.mp4');
  await new Promise((resolve, reject) => {
    const m = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', wav, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' });
    m.on('close', (c) => (c === 0 ? resolve() : reject(new Error('ffmpeg mux failed'))));
  });
  fs.unlinkSync(silent); fs.unlinkSync(wav);
  console.log(`[${FORMAT}] wrote ${out} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
