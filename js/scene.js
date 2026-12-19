// The 3D scene both the page and the video use: lights, the engine, the aircraft.
import { THREE, setOutlinePx } from './look.js';
import { buildEngine } from './engine.js';
import { buildPlane } from './plane.js';

export function createScene() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a96aa, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-4, 8, 6);
  scene.add(sun);
  const engine = buildEngine();
  const plane = buildPlane();
  scene.add(engine.root, plane.root);
  return { scene, camera, engine, plane };
}

/** One frame of 3D state from the engine numbers and the director. */
export function poseScene(S, eng, dir, { dpr = 1, outlinePx = 0.0022 } = {}) {
  setOutlinePx(outlinePx);
  const o = dir.engineOpts();
  S.engine.pose(eng, { ...o, dpr });
  const a = dir.D.planeA;
  S.plane.setOpacity(a);
  S.plane.twin.root.visible = a > 0.4;
  if (a > 0.4) S.plane.twin.pose(eng, { cut: 0, casingOff: 0, explode: 0, xray: 0, pylon: 1, flow: 0 });
}
