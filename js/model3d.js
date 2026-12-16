/**
 * model3d.js - Three.js full-body model driven ONLY by camera measurements.
 *
 * Model axes: the figure FACES +Z (towards the default camera side), up = +Y, the person's RIGHT = -X.
 *   forward tilt  -> rotation.x = +angle   (top of torso moves towards +Z = forward)
 *   side tilt     -> rotation.z = +angle   (top moves towards -X = the person's right)
 * The neck pivot is a child of the torso, so it is given (neck angle - torso angle).
 * A measurement that is N/A (null) leaves its joint at neutral - nothing is invented.
 */
import * as THREE from 'three';

let scene, camera, renderer, stage, bodyGroup, neckGroup, torsoGroup;
let shoulderBlades = [];
let referenceGhost;
let dragState = null;
let viewYaw = 0.75, viewPitch = -0.03;
const DEFAULT_YAW = 0.75, DEFAULT_PITCH = -0.03;
const target = { forward: 0, side: 0, neckForward: 0, neckSide: 0 };
const current = { forward: 0, side: 0, neckForward: 0, neckSide: 0 };
let lastFrame = 0;

function makeTorsoGeometry() {
  // Ring profile: y, half-width, half-depth. Stylised teaching model, not anatomy.
  const rings = [
    [-1.35, 0.34, 0.20], [-1.12, 0.40, 0.22], [-0.82, 0.37, 0.20], [-0.52, 0.31, 0.18], [-0.20, 0.34, 0.19],
    [0.10, 0.43, 0.22], [0.40, 0.53, 0.23], [0.68, 0.58, 0.22], [0.88, 0.49, 0.19], [1.00, 0.29, 0.16],
  ];
  const segments = 48, vertices = [], indices = [];
  for (const [y, rx, rz] of rings) for (let j = 0; j <= segments; j++) {
    const a = (j / segments) * Math.PI * 2; vertices.push(Math.cos(a) * rx, y, Math.sin(a) * rz);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * (segments + 1) + j, b = a + segments + 1; indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

function makeCapsuleBetween(start, end, radius, material, parent) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const dir = new THREE.Vector3().subVectors(b, a); const length = dir.length();
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.01, length - 2 * radius), 5, 10), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh); return mesh;
}

export function initModel(stageEl, loadLabel) {
  stage = stageEl;
  scene = new THREE.Scene(); scene.background = new THREE.Color('#0a1220');
  camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.domElement.setAttribute('aria-label', '3D body model driven by live camera posture measurements. Drag to rotate.');
  stage.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xb9ddff, 0x152238, 2.0));
  const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x4ca8ff, 2.1); rim.position.set(3, 1, -3); scene.add(rim);
  const fill = new THREE.PointLight(0x4ee5c3, 0.9, 8); fill.position.set(0, 1.5, 2.5); scene.add(fill);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.8, 64), new THREE.MeshBasicMaterial({ color: 0x172b40, transparent: true, opacity: 0.65 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -3.22; scene.add(floor);
  const guide = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 4.7, 8), new THREE.MeshBasicMaterial({ color: 0x34516c, transparent: true, opacity: 0.65 }));
  guide.position.set(0, -0.8, 0); scene.add(guide); // vertical reference line

  torsoGroup = new THREE.Group(); scene.add(torsoGroup);
  bodyGroup = new THREE.Group(); bodyGroup.position.y = -0.65; torsoGroup.add(bodyGroup); // waist pivot
  const bodyContent = new THREE.Group(); bodyContent.position.y = 0.65; bodyGroup.add(bodyContent);

  const skin = new THREE.MeshStandardMaterial({ color: 0x79a8c7, roughness: 0.62, metalness: 0.06, side: THREE.DoubleSide });
  const skinLight = new THREE.MeshStandardMaterial({ color: 0x9dc6dc, roughness: 0.56, metalness: 0.04 });
  const spineMat = new THREE.MeshStandardMaterial({ color: 0x7be6cf, emissive: 0x174b49, roughness: 0.35, metalness: 0.1 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x4c83a5, roughness: 0.6, metalness: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2a3d, roughness: 0.7 });

  // Pelvis + legs stay upright while the upper body rotates around the waist.
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.39, 28, 20), skin);
  pelvis.scale.set(1.0, 0.67, 0.72); pelvis.position.set(0, -1.22, 0); torsoGroup.add(pelvis);
  const shorts = new THREE.Mesh(new THREE.SphereGeometry(0.365, 28, 18), accentMat);
  shorts.scale.set(1.0, 0.50, 0.74); shorts.position.set(0, -1.34, 0.005); torsoGroup.add(shorts);
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x26364a, roughness: 0.82 });
  for (const sign of [-1, 1]) {
    makeCapsuleBetween([sign * 0.205, -1.38, 0], [sign * 0.235, -2.22, 0.005], 0.17, skin, torsoGroup);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), skinLight);
    knee.position.set(sign * 0.235, -2.22, 0.012); torsoGroup.add(knee);
    makeCapsuleBetween([sign * 0.235, -2.22, 0.005], [sign * 0.245, -3.02, 0.035], 0.125, skin, torsoGroup);
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 5, 10), shoeMat);
    foot.rotation.x = Math.PI / 2; foot.rotation.z = Math.PI / 2; foot.scale.set(1.0, 1.0, 0.72);
    foot.position.set(sign * 0.245, -3.08, 0.13); torsoGroup.add(foot);
  }

  bodyContent.add(new THREE.Mesh(makeTorsoGeometry(), skin));

  // Head + neck on their own pivot so neck flexion is independent of the torso.
  neckGroup = new THREE.Group(); neckGroup.position.set(0, 0.92, 0); bodyContent.add(neckGroup);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.32, 24), skinLight); neck.position.set(0, 0.18, 0); neckGroup.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 32, 24), skinLight);
  head.scale.set(0.84, 1.12, 0.82); head.position.set(0, 0.56, 0.015); neckGroup.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.MeshStandardMaterial({ color: 0x24354b, roughness: 0.9 }));
  hair.scale.set(0.86, 1.1, 0.83); hair.position.set(0, 0.61, -0.015); neckGroup.add(hair);
  // Face cues (nose + eyes) on the +Z side so the facing direction is unmistakable.
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 12), skin); nose.position.set(0, 0.54, 0.225); neckGroup.add(nose);
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), darkMat); eye.position.set(s * 0.085, 0.62, 0.195); neckGroup.add(eye); }

  // Shoulders and arms.
  const shoulderL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), skinLight);
  shoulderL.scale.set(1.0, 0.86, 0.85); shoulderL.position.set(-0.53, 0.71, 0); bodyContent.add(shoulderL);
  const shoulderR = shoulderL.clone(); shoulderR.position.x = 0.53; bodyContent.add(shoulderR);
  for (const s of [-1, 1]) {
    makeCapsuleBetween([s * 0.61, 0.63, 0], [s * 0.78, -0.06, 0.02], 0.12, skin, bodyContent);
    makeCapsuleBetween([s * 0.78, -0.06, 0.02], [s * 0.86, -0.58, 0.10], 0.095, skinLight, bodyContent);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), skinLight);
    hand.scale.set(0.78, 1.22, 0.72); hand.position.set(s * 0.87, -0.68, 0.11); bodyContent.add(hand);
  }

  // Spine + shoulder-blade markers sit on the BACK surface (-Z).
  for (let i = 0; i < 12; i++) {
    const y = 0.76 - i * 0.17;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(i < 2 ? 0.055 : 0.045, 12, 10), spineMat);
    dot.position.set(0, y, y > 0.45 ? -0.235 : (y < -0.8 ? -0.215 : -0.205)); dot.scale.set(0.9, 1.0, 0.45); bodyContent.add(dot);
  }
  for (const s of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), accentMat);
    blade.scale.set(0.72, 1.18, 0.15); blade.position.set(s * 0.255, 0.43, -0.185); blade.rotation.z = s * -0.24;
    bodyContent.add(blade); shoulderBlades.push(blade);
  }

  // Orbit-style drag, no extra libraries.
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { dragState = { x: e.clientX, y: e.clientY, yaw: viewYaw, pitch: viewPitch }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    viewYaw = dragState.yaw + (e.clientX - dragState.x) * 0.008;
    viewPitch = THREE.MathUtils.clamp(dragState.pitch + (e.clientY - dragState.y) * 0.006, -0.8, 0.8);
    updateCameraOrbit();
  });
  el.addEventListener('pointerup', () => { dragState = null; });
  el.addEventListener('pointercancel', () => { dragState = null; });

  referenceGhost=bodyGroup.clone(true);referenceGhost.position.x=0;referenceGhost.rotation.set(0,0,0);referenceGhost.traverse(o=>{if(o.isMesh)o.material=new THREE.MeshBasicMaterial({color:0x45def5,wireframe:true,transparent:true,opacity:.16,depthWrite:false});});torsoGroup.add(referenceGhost);referenceGhost.visible=true;
  updateCameraOrbit(); resizeRenderer();
  window.addEventListener('resize', resizeRenderer);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (stage.clientWidth && stage.clientHeight) resizeRenderer(); }).observe(stage);
  loadLabel?.classList.add('hidden');
  lastFrame = performance.now(); animate();
}

function updateCameraOrbit() {
  const radius = 8.2, targetY = -0.85;
  camera.position.set(Math.sin(viewYaw) * radius, targetY + Math.sin(viewPitch) * radius * 0.55, Math.cos(viewYaw) * radius);
  camera.lookAt(0, targetY, 0);
}
function resizeRenderer() {
  if (!renderer || !camera) return;
  const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}

/**
 * Feed measured angles (degrees, relative to the user's reference). null => N/A => neutral.
 */
export function setPosture(p) {
  target.forward = p.forward ?? 0;
  target.side = p.side ?? 0;
  // Neck joint is relative to the torso (child pivot), so subtract the torso angle.
  target.neckForward = p.neckForward == null ? 0 : p.neckForward - (p.forward ?? 0);
  target.neckSide = p.neckSide == null ? 0 : p.neckSide - (p.side ?? 0);
}
export function showReference(visible){if(referenceGhost)referenceGhost.visible=visible;}
export function setView(view){viewYaw=view==='front'?0:view==='side'?Math.PI/2:DEFAULT_YAW;viewPitch=DEFAULT_PITCH;if(camera)updateCameraOrbit();}
export function resetView() { viewYaw = DEFAULT_YAW; viewPitch = DEFAULT_PITCH; if (camera) updateCameraOrbit(); }

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now(), dt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
  // Light easing (~70 ms) only to avoid visual snapping; the data itself is already filtered.
  const k = 1 - Math.exp(-dt * 14);
  for (const key of Object.keys(current)) current[key] += (target[key] - current[key]) * k;
  const rad = THREE.MathUtils.degToRad;
  bodyGroup.rotation.order = 'YXZ'; neckGroup.rotation.order = 'YXZ';
  bodyGroup.rotation.x = rad(current.forward);
  bodyGroup.rotation.z = rad(current.side);
  neckGroup.rotation.x = rad(current.neckForward);
  neckGroup.rotation.z = rad(current.neckSide);
  shoulderBlades.forEach((b, i) => { b.position.y = 0.43 + (i === 0 ? -1 : 1) * rad(current.side) * 0.08; });
  renderer.render(scene, camera);
}
