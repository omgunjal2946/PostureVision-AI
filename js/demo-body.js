/**
 * DEMO-ONLY helper. Builds a synthetic 33-landmark skeleton with KNOWN angles so the measurement
 * engine can be verified. Used exclusively by the labelled simulator.
 *
 * Person axes in MediaPipe world coords (x right, y down, z away from camera):
 *   yaw psi (0 = facing camera):  r = ( cos psi, 0, -sin psi )   up = (0,-1,0)   f = r x up
 */
const d2r = (d) => (d * Math.PI) / 180;
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });

export function makeBody({
  yaw = 0, forward = 0, side = 0, neckForward = 0, neckRoll = 0, shoulderRoll = 0,
  hipsVisible = true, earVis = [0.99, 0.99], vis = 0.99,
} = {}) {
  const r = { x: Math.cos(d2r(yaw)), y: 0, z: -Math.sin(d2r(yaw)) };
  const u = { x: 0, y: -1, z: 0 };
  const f = { x: -Math.sin(d2r(yaw)), y: 0, z: -Math.cos(d2r(yaw)) };

  // torso vector with exact forward / side angles
  let t = add(add(mul(f, Math.tan(d2r(forward))), mul(r, -Math.tan(d2r(side)))), u);
  const len = Math.hypot(t.x, t.y, t.z); t = mul(t, 0.5 / len);

  const hipMid = { x: 0, y: 0, z: 0 };
  const sMid = add(hipMid, t);
  const sAxis = add(mul(r, Math.cos(d2r(shoulderRoll))), mul(u, Math.sin(d2r(shoulderRoll))));
  const L = add(sMid, mul(sAxis, 0.19)), R = add(sMid, mul(sAxis, -0.19));

  // head: shoulder-centre -> ear-centre vector with the requested forward angle
  let h = add(mul(f, Math.tan(d2r(neckForward))), u);
  h = mul(h, 0.22 / Math.hypot(h.x, h.y, h.z));
  const earMid = add(sMid, h);
  const eAxis = add(mul(r, Math.cos(d2r(neckRoll))), mul(u, Math.sin(d2r(neckRoll))));
  const Le = add(earMid, mul(eAxis, 0.075)), Re = add(earMid, mul(eAxis, -0.075));
  const nose = add(add(earMid, mul(f, 0.1)), { x: 0, y: 0.03, z: 0 });

  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  world[0] = nose; world[7] = Le; world[8] = Re; world[11] = L; world[12] = R;
  world[23] = add(hipMid, mul(r, 0.1)); world[24] = add(hipMid, mul(r, -0.1));

  // Normalised (image) landmarks: only visibility and in-frame position matter for the logic.
  const norm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: vis }));
  const ndc = (p) => ({ x: 0.5 + p.x * 1.0, y: 0.9 + p.y * 0.9 }); // world y is DOWN
  [0, 7, 8, 11, 12, 23, 24].forEach((i) => { Object.assign(norm[i], ndc(world[i])); });
  norm[7].visibility = earVis[0]; norm[8].visibility = earVis[1];
  if (!hipsVisible) { norm[23].y = 1.3; norm[24].y = 1.3; norm[23].visibility = 0.1; norm[24].visibility = 0.1; }
  return { world, norm };
}
