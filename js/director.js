// Chapters, camera moves and the film. Each chapter sets where the camera
// looks, how slow the picture runs, what the casing does, and the words.
// Words follow the series rules: plain verbs, real numbers, no em dashes.
import { THREE } from './look.js';
import { clamp, lerp, ease, easeIO } from './sim.js';

export const PHASES = [
  { key: 'suck', name: 'Suck', hue: '#2f7de1' },
  { key: 'squeeze', name: 'Squeeze', hue: '#d98e04' },
  { key: 'bang', name: 'Bang', hue: '#e5482f' },
  { key: 'blow', name: 'Blow', hue: '#7b8494' },
];

export const LABEL_NAMES = {
  spinner: 'Spinner', fan: 'Fan blade', fanCase: 'Fan case', nacelle: 'Nacelle', bypass: 'Bypass duct', ogv: 'Guide vanes',
  booster: 'Booster', hpc: 'HP compressor', stator: 'Stator vanes', nozzles: 'Fuel nozzles', combustor: 'Combustor',
  hpt: 'HP turbine', lpt: 'LP turbine', hpShaft: 'HP shaft', lpShaft: 'LP shaft', nozzle: 'Core nozzle', plug: 'Exhaust plug',
  core: 'Core', fanMod: 'Fan and booster', hpcMod: 'HP compressor', combMod: 'Combustor', hptMod: 'HP turbine',
  lptMod: 'LP turbine', exhMod: 'Exhaust',
};

// cam: target, az (deg, from +X toward +Z), el (deg), dist (m)
export const CHAPTERS = {
  wing: {
    btn: 'Wing', title: 'How does a <em>jet engine</em> work?', sub: 'CFM56-7B · two on every Boeing 737 NG',
    cam: { target: [0.9, 0.5, -1.2], az: 158, el: 9, dist: 12.5 }, slow: 1, cut: 0, plane: 1, labels: [],
  },
  slow: {
    title: 'Too fast to <em>see</em>', sub: 'At full power the fan turns 5,175 times a minute',
    cam: { target: [0.75, 0.05, 0], az: 148, el: 16, dist: 5.6 }, slow: 200, cut: 0, plane: 0, labels: [],
  },
  suck: {
    btn: 'Suck', num: '01', phase: 0, title: '24 blades, <em>61 inches</em> across', sub: 'Full power puts the tips at 420 m/s, faster than sound',
    cam: { target: [0.6, 0.1, 0.1], az: 138, el: 20, dist: 4.6 }, slow: 200, cut: 1, labels: ['spinner', 'fan', 'fanCase', 'bypass'],
    tints: { suck: 1 },
  },
  squeeze: {
    btn: 'Squeeze', num: '02', phase: 1, title: 'Twelve rows of <em>squeeze</em>', sub: '3 booster stages + 9 high pressure stages · up to 32.8 times the pressure',
    cam: { target: [1.15, 0.1, 0.1], az: 94, el: 38, dist: 3.5 }, slow: 300, cut: 1, labels: ['booster', 'stator', 'hpc'],
    tints: { squeeze: 1 },
  },
  bang: {
    btn: 'Bang', num: '03', phase: 2, title: 'Fuel meets <em>fire</em>', sub: 'One ring of flame, burning the whole flight',
    cam: { target: [1.62, 0.12, 0.12], az: 92, el: 36, dist: 2.8 }, slow: 300, cut: 1, labels: ['nozzles', 'combustor'],
  },
  blow: {
    btn: 'Blow', num: '04', phase: 3, title: 'Two shafts, <em>two speeds</em>', sub: '1 HP turbine stage turns the compressor · 4 LP stages turn the fan',
    cam: { target: [1.75, 0.08, 0.08], az: 64, el: 30, dist: 3.6 }, slow: 300, cut: 1, xray: 1, labels: ['hpt', 'lpt', 'hpShaft', 'lpShaft'],
  },
  thrust: {
    btn: 'Thrust', title: 'Most of the air goes <em>around</em>', sub: '5.1 to 5.5 parts bypass the core for every 1 that goes through it',
    cam: { target: [1.25, 0.0, 0.0], az: 38, el: 19, dist: 5.4 }, slow: 200, cut: 1, labels: ['bypass', 'ogv', 'nozzle', 'plug'],
  },
  apart: {
    title: 'Six modules, <em>two shafts</em>', sub: 'Taken apart along the axis it spins on',
    cam: { target: [1.25, 0.0, 0.0], az: 132, el: 24, dist: 6.3 }, slow: 200, casingOff: 1, explode: 1,
    labels: ['fanMod', 'hpcMod', 'combMod', 'hptMod', 'lptMod', 'exhMod'],
  },
  outro: {
    title: '<em>32,645</em> built by 2018', sub: 'CFM56 engines of every model · two on every 737 NG',
    cam: { target: [7.0, 1.6, -4.9], az: 150, el: 18, dist: 47 }, slow: 1, cut: 0, plane: 1, labels: [],
  },
};
export const BUTTONS = ['wing', 'suck', 'squeeze', 'bang', 'blow', 'thrust'];
// the film that plays when the page opens (seconds from start)
export const TOUR = [[0, 'wing'], [5.2, 'slow'], [9.2, 'suck'], [15.2, 'squeeze'], [21.2, 'bang'], [26.6, 'blow'], [32.6, 'thrust'],
  [38.2, 'apart'], [44.6, 'outro'], [52, 'end']];

const D2R = Math.PI / 180;
const camSpec = (c) => ({ t: new THREE.Vector3(...c.target), az: c.az, el: c.el, ld: Math.log(c.dist) });

export function createDirector({ engine, plane, eng }) {
  const D = {
    id: 'wing', t: 0, // chapter id and seconds since it started
    from: camSpec(CHAPTERS.wing.cam), to: camSpec(CHAPTERS.wing.cam), k: 1, dur: 1.6,
    orbit: { az: 0, el: 0, zoom: 0 },
    cut: 0, casingOff: 0, explode: 0, xray: 0, planeA: 1, tints: {},
    userCut: null, userApart: null, // the reader's switches override the chapter
    now: { t: new THREE.Vector3(), az: 0, el: 0, ld: 0 },
    clock: 0,
  };
  D.now.t.copy(D.from.t); D.now.az = D.from.az; D.now.el = D.from.el; D.now.ld = D.from.ld;

  function go(id, { dur, keepSpeed = false } = {}) {
    const ch = CHAPTERS[id]; if (!ch) return;
    // start from where the camera is now, orbit included
    D.from = { t: D.now.t.clone(), az: D.now.az + D.orbit.az, el: D.now.el + D.orbit.el, ld: D.now.ld + D.orbit.zoom };
    D.orbit = { az: 0, el: 0, zoom: 0 };
    D.to = camSpec(ch.cam);
    let da = D.to.az - D.from.az; da = ((da + 540) % 360) - 180; D.to.az = D.from.az + da;
    D.k = 0;
    D.dur = dur ?? clamp(1.3 + Math.abs(D.to.ld - D.from.ld) * 0.55, 1.3, 3.4);
    D.id = id; D.t = 0;
    D.userCut = null; D.userApart = null;
    if (!keepSpeed) eng.setSlow(ch.slow);
  }

  function update(dt) {
    D.clock += dt; D.t += dt;
    D.k = Math.min(1, D.k + dt / D.dur);
    const e = easeIO(D.k);
    D.now.t.lerpVectors(D.from.t, D.to.t, e);
    D.now.az = lerp(D.from.az, D.to.az, e);
    D.now.el = lerp(D.from.el, D.to.el, e);
    D.now.ld = lerp(D.from.ld, D.to.ld, e);
    const ch = CHAPTERS[D.id];
    const f = 1 - Math.exp(-dt * 3.2);
    const wantCut = D.userCut ?? (ch.cut ?? 1);
    const wantApart = D.userApart ?? (ch.explode ?? 0);
    D.cut += (wantCut - D.cut) * f;
    D.explode += (wantApart - D.explode) * (1 - Math.exp(-dt * 2.2));
    const wantOff = wantApart > 0.5 ? 1 : (ch.casingOff ?? 0);
    D.casingOff += (wantOff - D.casingOff) * f;
    D.xray += ((ch.xray ?? 0) - D.xray) * f;
    // the aircraft fades as the camera closes in
    const dist = Math.exp(D.now.ld + D.orbit.zoom);
    D.planeA = clamp((dist - 7) / 4);
    for (const p of ['suck', 'squeeze', 'shafts']) {
      const want = (ch.tints && ch.tints[p]) || 0;
      D.tints[p] = (D.tints[p] || 0) + (want - (D.tints[p] || 0)) * f;
    }
  }

  /** Point the camera; cx, cy is where the target should sit on screen. */
  function aim(camera, W, H, cx, cy, distMul = 1) {
    const az = (D.now.az + D.orbit.az + 2.2 * Math.sin(D.clock * 0.22)) * D2R;
    const el = clamp(D.now.el + D.orbit.el, -70, 80) * D2R;
    const dist = Math.exp(D.now.ld + D.orbit.zoom) * distMul;
    const t = D.now.t;
    camera.position.set(t.x + dist * Math.cos(el) * Math.cos(az), t.y + dist * Math.sin(el), t.z + dist * Math.cos(el) * Math.sin(az));
    camera.up.set(0, 1, 0);
    camera.lookAt(t);
    camera.near = Math.max(0.05, dist * 0.02); camera.far = dist * 6 + 120;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.updateProjectionMatrix();
  }

  function engineOpts() {
    return { cut: D.cut, casingOff: D.casingOff, explode: D.explode, xray: D.xray, tints: D.tints, pylon: D.planeA > 0.02 ? 1 : 0 };
  }
  return { D, go, update, aim, engineOpts, chapter: () => CHAPTERS[D.id] };
}

/** Screen positions of the current labels. */
const tmp = new THREE.Vector3();
export function labelItems(engine, keys, camera, W, H) {
  return keys.map((k, i) => {
    const p = engine.anchors[k]();
    tmp.copy(p).project(camera);
    return { n: i + 1, key: k, name: LABEL_NAMES[k] || k, x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H, behind: tmp.z > 1 };
  });
}
