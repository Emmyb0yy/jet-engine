// The engine: a CFM56-7B-style high-bypass turbofan drawn as an Inkworks
// part list. Axis along +X (air flows from -X to +X), 1 unit = 1 metre,
// fan diameter 1.55 m (61 in, published). Blade counts on the compressor and
// turbine rows are drawing counts, chosen to read clearly; the fan's 24 is real.
import {
  THREE, HUES, PALETTE, family, part, ghostFamily, ghost, latheX, xCyl, xRing,
  bladeGeometry, ringOf, dotTexture,
} from './look.js';
import { clamp, lerp, ease } from './sim.js';

const TAU = Math.PI * 2;

// ---------- the gas path (x, r), shared with the particles ----------
export const OUT = [[-0.9, 0.43], [0.6, 0.43], [0.66, 0.425], [0.9, 0.41], [0.97, 0.345], [1.0, 0.335], [1.44, 0.285], [1.48, 0.3],
  [1.5, 0.37], [1.74, 0.37], [1.77, 0.36], [1.84, 0.37], [1.9, 0.39], [2.2, 0.45], [2.55, 0.38], [3.6, 0.33]];
export const IN = [[-0.9, 0.3], [0.6, 0.31], [0.9, 0.3], [0.97, 0.215], [1.0, 0.205], [1.44, 0.255], [1.48, 0.25], [1.5, 0.23],
  [1.74, 0.23], [1.77, 0.235], [1.84, 0.24], [2.2, 0.25], [2.3, 0.24], [2.55, 0.2], [2.85, 0.02], [3.6, 0.02]];
const COWL = [[0.6, 0.445], [0.64, 0.47], [0.9, 0.52], [1.3, 0.535], [1.7, 0.51], [2.0, 0.48], [2.3, 0.44], [2.55, 0.39]];
const NAC_IN = [[-0.9, 0.79], [-0.45, 0.83], [-0.38, 0.805], [-0.2, 0.79], [0.1, 0.785], [0.4, 0.79], [0.65, 0.8], [0.95, 0.8], [1.2, 0.775], [1.55, 0.745]];
const NAC_OUT = [[-0.45, 0.85], [-0.42, 0.91], [-0.3, 0.95], [0.0, 0.98], [0.5, 0.99], [0.9, 0.97], [1.25, 0.9], [1.55, 0.765]];
export function at(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) { const [x0, y0] = table[i - 1], [x1, y1] = table[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  }
  return table[table.length - 1][1];
}
const bypassIn = (x) => (x < 0.6 ? 0.47 : x > 2.55 ? at(COWL, 2.55) + 0.02 : at(COWL, x) + 0.02);
const bypassOut = (x) => (x < 1.55 ? at(NAC_IN, x) - 0.02 : lerp(0.725, 0.58, clamp((x - 1.55) / 1.8)));

// progress (p) to axial position (x). Flat stretches bunch the dots up (the squeeze).
const CORE_P = [[0, -0.55], [0.14, 0.45], [0.2, 0.62], [0.3, 0.95], [0.56, 1.46], [0.62, 1.5], [0.71, 1.76], [0.79, 2.2], [0.87, 2.6], [1, 3.5]];
const BYP_P = [[0, -0.55], [0.22, 0.45], [0.4, 1.05], [0.56, 1.55], [1, 3.5]];

// colour of the gas by position: blue (suck), ochre (squeeze), red (bang), grey (blow)
const C = Object.fromEntries(Object.entries(HUES).map(([k, v]) => [k, new THREE.Color(v)]));
function coreColor(x, out) {
  if (x < 0.62) return out.copy(C.blue);
  if (x < 1.46) return out.copy(C.blue).lerp(C.ochre, ease((x - 0.62) / 0.84));
  if (x < 1.52) return out.copy(C.ochre).lerp(C.red, (x - 1.46) / 0.06);
  if (x < 1.78) return out.copy(C.red);
  if (x < 2.3) return out.copy(C.red).lerp(C.grey, ease((x - 1.78) / 0.52));
  return out.copy(C.grey);
}

// rows of blades: [x, hub, tip, count, chord, twist0, twist1, spool]
function rows() {
  const r = { booster: [], boosterStators: [], hpc: [], hpcStators: [], lpt: [], lptStators: [] };
  for (let i = 0; i < 3; i++) {
    const x = 0.7 + i * 0.08;
    r.booster.push([x, at(IN, x), at(OUT, x) - 0.008, 32, 0.045, 0.75, 0.95]);
    r.boosterStators.push([x + 0.04, at(IN, x + 0.04) + 0.004, at(OUT, x + 0.04), 40, 0.035, -0.35, -0.3]);
  }
  for (let i = 0; i < 9; i++) {
    const x = 1.01 + i * 0.05;
    r.hpc.push([x, at(IN, x), at(OUT, x) - 0.006, 30 + 2 * i, 0.032 - i * 0.0012, 0.85, 1.0]);
    if (i < 8) r.hpcStators.push([x + 0.025, at(IN, x + 0.025) + 0.004, at(OUT, x + 0.025), 44 + 2 * i, 0.022, -0.35, -0.3]);
  }
  for (let i = 0; i < 4; i++) {
    const x = 1.93 + i * 0.075;
    r.lpt.push([x, at(IN, x), at(OUT, x) - 0.008, 56, 0.035, -1.0, -0.8]);
    if (i > 0) r.lptStators.push([x - 0.0375, at(IN, x - 0.0375) + 0.004, at(OUT, x - 0.0375), 60, 0.03, 0.7, 0.6]);
  }
  return r;
}

export function buildEngine({ lite = false } = {}) {
  const root = new THREE.Group();
  root.name = 'engine';

  // cutaway: two clip planes that remove the quadrant y > h and z > h
  const clipY = new THREE.Plane(new THREE.Vector3(0, -1, 0), 3);
  const clipZ = new THREE.Plane(new THREE.Vector3(0, 0, -1), 3);
  const clip = [clipY, clipZ];
  const withClip = (fam) => { fam.fill.clipIntersection = fam.line.clipIntersection = fam.outline.clipIntersection = true; return fam; };

  const F = {
    nacelle: withClip(family(PALETTE.alloy, { clip, side: THREE.DoubleSide })),
    cowl: withClip(family(PALETTE.valve, { clip, side: THREE.DoubleSide })),
    liner: withClip(family(PALETTE.ceramic, { clip, side: THREE.DoubleSide })),
    spinner: family(PALETTE.ceramic),
    fan: family(PALETTE.steel),
    disk: family(PALETTE.alloy),
    booster: family(PALETTE.valve),
    hpc: family(PALETTE.valve),
    stator: family('#e6eaf0', { lineOpacity: 0.35 }),
    hpt: family(PALETTE.dark),
    lpt: family(PALETTE.steel),
    ogv: family('#e6eaf0', { lineOpacity: 0.6 }),
    nozzle: family(PALETTE.valve),
    plug: family(PALETTE.alloy),
    copper: family(PALETTE.copper),
    lpShaft: family(PALETTE.dark),
    hpShaft: family(PALETTE.copper),
    pylon: family(PALETTE.alloy),
  };
  const G = ghostFamily(null); // dashed core casing when the casing is off
  const flameFam = family('#ffb347', { opacity: 0.0 });
  flameFam.fill.depthWrite = false;

  // ---------- modules (these slide apart) ----------
  const mods = {
    fan: new THREE.Group(), hpc: new THREE.Group(), comb: new THREE.Group(),
    hpt: new THREE.Group(), lpt: new THREE.Group(), exh: new THREE.Group(),
  };
  const EXPLODE = { fan: -0.95, hpc: -0.3, comb: 0.22, hpt: 0.62, lpt: 1.05, exh: 1.6 };
  Object.values(mods).forEach((g) => root.add(g));
  const casing = new THREE.Group(); root.add(casing);
  const sections = new THREE.Group(); root.add(sections);
  const ghostCase = new THREE.Group(); root.add(ghostCase);

  // ---------- rotors ----------
  const spool1 = []; // groups that turn with N1
  const spool2 = []; // with N2
  const rotor = (mod, spool) => { const g = new THREE.Group(); mod.add(g); spool.push(g); return g; };

  // fan
  const fanRotor = rotor(mods.fan, spool1);
  const fanBlade = bladeGeometry({ r0: 0.285, r1: 0.772, c0: 0.2, c1: 0.29, t0: 0.42, t1: 1.12, th: 0.022, n: 8, sweep: 0.035, camber: 0.1 });
  fanBlade.translate(0.53, 0, 0);
  fanRotor.add(part(ringOf(fanBlade, 24), F.fan, { edges: 35 }));
  fanRotor.add(part(latheX([[0.42, 0.0], [0.42, 0.295], [0.64, 0.31], [0.64, 0.0]], 64), F.disk, { edges: 40 }));
  // spinner (CFM spinners carry a painted spiral; ours is the red timing mark)
  const spinner = part(latheX([[0.06, 0.0], [0.1, 0.06], [0.2, 0.15], [0.32, 0.23], [0.44, 0.285], [0.46, 0.29], [0.46, 0]], 64), F.spinner, { edges: 40 });
  fanRotor.add(spinner);
  {
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const u = i / 60, x = 0.07 + 0.38 * u, r = at([[0.06, 0], [0.1, 0.06], [0.2, 0.15], [0.32, 0.23], [0.46, 0.29]], x) + 0.003;
      const a = u * Math.PI * 1.6;
      pts.push(new THREE.Vector3(x, r * Math.cos(a), r * Math.sin(a)));
    }
    fanRotor.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: HUES.red })));
  }
  // booster on the fan's drum
  const boostRotor = rotor(mods.fan, spool1);
  for (const [x, h, t, n, c, a, b] of rows().booster) {
    const g = bladeGeometry({ r0: h, r1: t, c0: c, c1: c * 0.85, t0: a, t1: b, th: 0.006, n: 3 }); g.translate(x, 0, 0);
    boostRotor.add(part(ringOf(g, n), F.booster, { edges: 40 }));
  }
  boostRotor.add(part(latheX([[0.62, 0.295], [0.9, 0.29], [0.9, 0.2], [0.62, 0.2], [0.62, 0.295]], 64), F.disk, { edges: 40 }));

  // LP shaft (inner, N1): from the fan disk to the LP turbine; it travels with the LPT module
  const lptRotor = rotor(mods.lpt, spool1);
  const lpShaft = part(xCyl(0.045, 1.8, 24).translate(1.32, 0, 0), F.lpShaft, { edges: 0 });
  lptRotor.add(lpShaft);
  for (const [x, h, t, n, c, a, b] of rows().lpt) {
    const g = bladeGeometry({ r0: h, r1: t, c0: c, c1: c, t0: a, t1: b, th: 0.006, n: 3, camber: 0.3 }); g.translate(x, 0, 0);
    lptRotor.add(part(ringOf(g, n), F.lpt, { edges: 40 }));
    lptRotor.add(part(xRing(0.05, h + 0.002, x - 0.012, x + 0.012, 48), F.disk, { edges: 40 }));
  }
  // timing marks on the LP shaft
  for (const x of [0.75, 1.65]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.012), new THREE.MeshBasicMaterial({ color: HUES.red }));
    m.position.set(x, 0.047, 0); lptRotor.add(m);
  }

  // HP spool (outer tube, N2): compressor drum, shaft, HP turbine
  const hpcRotor = rotor(mods.hpc, spool2);
  const hpcRows = rows();
  for (const [x, h, t, n, c, a, b] of hpcRows.hpc) {
    const g = bladeGeometry({ r0: h, r1: t, c0: c, c1: c * 0.9, t0: a, t1: b, th: 0.005, n: 3 }); g.translate(x, 0, 0);
    hpcRotor.add(part(ringOf(g, n), F.hpc, { edges: 40 }));
  }
  const drum = latheX([...IN.filter(([x]) => x >= 0.99 && x <= 1.45).map(([x, r]) => [x, r - 0.003]), [1.45, 0.1], [0.99, 0.1], [0.99, at(IN, 0.99) - 0.003]], 64);
  hpcRotor.add(part(drum, F.disk, { edges: 40 }));
  const hptRotor = rotor(mods.hpt, spool2);
  {
    const x = 1.83, h = at(IN, x), t = at(OUT, x) - 0.006;
    const g = bladeGeometry({ r0: h, r1: t, c0: 0.05, c1: 0.045, t0: -1.05, t1: -0.9, th: 0.008, n: 3, camber: 0.35 }); g.translate(x, 0, 0);
    hptRotor.add(part(ringOf(g, 40), F.hpt, { edges: 40 }));
    hptRotor.add(part(xRing(0.1, h + 0.002, x - 0.02, x + 0.02, 48), F.disk, { edges: 40 }));
    hptRotor.add(part(xRing(0.075, 0.115, 1.45, 1.81, 32), F.hpShaft, { edges: 40 }));
    for (const xm of [1.55, 1.7]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.012), new THREE.MeshBasicMaterial({ color: HUES.red }));
      m.position.set(xm, 0.117, 0); hptRotor.add(m);
    }
  }

  // ---------- stators and static parts ----------
  const statorRow = (mod, [x, h, t, n, c, a, b], fam = F.stator) => {
    const g = bladeGeometry({ r0: h, r1: t, c0: c, c1: c, t0: a, t1: b, th: 0.004, n: 2, camber: 0.05 }); g.translate(x, 0, 0);
    mod.add(part(ringOf(g, n, 0.07), fam, { edges: 40, outline: false }));
  };
  if (!lite) {
    hpcRows.boosterStators.forEach((r) => statorRow(mods.fan, r));
    hpcRows.hpcStators.forEach((r) => statorRow(mods.hpc, r));
    hpcRows.lptStators.forEach((r) => statorRow(mods.lpt, r));
    statorRow(mods.hpt, [1.775, at(IN, 1.775) + 0.004, at(OUT, 1.775), 32, 0.04, 0.9, 0.8], F.liner);
  }
  // outlet guide vanes in the bypass duct
  {
    const g = bladeGeometry({ r0: 0.5, r1: 0.8, c0: 0.11, c1: 0.11, t0: 0.18, t1: 0.12, th: 0.008, n: 3, camber: 0.08 });
    g.translate(1.0, 0, 0);
    mods.fan.add(part(ringOf(g, 30, 0.05), F.ogv, { edges: 40, outline: false }));
  }

  // combustor: liner walls and dome (cut with the casing), fuel nozzles, flame
  const linerProfile = [[1.5, 0.3], [1.51, 0.34], [1.53, 0.36], [1.74, 0.365], [1.74, 0.355], [1.54, 0.35], [1.53, 0.31],
    [1.54, 0.245], [1.74, 0.24], [1.74, 0.23], [1.53, 0.235], [1.51, 0.26], [1.5, 0.3]];
  mods.comb.add(part(latheX(linerProfile, 72), F.liner, { edges: 40 }));
  {
    const stem = xCyl(0.0075, 0.1, 8).rotateZ(Math.PI / 2).translate(1.505, 0.4, 0);
    const tip = new THREE.SphereGeometry(0.013, 10, 8).translate(1.505, 0.35, 0);
    const pos = []; // merge stem and tip
    for (const g of [stem, tip]) { const ng = g.index ? g.toNonIndexed() : g; pos.push(...ng.attributes.position.array); }
    const merged = new THREE.BufferGeometry(); merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); merged.computeVertexNormals();
    mods.comb.add(part(ringOf(merged, 20, 0.08), F.copper, { edges: 40 }));
  }
  const flame = new THREE.Mesh(latheX([[1.52, 0.3], [1.56, 0.34], [1.7, 0.345], [1.76, 0.32], [1.7, 0.25], [1.56, 0.255], [1.52, 0.3]], 72), flameFam.fill);
  flame.material.clippingPlanes = clip; flame.material.clipIntersection = true; flame.renderOrder = 2;
  mods.comb.add(flame);

  // exhaust: core nozzle sleeve and plug
  mods.exh.add(part(latheX([[2.22, 0.47], [2.55, 0.395], [2.55, 0.38], [2.22, 0.455], [2.22, 0.47]], 72), F.nozzle, { edges: 40 }));
  mods.exh.add(part(latheX([[2.24, 0.0], [2.24, 0.25], [2.55, 0.2], [2.75, 0.09], [2.87, 0.0]], 64), F.plug, { edges: 40 }));

  // ---------- casings ----------
  const cowlProfile = [...COWL, ...OUT.filter(([x]) => x >= 0.6 && x <= 2.55).reverse().map(([x, r]) => [x, r + 0.012])];
  cowlProfile.push(COWL[0]);
  const nacProfile = [...NAC_OUT, ...NAC_IN.filter(([x]) => x >= -0.45).reverse()];
  const nacelle = part(latheX(nacProfile, 96), F.nacelle, { edges: 50 });
  const cowl = part(latheX(cowlProfile, 96), F.cowl, { edges: 50 });
  // splitter lip between the bypass and the core
  const splitter = part(latheX([[0.6, 0.43], [0.6, 0.445], [0.64, 0.47], [0.66, 0.44], [0.6, 0.43]], 96), F.cowl, { edges: 50 });
  casing.add(nacelle, cowl, splitter);
  ghostCase.add(ghost(latheX(OUT.filter(([x]) => x >= 0.6 && x <= 2.55).map(([x, r]) => [x, r + 0.01]), 36), G, 20));
  ghostCase.visible = false;

  // section faces on the two cut planes (light red, like a hatched section)
  const secMat = new THREE.MeshBasicMaterial({ color: HUES.red, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false });
  const secLine = new THREE.LineBasicMaterial({ color: '#161b26', transparent: true, opacity: 0.9 });
  for (const prof of [nacProfile, cowlProfile]) {
    const shape = new THREE.Shape(prof.map(([x, r]) => new THREE.Vector2(x, r)));
    const sg = new THREE.ShapeGeometry(shape);
    const lg = new THREE.BufferGeometry().setFromPoints(prof.map(([x, r]) => new THREE.Vector3(x, r, 0)));
    for (const rot of [0, Math.PI / 2]) {
      const m = new THREE.Mesh(sg, secMat); m.rotation.x = rot; sections.add(m);
      const l = new THREE.Line(lg, secLine); l.rotation.x = rot; sections.add(l);
    }
  }
  // hatch lines across the nacelle section
  {
    const pts = [];
    for (let x = -0.4; x < 1.5; x += 0.06) {
      const r0 = at(NAC_IN, x) + 0.004, r1 = at(NAC_OUT, Math.min(1.55, x + 0.03)) - 0.004;
      if (r1 > r0) pts.push(new THREE.Vector3(x, r0, 0), new THREE.Vector3(x + 0.03 * (r1 - r0) / 0.18, r1, 0));
    }
    const hg = new THREE.BufferGeometry().setFromPoints(pts);
    const hm = new THREE.LineBasicMaterial({ color: HUES.red, transparent: true, opacity: 0.45 });
    for (const rot of [0, Math.PI / 2]) { const l = new THREE.LineSegments(hg, hm); l.rotation.x = rot; sections.add(l); }
  }
  sections.visible = false;

  // pylon stub up to the wing (hidden in the close-ups)
  const pylon = part(new THREE.BoxGeometry(1.9, 0.7, 0.22).translate(1.1, 1.18, 0), F.pylon, { edges: 30 });
  root.add(pylon);

  // ---------- gas: dots in the cut wedge ----------
  const N = lite ? 0 : 900, NB = lite ? 0 : 700, NF = lite ? 0 : 260;
  const rnd = mulberry(7);
  function cloud(n, size) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(Math.max(1, n) * 3), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(Math.max(1, n) * 3), 3));
    const mat = new THREE.PointsMaterial({ size, sizeAttenuation: false, map: dotTexture, vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.05 });
    const pts = new THREE.Points(geo, mat); pts.renderOrder = 3; pts.frustumCulled = false;
    return { geo, mat, pts, p0: Float32Array.from({ length: n }, () => rnd()), u: Float32Array.from({ length: n }, () => 0.08 + 0.84 * rnd()),
      phi: Float32Array.from({ length: n }, () => -0.25 + (Math.PI / 2 + 0.5) * rnd()), base: 4.2 };
  }
  const core = cloud(N, 4.2), byp = cloud(NB, 3.6), fl = cloud(NF, 6.5);
  core.base = 4.2; byp.base = 3.6; fl.base = 6.5;
  root.add(core.pts, byp.pts, fl.pts);
  const col = new THREE.Color();

  // ---------- state ----------
  const S = { cut: 0, casingOff: 0, explode: 0, xray: 0, labelsFor: null, tints: {} };

  function pose(eng, opt = {}) {
    const st = eng.st;
    const a1 = st.a1 * Math.PI / 180, a2 = st.a2 * Math.PI / 180;
    for (const g of spool1) g.rotation.x = -a1;
    for (const g of spool2) g.rotation.x = -a2;
    // rotor blur at real speed: blades fade, so the strobing does not read as backwards motion
    const blur1 = clamp((eng.n1Rpm() * 6 / st.slow - 1200) / 2600), blur2 = clamp((eng.n2Rpm() * 6 / st.slow - 1200) / 2600);
    F.fan.setOpacity(1 - 0.72 * blur1);
    F.booster.setOpacity(1 - 0.7 * blur1); F.lpt.setOpacity(1 - 0.7 * blur1);
    F.hpc.setOpacity(1 - 0.7 * blur2); F.hpt.setOpacity(1 - 0.7 * blur2);

    // casing: cut reveal, then off for the exploded view
    S.cut = opt.cut ?? S.cut; S.casingOff = opt.casingOff ?? S.casingOff; S.explode = opt.explode ?? S.explode; S.xray = opt.xray ?? S.xray;
    const h = lerp(1.2, 0, ease(S.cut));
    clipY.constant = h; clipZ.constant = h;
    const on = 1 - S.casingOff;
    F.nacelle.setOpacity(on); F.cowl.setOpacity(on);
    casing.visible = on > 0.01;
    pylon.visible = (opt.pylon ?? 1) > 0.5 && on > 0.5;
    sections.visible = S.cut > 0.96 && on > 0.9;
    ghostCase.visible = S.casingOff > 0.5 && S.explode < 0.05;
    G.setOpacity(clamp((S.casingOff - 0.5) * 2));
    F.liner.setOpacity(1 - 0.7 * S.xray);
    // explode along the axis
    const e = ease(S.explode);
    for (const [k, g] of Object.entries(mods)) g.position.x = EXPLODE[k] * e;
    // x-ray drums so the two shafts show
    F.disk.setOpacity(1 - 0.75 * S.xray);
    // heat and chapter tints
    const burn = st.burn;
    F.liner.tint(HUES.ochre, 0.1 + 0.22 * burn);
    F.hpt.tint(HUES.red, 0.15 + 0.45 * burn);
    F.lpt.tint(HUES.red, 0.08 * burn);
    F.nozzle.tint(HUES.grey, 0.15);
    const T = opt.tints || {};
    F.booster.tint(HUES.ochre, (T.squeeze || 0) * 0.3);
    F.hpc.tint(HUES.ochre, 0.08 + (T.squeeze || 0) * 0.4);
    F.fan.tint(HUES.blue, (T.suck || 0) * 0.22);
    F.lpShaft.tint(HUES.blue, (T.shafts || 0) * 0.0);
    flameFam.fill.color.set(HUES.ochre).lerp(new THREE.Color(HUES.red), 0.35 + 0.2 * Math.sin(st.flow * 9));
    flameFam.fill.opacity = (0.05 + 0.13 * burn) * (1 - e) * clamp(S.cut * 2 + S.casingOff);
    flameFam.fill.visible = flameFam.fill.opacity > 0.01;

    // gas dots: placed from the flow counter alone, so pause and slow motion stay exact
    const shownSpeed = (6 + 34 * st.n1 / 100) / st.slow / 60; // path lengths per frame
    const vis = clamp(1 - (shownSpeed - 0.006) / 0.02) * (1 - e) * (opt.flow ?? 1) * clamp(S.cut * 1.5 + S.casingOff);
    const mk = (cl, table, rad, colorFn, swirl) => {
      const n = cl.p0.length; if (!n) return;
      const pos = cl.geo.attributes.position.array, cc = cl.geo.attributes.color.array;
      for (let i = 0; i < n; i++) {
        const p = (cl.p0[i] + st.flow * cl.speed) % 1;
        const x = at(table, p);
        const [r0, r1] = rad(x);
        const r = r0 + (r1 - r0) * cl.u[i];
        const f = cl.phi[i] + swirl * p;
        pos[i * 3] = x; pos[i * 3 + 1] = r * Math.cos(f); pos[i * 3 + 2] = r * Math.sin(f);
        colorFn(x, col, p);
        cc[i * 3] = col.r; cc[i * 3 + 1] = col.g; cc[i * 3 + 2] = col.b;
      }
      cl.geo.attributes.position.needsUpdate = true; cl.geo.attributes.color.needsUpdate = true;
    };
    core.speed = 0.12; byp.speed = 0.14; fl.speed = 0.5;
    mk(core, CORE_P, (x) => [at(IN, x) + 0.012, at(OUT, x) - 0.012], (x, c) => coreColor(x, c), 0.6);
    mk(byp, BYP_P, (x) => [bypassIn(x), bypassOut(x)], (x, c) => c.copy(C.blue).lerp(new THREE.Color('#9fb9dd'), clamp((x - 1.55) / 1.6)), 0.15);
    mk(fl, [[0, 1.51], [1, 1.76]], (x) => [0.25, 0.35], (x, c, p) => c.copy(C.ochre).lerp(C.red, p), 1.2);
    core.mat.opacity = byp.mat.opacity = 0.9 * vis;
    fl.mat.opacity = vis * (0.3 + 0.7 * burn) * clamp(S.cut * 2 + S.casingOff);
    core.pts.visible = byp.pts.visible = vis > 0.01; fl.pts.visible = fl.mat.opacity > 0.01;
    const dpr = opt.dpr || 1;
    core.mat.size = core.base * dpr; byp.mat.size = byp.base * dpr; fl.mat.size = fl.base * dpr * (0.8 + 0.4 * burn);
  }

  // callout anchors: world points (they follow the modules when apart)
  const v = new THREE.Vector3();
  const A = (mod, x, r, ang = 0.75) => () => v.set(x + (mod ? mod.position.x : 0), r * Math.cos(ang), r * Math.sin(ang)).clone();
  const anchors = {
    spinner: A(mods.fan, 0.24, 0.2, 1.1),
    fan: A(mods.fan, 0.53, 0.62, 0.9),
    fanCase: () => v.set(0.3, 0.98 * Math.cos(0.4), 0.98 * Math.sin(0.4)).clone(),
    nacelle: () => v.set(0.6, 0.99 * Math.cos(1.3), 0.99 * Math.sin(1.3)).clone(),
    bypass: A(null, 1.25, 0.66, 0.6),
    ogv: A(mods.fan, 1.0, 0.68, 1.0),
    booster: A(mods.fan, 0.78, 0.36, 0.95),
    hpc: A(mods.hpc, 1.22, 0.3, 0.8),
    stator: A(mods.hpc, 1.135, 0.28, 0.5),
    nozzles: A(mods.comb, 1.5, 0.37, 0.9),
    combustor: A(mods.comb, 1.65, 0.3, 0.55),
    hpt: A(mods.hpt, 1.83, 0.32, 0.9),
    lpt: A(mods.lpt, 2.08, 0.4, 0.8),
    hpShaft: A(mods.hpt, 1.62, 0.115, 0.9),
    lpShaft: A(mods.lpt, 1.0, 0.045, 0.4),
    nozzle: A(mods.exh, 2.45, 0.42, 0.9),
    plug: A(mods.exh, 2.7, 0.1, 0.6),
    core: A(null, 1.3, 0.53, 1.2),
    fanMod: A(mods.fan, 0.53, 0.8, 1.4),
    hpcMod: A(mods.hpc, 1.2, 0.33, 1.4),
    combMod: A(mods.comb, 1.62, 0.37, 1.4),
    hptMod: A(mods.hpt, 1.83, 0.36, 1.4),
    lptMod: A(mods.lpt, 2.05, 0.45, 1.4),
    exhMod: A(mods.exh, 2.5, 0.4, 1.4),
  };

  return { root, pose, anchors, mods, F, S, clip };
}

/** A small seeded random so the dots land the same way on every load and in the video. */
export function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
