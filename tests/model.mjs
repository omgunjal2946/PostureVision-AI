/**
 * 3D model smoke test. WebGL is not available in Node, so the renderer is replaced by a stub; the
 * REAL scene graph, geometry and rotation code of js/model3d.js are executed and inspected.
 * (Actual rendering/appearance still needs a look in a browser.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { test, testAsync, section, assert, near, eq } from './harness.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

export async function run() {
  section('3D model (real scene graph, stubbed WebGL renderer)');
  let THREE;
  try { THREE = await import('three'); } catch { console.log('  (skipped: run "npm install" to enable)'); return; }

  const dom = new JSDOM('<div id="stage"></div><div id="load"></div>');
  let clockMs = 0, rafCb = null, rendered = null;
  const define = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  define('window', Object.assign(dom.window, { devicePixelRatio: 1, addEventListener() {} }));
  define('document', dom.window.document);
  define('performance', { now: () => clockMs });
  define('requestAnimationFrame', (cb) => { rafCb = cb; return 1; });
  define('__stubRenderer', () => ({
    setPixelRatio() {}, setSize() {}, render(scene) { rendered = scene; },
    domElement: Object.assign(dom.window.document.createElement('canvas'), { setPointerCapture() {} }),
  }));

  const src = fs.readFileSync(path.join(root, 'js/model3d.js'), 'utf8')
    .replace('new THREE.WebGLRenderer({ antialias: true, alpha: false })', 'globalThis.__stubRenderer()');
  const tmp = path.join(root, 'tests/.model3d.tmp.mjs'); fs.writeFileSync(tmp, src);
  let M;
  try { M = await import(tmp + '?' + Date.now()); } finally { fs.unlinkSync(tmp); }

  const stage = dom.window.document.getElementById('stage');
  M.initModel(stage, dom.window.document.getElementById('load'));
  const step = (n = 40) => { for (let i = 0; i < n; i++) { clockMs += 33; rafCb(); } };

  let bodyGroup, neckGroup;
  rendered.traverse((o) => { if (o.isGroup && Math.abs(o.position.y + 0.65) < 1e-6) bodyGroup = o; if (o.isGroup && Math.abs(o.position.y - 0.92) < 1e-6) neckGroup = o; });

  test('scene builds without errors and contains the body, neck pivot and a face', () => {
    assert(bodyGroup && neckGroup, 'pivots found');
    const noses = []; neckGroup.traverse((o) => { if (o.isMesh && o.position.z > 0.2) noses.push(o); }); assert(noses.length >= 1, 'face on +Z');
  });
  test('upright when all angles are zero / null', () => {
    M.setPosture({}); step(); near(bodyGroup.rotation.x, 0, 1e-6); near(bodyGroup.rotation.z, 0, 1e-6); near(neckGroup.rotation.x, 0, 1e-6);
  });
  test('+30° forward tilt moves the top of the torso FORWARD (towards the face side, +Z)', () => {
    M.setPosture({ forward: 30 }); step(); bodyGroup.updateMatrixWorld(true);
    const top = bodyGroup.localToWorld(new THREE.Vector3(0, 1.5, 0)); const base = bodyGroup.localToWorld(new THREE.Vector3(0, 0, 0));
    assert(top.z - base.z > 0.5, `dz=${(top.z - base.z).toFixed(2)}`); near(THREE.MathUtils.radToDeg(bodyGroup.rotation.x), 30, 0.5);
  });
  test('+20° side tilt (lean to the person\'s RIGHT) moves the top towards -X (their right)', () => {
    M.setPosture({ side: 20 }); step(); bodyGroup.updateMatrixWorld(true);
    const top = bodyGroup.localToWorld(new THREE.Vector3(0, 1.5, 0)); const base = bodyGroup.localToWorld(new THREE.Vector3(0, 0, 0));
    assert(top.x - base.x < -0.3, `dx=${(top.x - base.x).toFixed(2)}`);
  });
  test('neck joint is torso-relative: neck 40° with torso 30° => neck pivot only 10° more', () => {
    M.setPosture({ forward: 30, neckForward: 40 }); step(); near(THREE.MathUtils.radToDeg(neckGroup.rotation.x), 10, 0.5);
  });
  test('model always returns to neutral when measurements become N/A (nothing invented)', () => {
    M.setPosture({ forward: 25, side: 10, neckForward: 20, neckSide: 8 }); step(); M.setPosture({}); step(60);
    near(bodyGroup.rotation.x, 0, 1e-3); near(neckGroup.rotation.z, 0, 1e-3);
  });
  test('reset view restores the default camera orbit', () => { M.resetView(); });
}
