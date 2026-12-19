// A Boeing 737-800-sized airliner, drawn simply, so the film can start and end
// on the wing. Same axes as the engine: the port (left) engine sits at the
// origin, the aircraft flies toward -X, its left wing reaches toward +Z.
// Main sizes from Boeing's published 737-800 figures (39.5 m long, 3.76 m
// fuselage); the shape itself is a drawing, not a survey.
import { THREE, PALETTE, family, part } from './look.js';
import { buildEngine } from './engine.js';

const FUSE_Z = -4.9, FUSE_Y = 2.0;

function wingGeometry({ pts, thick, y0, dihedral, mirror = false, zRoot }) {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  let zMax = -Infinity; for (const [, z] of pts) zMax = Math.max(zMax, z);
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), s = p.getY(i);           // s runs 0..1 across the thickness
    const u = Math.max(0, Math.min(1, (z - zRoot) / (zMax - zRoot)));
    const t = thick[0] + (thick[1] - thick[0]) * u;
    const y = y0 + Math.tan(dihedral) * (z - zRoot) + (s - 0.5) * t;
    p.setY(i, y);
    if (mirror) p.setZ(i, 2 * FUSE_Z - z);
  }
  if (mirror) {
    // mirroring turns the faces inside out: swap two corners of every triangle
    const a = p.array;
    for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; }
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
  }
  g.computeVertexNormals();
  return g;
}
function finGeometry(pts, thick) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  return g;
}

export function buildPlane() {
  const root = new THREE.Group();
  const F = family(PALETTE.alloy);
  const D = family(PALETTE.valve);

  // fuselage: a lathe with a raised tail cone
  const prof = [[-11.8, 0.0], [-11.6, 0.7], [-11.1, 1.25], [-10.2, 1.62], [-8.8, 1.85], [-7.0, 1.88], [16, 1.88], [19.5, 1.65],
    [23, 1.15], [26.5, 0.5], [27.7, 0.12], [27.75, 0]];
  const fg = new THREE.LatheGeometry(prof.map(([x, r]) => new THREE.Vector2(r, x)), 48);
  fg.rotateZ(-Math.PI / 2);
  {
    const p = fg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setY(i, p.getY(i) + FUSE_Y + Math.max(0, x - 17) * 0.075 - Math.max(0, -8 - x) * 0.06);
      p.setZ(i, p.getZ(i) + FUSE_Z);
    }
    fg.computeVertexNormals();
  }
  root.add(part(fg, F, { edges: 60 }));
  // cabin windows and cockpit, as ink marks on the near side
  {
    const pts = [];
    for (let x = -6.5; x < 15.5; x += 0.52) {
      const z = FUSE_Z + 1.86 * Math.cos(0.32), y = FUSE_Y + 1.86 * Math.sin(0.32);
      pts.push(new THREE.Vector3(x, y - 0.1, z + 0.01), new THREE.Vector3(x, y + 0.1, z + 0.01));
    }
    for (const [a, b] of [[-10.6, -9.9], [-9.8, -9.2]]) {
      const yy = FUSE_Y + 0.85, zz = FUSE_Z + 1.5;
      pts.push(new THREE.Vector3(a, yy, zz), new THREE.Vector3(b, yy + 0.12, zz + 0.1));
    }
    root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), F.line));
  }

  // wings: 25 degree sweep, 6 degree dihedral, low on the body
  const zRoot = FUSE_Z + 1.85;
  const tanS = Math.tan(25 * Math.PI / 180);
  const le = (z) => 1.3 + z * tanS;
  const wingPts = [[le(zRoot), zRoot], [le(12.25), 12.25], [le(12.25) + 1.25, 12.25], [5.4, 1.0], [6.9, zRoot]];
  const wingY0 = 1.05 - Math.tan(6 * Math.PI / 180) * (0 - zRoot);
  for (const mirror of [false, true]) {
    root.add(part(wingGeometry({ pts: wingPts, thick: [0.42, 0.14], y0: wingY0, dihedral: 6 * Math.PI / 180, mirror, zRoot }), F, { edges: 40 }));
  }
  // blended winglets
  for (const s of [1, -1]) {
    const g = finGeometry([[0, 0], [1.25, 0], [1.5, 2.3], [1.0, 2.3]], 0.08);
    g.rotateY(Math.PI / 2 * 0);
    const m = part(g, F, { edges: 40 });
    const zt = s > 0 ? 12.25 : 2 * FUSE_Z - 12.25;
    m.position.set(le(12.25), wingY0 + Math.tan(6 * Math.PI / 180) * (12.25 - zRoot), zt);
    m.rotation.x = -s * 0.18;
    root.add(m);
  }
  // tailplane and fin
  const tRoot = FUSE_Z + 1.0;
  const tPts = [[21.0, tRoot], [24.6, FUSE_Z + 7.1], [25.9, FUSE_Z + 7.1], [25.6, tRoot]];
  for (const mirror of [false, true]) {
    root.add(part(wingGeometry({ pts: tPts, thick: [0.25, 0.1], y0: FUSE_Y + 0.85, dihedral: 7 * Math.PI / 180, mirror, zRoot: tRoot }), F, { edges: 40 }));
  }
  const fin = part(finGeometry([[19.2, FUSE_Y + 1.4], [26.4, FUSE_Y + 1.7], [27.3, FUSE_Y + 8.1], [25.0, FUSE_Y + 8.1]], 0.3), F, { edges: 40 });
  fin.position.z = FUSE_Z;
  root.add(fin);

  // the starboard engine, a lighter copy of the real one
  const twin = buildEngine({ lite: true });
  twin.root.position.z = 2 * FUSE_Z;
  root.add(twin.root);

  const fams = [F, D];
  return {
    root, twin,
    setOpacity(a) { fams.forEach((f) => f.setOpacity(a)); root.visible = a > 0.01; },
  };
}
