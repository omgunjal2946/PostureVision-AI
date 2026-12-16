/**
 * landmarks.js - landmark indices, tiny 3D vector maths and visibility checks.
 *
 * MediaPipe Pose returns TWO landmark lists for every frame:
 *   landmarks      : x,y in 0..1 image coordinates (+visibility) - good for drawing
 *   worldLandmarks : metres, origin = hip centre, x right, y DOWN, z = depth
 *                    (smaller z = closer to the camera) - used for the angle maths.
 */
import { CONFIG } from './config.js';

export const LM = {
  NOSE: 0, L_EAR: 7, R_EAR: 8,
  L_SHOULDER: 11, R_SHOULDER: 12, L_ELBOW: 13, R_ELBOW: 14, L_WRIST: 15, R_WRIST: 16,
  L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANKLE: 27, R_ANKLE: 28,
};

/** Bones drawn on the webcam overlay. */
export const SKELETON = [
  [LM.L_SHOULDER, LM.R_SHOULDER], [LM.L_SHOULDER, LM.L_ELBOW], [LM.L_ELBOW, LM.L_WRIST],
  [LM.R_SHOULDER, LM.R_ELBOW], [LM.R_ELBOW, LM.R_WRIST],
  [LM.L_SHOULDER, LM.L_HIP], [LM.R_SHOULDER, LM.R_HIP], [LM.L_HIP, LM.R_HIP],
  [LM.L_HIP, LM.L_KNEE], [LM.L_KNEE, LM.L_ANKLE], [LM.R_HIP, LM.R_KNEE], [LM.R_KNEE, LM.R_ANKLE],
  [LM.L_EAR, LM.R_EAR], [LM.NOSE, LM.L_EAR], [LM.NOSE, LM.R_EAR],
];

// ---- minimal vector helpers (plain {x,y,z} objects) -----------------------------
export const vec = {
  of: (p) => ({ x: p.x, y: p.y, z: p.z }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
  scale: (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s }),
  dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }),
  norm: (a) => Math.hypot(a.x, a.y, a.z),
  mid: (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }),
};

export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const radToDeg = (r) => (r * 180) / Math.PI;

/**
 * A landmark that is outside the camera frame is treated as invisible even if the network
 * "guesses" a high visibility for it. This is what stops hidden hips from being trusted.
 */
export function effectiveVisibility(l) {
  if (!l) return 0;
  const inFrame = l.x >= -0.02 && l.x <= 1.02 && l.y >= -0.02 && l.y <= 1.02;
  return inFrame ? (l.visibility ?? 0) : 0;
}

/** Summarise which body parts are trustworthy in the current frame. */
export function assessVisibility(norm) {
  const v = (i) => effectiveVisibility(norm?.[i]);
  const vis = {
    lShoulder: v(LM.L_SHOULDER), rShoulder: v(LM.R_SHOULDER),
    lEar: v(LM.L_EAR), rEar: v(LM.R_EAR),
    lHip: v(LM.L_HIP), rHip: v(LM.R_HIP), nose: v(LM.NOSE),
  };
  vis.shouldersOk = vis.lShoulder >= CONFIG.VIS.shoulder && vis.rShoulder >= CONFIG.VIS.shoulder;
  vis.hipsOk = vis.lHip >= CONFIG.VIS.hip && vis.rHip >= CONFIG.VIS.hip;
  vis.earsBoth = vis.lEar >= CONFIG.VIS.ear && vis.rEar >= CONFIG.VIS.ear;
  vis.earsAny = vis.lEar >= CONFIG.VIS.ear || vis.rEar >= CONFIG.VIS.ear;
  // Tracking confidence shown on the dashboard = mean visibility of the upper-body landmarks.
  vis.trackingConfidence = (vis.lShoulder + vis.rShoulder + vis.lEar + vis.rEar + vis.nose) / 5;
  return vis;
}
