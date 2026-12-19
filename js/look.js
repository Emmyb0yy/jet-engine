// The Inkworks look, after exploraX's open-source Inkworks kit (MIT):
// light grey toon parts, ink feature edges, a constant-width silhouette,
// dashed hidden-line housings. Written to run in the browser and in Node
// (headless-gl, WebGL 1), so no canvas or document is touched here.
import * as THREE from '../vendor/three.module.js';

export { THREE };
export const INK_HEX = '#161b26';
export const HUES = { blue: '#2f7de1', ochre: '#d98e04', red: '#e5482f', grey: '#7b8494' };
export const PALETTE = {
  steel: '#c3ccd8', alloy: '#eef1f5', dark: '#a4afbe', valve: '#dde3ec',
  ceramic: '#ffffff', rubber: '#8f98a7', copper: '#d39a63', glass: '#8dbcf2',
};

const ramp = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

/** Round dot for particles, built from pixels so it also works in Node. */
export const dotTexture = (() => {
  const n = 32, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2);
    const a = Math.max(0, Math.min(1, (n / 2 - 2 - r) / 1.5));
    const i = (y * n + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  return t;
})();

export function toon(hex, extra = {}) {
  return new THREE.MeshToonMaterial({
    color: hex, gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...extra,
  });
}

const outlineVS = `
#include <clipping_planes_pars_vertex>
uniform float uPx;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  mvPosition.xyz += n * uPx * max(-mvPosition.z, 0.1);
  #include <clipping_planes_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`;
const outlineFS = `
#include <clipping_planes_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(uColor, uOpacity);
}`;
/** Every outline material, so the page can set the pixel width for its canvas size. */
export const OUTLINES = [];
export function outlineMat(clip = null) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(INK_HEX) }, uPx: { value: 0.0022 }, uOpacity: { value: 1 } },
    vertexShader: outlineVS, fragmentShader: outlineFS, side: THREE.BackSide,
    clipping: !!clip, clippingPlanes: clip, transparent: true,
  });
  OUTLINES.push(m);
  return m;
}
export function setOutlinePx(px) { for (const m of OUTLINES) m.uniforms.uPx.value = px; }

/**
 * A material set for one family of parts: fill, ink edges, outline.
 * Families let one switch (the casing cut, a rotor's blur) act on all their parts.
 */
export function family(hex, { clip = null, opacity = 1, lineOpacity = 0.85, side = THREE.FrontSide } = {}) {
  const fill = toon(hex, { clippingPlanes: clip, side, transparent: opacity < 1, opacity });
  const line = new THREE.LineBasicMaterial({ color: INK_HEX, transparent: true, opacity: lineOpacity, clippingPlanes: clip });
  const outline = outlineMat(clip);
  const fam = {
    fill, line, outline, base: new THREE.Color(hex), lineBase: lineOpacity,
    setOpacity(a) {
      fill.transparent = a < 0.999; fill.opacity = a; fill.depthWrite = a > 0.5;
      line.opacity = lineOpacity * a;
      outline.uniforms.uOpacity.value = a;
      fill.visible = line.visible = outline.visible = a > 0.01;
    },
    tint(hex2, k) { fill.color.copy(fam.base).lerp(new THREE.Color(hex2), k); },
  };
  return fam;
}

/** A solid part: toon mesh + ink feature edges + silhouette outline. */
export function part(geo, fam, { edges = 30, outline = true } = {}) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, fam.fill));
  if (edges) g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, edges), fam.line));
  if (outline) g.add(new THREE.Mesh(geo, fam.outline));
  return g;
}

/** Hidden-line ghost: barely-there fill + dashed ink edges. */
export function ghostFamily(clip = null) {
  const fill = new THREE.MeshBasicMaterial({ color: 0x6b8ab0, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip });
  const line = new THREE.LineDashedMaterial({ color: INK_HEX, transparent: true, opacity: 0.4, dashSize: 0.045, gapSize: 0.035, clippingPlanes: clip });
  return {
    fill, line,
    setOpacity(a) { fill.opacity = 0.035 * a; line.opacity = 0.4 * a; fill.visible = line.visible = a > 0.01; },
  };
}
export function ghost(geo, gf, threshold = 30) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, gf.fill));
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), gf.line);
  l.computeLineDistances();
  g.add(l);
  return g;
}

// ---------- geometry helpers ----------
/** Lathe around the X axis from [x, r] points. */
export function latheX(pts, seg = 72, phi0 = 0, phiLen = Math.PI * 2) {
  const g = new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), seg, phi0, phiLen);
  g.rotateZ(-Math.PI / 2);
  return g;
}
/** Cylinder whose axis runs along X. */
export const xCyl = (r, len, seg = 48, open = false) => new THREE.CylinderGeometry(r, r, len, seg, 1, open).rotateZ(Math.PI / 2);
/** A ring (annulus tube) along X: outer r1, inner r0, from x0 to x1. */
export function xRing(r0, r1, x0, x1, seg = 72) {
  return latheX([[x0, r0], [x0, r1], [x1, r1], [x1, r0], [x0, r0]], seg);
}

/**
 * One aerofoil-ish blade, lofted from root to tip and stacked on +Y.
 * Twist is the angle of the chord to the engine axis (X), in radians.
 */
export function bladeGeometry({ r0, r1, c0, c1, t0, t1, th = 0.012, n = 6, sweep = 0, camber = 0.15 }) {
  const pos = [], idx = [];
  const ring = 6;
  for (let i = 0; i <= n; i++) {
    const u = i / n, r = r0 + (r1 - r0) * u, c = c0 + (c1 - c0) * u, tw = t0 + (t1 - t0) * u;
    const sx = sweep * u * u;
    const thick = th * (1 - 0.5 * u);
    // section in the blade's chord frame: along chord (a), across (b)
    const sec = [[-0.5, 0], [-0.25, 1], [0.25, 1], [0.5, 0], [0.25, -0.4], [-0.25, -0.4]];
    for (const [a, b] of sec) {
      const ca = a * c, cb = b * thick + camber * c * (0.25 - a * a);
      const x = ca * Math.cos(tw) - cb * Math.sin(tw) + sx;
      const z = ca * Math.sin(tw) + cb * Math.cos(tw);
      pos.push(x, r, z);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < ring; k++) {
    const a = i * ring + k, b = i * ring + (k + 1) % ring, c = a + ring, d = b + ring;
    idx.push(a, b, c, b, d, c);
  }
  // caps
  for (let k = 1; k < ring - 1; k++) idx.push(0, k, k + 1);
  const top = n * ring;
  for (let k = 1; k < ring - 1; k++) idx.push(top, top + k + 1, top + k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Copies of a geometry around the X axis, merged into one geometry. */
export function ringOf(geo, count, offset = 0) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const p = src.attributes.position.array;
  const out = new Float32Array(p.length * count);
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (let k = 0; k < count; k++) {
    m.makeRotationX(offset + (k / count) * Math.PI * 2);
    for (let i = 0; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m);
      out.set([v.x, v.y, v.z], k * p.length + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}
