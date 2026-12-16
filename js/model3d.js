/**
 * model3d.js - Three.js upper-body avatar driven ONLY by camera measurements.
 *
 * Model axes: the avatar FACES +Z (towards the default camera side), up = +Y, the person's RIGHT = -X.
 *   forward tilt  -> rotation.x = +angle   (top of torso moves towards +Z = forward)
 *   side tilt     -> rotation.z = +angle   (top moves towards -X = the person's right)
 * The neck pivot is a child of the torso, so it is given (neck angle - torso angle).
 * A measurement that is N/A (null) leaves its joint at neutral - nothing is invented.
 */
import * as THREE from 'three';

let scene, camera, renderer, stage, bodyGroup, neckGroup, torsoGroup;

let referenceGhost;
let dragState = null;
let viewYaw = 0.42, viewPitch = 0.01;
const DEFAULT_YAW = 0.42, DEFAULT_PITCH = 0.01;
const target = { forward: 0, side: 0, neckForward: 0, neckSide: 0 };
const current = { forward: 0, side: 0, neckForward: 0, neckSide: 0 };
let lastFrame = 0;

function makeTorsoGeometry() {
  // Ring profile: y, half-width, half-depth. Stylised teaching model, not anatomy.
  const rings = [
    [-0.55, 0.43, 0.23], [-0.32, 0.42, 0.23], [-0.08, 0.45, 0.24], [0.16, 0.49, 0.25], [0.40, 0.55, 0.24], [0.65, 0.60, 0.23], [0.79, 0.55, 0.21], [0.90, 0.36, 0.17], [0.96, 0.18, 0.13],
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
  scene = new THREE.Scene(); scene.background = new THREE.Color('#edf2f6');
  camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.domElement.setAttribute('aria-label', '3D body model driven by live camera posture measurements. Drag to rotate.');
  stage.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xaebbc6, 2.0));
  const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xe2efff, 1.4); rim.position.set(3, 1, -3); scene.add(rim);
  const fill = new THREE.PointLight(0xfff3e6, 0.8, 8); fill.position.set(0, 1.5, 2.5); scene.add(fill);

  torsoGroup = new THREE.Group(); scene.add(torsoGroup);
  bodyGroup = new THREE.Group(); bodyGroup.position.y = -0.65; torsoGroup.add(bodyGroup); // waist pivot
  const bodyContent = new THREE.Group(); bodyContent.position.y = 0.65; bodyGroup.add(bodyContent);

  const skin = new THREE.MeshStandardMaterial({ color: 0xc58e6e, roughness: 0.82, metalness: 0 });
  const skinLight = new THREE.MeshStandardMaterial({ color: 0xd6a181, roughness: 0.78 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x526f87, roughness: 0.9, side: THREE.DoubleSide });
  const collar = new THREE.MeshStandardMaterial({ color: 0x344e62, roughness: 0.92 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.92 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x4e5048, roughness: 0.7 });
  const whites = new THREE.MeshStandardMaterial({ color: 0xe9e4dc, roughness: 0.78 });
  const lips = new THREE.MeshStandardMaterial({ color: 0xa96756, roughness: 0.85 });

  function ellipsoid(parent, mat, pos, dimensions) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), mat);
    mesh.position.set(...pos); mesh.scale.set(...dimensions); parent.add(mesh); return mesh;
  }
  // A clothed chest/shoulder bust: the laptop camera cannot normally observe the legs.
  bodyContent.add(new THREE.Mesh(makeTorsoGeometry(), shirt));
  for (const sign of [-1, 1]) {
    const sleeve=ellipsoid(bodyContent,shirt,[sign*.53,.53,0],[.21,.33,.23]);
    sleeve.rotation.z=sign*.24;
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.025,64),shirt);
  base.scale.z=.53;base.position.y=-.55;bodyContent.add(base);

  // Neck + face, scaled to the shoulder width of a typical adult bust.
  neckGroup = new THREE.Group(); neckGroup.position.set(0, 0.92, 0); bodyContent.add(neckGroup);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.30,40),skin);
  neck.position.y=.115;neckGroup.add(neck);
  const neckline = new THREE.Mesh(new THREE.TorusGeometry(.16,.024,12,48),collar);
  neckline.rotation.x=Math.PI/2;neckline.scale.set(1,.83,1);neckline.position.set(0,-.005,0);neckGroup.add(neckline);
  // Smooth face with separate jaw, cheek, ear and nose contours.
  ellipsoid(neckGroup,skinLight,[0,.49,.015],[.216,.305,.204]);
  ellipsoid(neckGroup,skinLight,[0,.365,.035],[.162,.19,.173]);
  ellipsoid(neckGroup,skinLight,[0,.295,.08],[.105,.075,.123]);
  for(const sign of [-1,1]){
    ellipsoid(neckGroup,skin,[sign*.216,.46,-.005],[.036,.079,.046]);
    ellipsoid(neckGroup,skinLight,[sign*.103,.424,.144],[.102,.096,.09]);
    ellipsoid(neckGroup,whites,[sign*.085,.533,.192],[.049,.024,.025]);
    ellipsoid(neckGroup,iris,[sign*.085,.533,.214],[.018,.018,.006]);
    const brow=ellipsoid(neckGroup,hairMat,[sign*.084,.581,.188],[.050,.008,.014]);
    brow.rotation.z=sign*.12;
  }
  ellipsoid(neckGroup,skin,[0,.482,.216],[.042,.072,.051]);
  ellipsoid(neckGroup,skinLight,[0,.438,.249],[.045,.033,.039]);
  ellipsoid(neckGroup,lips,[0,.357,.182],[.065,.012,.014]);
  ellipsoid(neckGroup,skinLight,[0,.34,.179],[.056,.011,.013]);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(1,48,28,0,Math.PI*2,0,Math.PI*.57),hairMat);
  hair.scale.set(.222,.275,.205);hair.position.set(0,.595,-.018);neckGroup.add(hair);
  ellipsoid(neckGroup,hairMat,[0,.62,-.111],[.214,.202,.139]);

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

  referenceGhost = new THREE.Group();
  const guideMat = new THREE.LineDashedMaterial({color:0x48998e,dashSize:.075,gapSize:.045,transparent:true,opacity:.65,depthTest:false});
  for(const points of [
    [[0,-.53,0],[0,1.70,0]],
    [[-.65,.70,0],[.65,.70,0]]
  ]){
    const geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));
    const line=new THREE.Line(geometry,guideMat);line.computeLineDistances();line.renderOrder=2;referenceGhost.add(line);
  }
  torsoGroup.add(referenceGhost);referenceGhost.visible=true;
  updateCameraOrbit(); resizeRenderer();
  window.addEventListener('resize', resizeRenderer);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (stage.clientWidth && stage.clientHeight) resizeRenderer(); }).observe(stage);
  loadLabel?.classList.add('hidden');
  lastFrame = performance.now(); animate();
}

function updateCameraOrbit() {
  const radius = 4.75, targetY = 0.57;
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
  renderer.render(scene, camera);
}
