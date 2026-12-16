/**
 * angles.js - the posture measurement engine.
 *
 * WHY 3D "BODY FRAME" INSTEAD OF PIXEL DIFFERENCES
 * ------------------------------------------------
 * A tilt measured from 2D pixels changes meaning when you turn towards/away from the camera.
 * Instead we build an axis system attached to the person from the 3D shoulder line, then
 * measure every angle INSIDE that axis system:
 *
 *   u  = "up"      : world vertical (0,-1,0)  (camera assumed roughly level; any constant
 *                    camera tilt is removed later by the calibration reference)
 *   r  = "left"    : horizontal unit vector from RIGHT shoulder to LEFT shoulder
 *   f  = "forward" : r x u  (the direction the person's chest faces)
 *
 *   Forward tilt  = atan2( t.f , t.u )     t = hip-centre -> shoulder-centre   (+ = leaning forward)
 *   Side tilt     = atan2(-t.r , t.u )                                         (+ = leaning to YOUR right)
 *   Neck forward  = atan2( h.f , h.u )     h = shoulder-centre -> ear-centre    (+ = head forward)
 *   Neck side     = atan2( e.u , e.r )     e = right ear -> left ear (head roll)(+ = tilt to YOUR right)
 *
 * Because f and r come from the person's own shoulders, the same formulas work for front,
 * diagonal and side views.  What changes with the view is how RELIABLE each angle is, so every
 * measurement also gets a confidence (0..1). Unreliable ones are shown as N/A - never as 0.
 *
 * Coordinates are MediaPipe world coordinates: x right, y DOWN, z depth (smaller = nearer).
 */
import { CONFIG } from './config.js';
import { vec, clamp01, radToDeg } from './landmarks.js';
import { LM } from './landmarks.js';

const { sub, add, scale, dot, cross, norm, mid } = vec;
const UP = { x: 0, y: -1, z: 0 };

/** Build the person-attached axes from the 3D shoulder line. Returns null if degenerate. */
export function bodyFrame(world) {
  if (!world || world.length < 33) return null;
  const L = world[LM.L_SHOULDER], R = world[LM.R_SHOULDER];
  const across = sub(L, R);
  const horiz = { x: across.x, y: 0, z: across.z };
  const len = norm(horiz);
  if (len < 0.05) return null; // shoulders (almost) on top of each other in x/z: cannot orient
  const r = scale(horiz, 1 / len);
  const f = cross(r, UP);
  return { r, u: UP, f, across };
}

/** Combine confidence factors; remember which factor limited the result (shown in the UI). */
function combine(parts) {
  let conf = 1, worst = 1, label = '';
  for (const [factor, text] of parts) {
    const c = clamp01(factor);
    conf *= c;
    if (c < worst) { worst = c; label = text; }
  }
  return { conf, reason: worst < 0.85 ? label : '' };
}

function metric(id, value, parts) {
  if (value === null || !Number.isFinite(value)) {
    return { id, value: null, conf: 0, reason: parts?.[0]?.[1] || 'Tracking required' };
  }
  const { conf, reason } = combine(parts);
  return { id, value, conf, reason };
}
const unavailable = (id, reason) => ({ id, value: null, conf: 0, reason });

/**
 * @param world  MediaPipe world landmarks (33)
 * @param vis    result of assessVisibility()
 * @param frame  result of bodyFrame()
 * @param yawDeg smoothed camera/body yaw 0=facing camera, 90=profile
 */
export function computeMeasurements(world, vis, frame, yawDeg) {
  if (!frame || !vis.shouldersOk) return { ok: false, reason: 'SHOULDERS' };
  const { r, u, f, across } = frame;
  const sinY = Math.sin((yawDeg * Math.PI) / 180);
  const cosY = Math.cos((yawDeg * Math.PI) / 180);
  const L = world[LM.L_SHOULDER], R = world[LM.R_SHOULDER];
  const sMid = mid(L, R);
  const shoulderVis = Math.min(vis.lShoulder, vis.rShoulder);

  // Depth-type angles (forward) are weak when you face the camera; side-type angles are weak
  // in profile. These factors encode that physical limit of a single camera.
  const depthFactor = 0.55 + 0.45 * sinY;
  const lateralFactor = cosY;
  // Hips outside the picture are only guessed by the model. 0.45 keeps the torso FORWARD angle
  // below the N/A cut-off when face-on (0.55 x 0.45 < 0.25) but usable in profile (1.0 x 0.45).
  const hipFactor = vis.hipsOk ? 1 : 0.45;
  const hipVis = vis.hipsOk ? Math.min(vis.lHip, vis.rHip) : 1;

  const all = {};

  // ---- TORSO (needs hip centre) ------------------------------------------------
  const hMid = mid(world[LM.L_HIP], world[LM.R_HIP]);
  const t = sub(sMid, hMid);
  const tUp = dot(t, u);
  if (tUp > 0.05) {
    const torsoParts = [[shoulderVis, 'Shoulders poorly visible'], [hipVis, 'Hips poorly visible'], [hipFactor, 'Hips not in view']];
    all.forward = metric('forward', radToDeg(Math.atan2(dot(t, f), tUp)) * CONFIG.SIGN.forward,
      [...torsoParts, [depthFactor, 'Depth-estimated in front view']]);
    all.side = metric('side', radToDeg(Math.atan2(-dot(t, r), tUp)) * CONFIG.SIGN.side,
      [...torsoParts, [lateralFactor, 'Needs a front-facing view']]);
  } else {
    all.forward = unavailable('forward', 'Torso geometry invalid');
    all.side = unavailable('side', 'Torso geometry invalid');
  }

  // ---- SHOULDER-LINE tilt: side-tilt fallback when hips are not visible -----------------
  all.sideShoulder = metric('sideShoulder',
    radToDeg(Math.atan2(dot(across, u), dot(across, r))) * CONFIG.SIGN.side,
    [[shoulderVis, 'Shoulders poorly visible'], [lateralFactor, 'Needs a front-facing view']]);

  // ---- NECK / HEAD -----------------------------------------------------------------------
  const Le = world[LM.L_EAR], Re = world[LM.R_EAR];
  let head = null, headVis = 0;
  if (vis.earsBoth) {
    head = mid(Le, Re); headVis = Math.min(vis.lEar, vis.rEar);
  } else if (vis.lEar >= CONFIG.VIS.ear) {
    // Profile: only the near ear is seen. Shift it to the head centre by half a head width.
    head = sub(Le, scale(r, CONFIG.HEAD_HALF_WIDTH_M)); headVis = vis.lEar * 0.9;
  } else if (vis.rEar >= CONFIG.VIS.ear) {
    head = add(Re, scale(r, CONFIG.HEAD_HALF_WIDTH_M)); headVis = vis.rEar * 0.9;
  }

  if (head) {
    const h = sub(head, sMid);
    const hUp = dot(h, u);
    if (hUp > 0.02) {
      all.neckForward = metric('neckForward', radToDeg(Math.atan2(dot(h, f), hUp)) * CONFIG.SIGN.neckForward,
        [[Math.min(headVis, shoulderVis), 'Ear/shoulder poorly visible'], [depthFactor, 'Depth-estimated in front view']]);
    } else {
      all.neckForward = unavailable('neckForward', 'Head geometry invalid');
    }
  } else {
    all.neckForward = unavailable('neckForward', 'Ear not visible');
  }

  if (vis.earsBoth) {
    const e = sub(Le, Re);
    all.neckSide = metric('neckSide', radToDeg(Math.atan2(dot(e, u), dot(e, r))) * CONFIG.SIGN.neckSide,
      [[Math.min(vis.lEar, vis.rEar), 'Ears poorly visible'], [lateralFactor, 'Needs a front-facing view']]);
  } else {
    all.neckSide = unavailable('neckSide', 'Needs both ears visible');
  }

  return { ok: true, yawDeg, hipsVisible: vis.hipsOk, all };
}

/** The 4 dashboard readings. Side tilt uses the hips when visible, else the shoulder line. */
export const DISPLAY_KEYS = ['forward', 'side', 'neckForward', 'neckSide'];

export function selectDisplayed(all, hipsVisible) {
  return {
    forward: all.forward,
    side: hipsVisible ? all.side : all.sideShoulder,
    neckForward: all.neckForward,
    neckSide: all.neckSide,
  };
}
