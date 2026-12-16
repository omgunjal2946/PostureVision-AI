/**
 * Camera framing is separate from posture classification. All checks use the
 * image coordinates and visibility of head/shoulder landmarks already estimated
 * by MediaPipe. No face images, real-world distance, or camera angle are inferred.
 */
import { LM, effectiveVisibility } from './landmarks.js';
import { CONFIG } from './config.js';

export const FRAME_MARGIN = {x: 0.07, top: 0.12, bottom: 0.90};

const instructions = {
  OFF: ['idle', 'Camera positioning guide', 'Set the camera near face height, facing your desk. Start the camera to check your framing.'],
  CHECKING: ['idle', 'Checking camera framing', 'Look ahead with your head and both shoulders visible.'],
  LOADING: ['idle', 'Preparing camera guide', 'Wait for the pose model to finish loading.'],
  PAUSED: ['idle', 'Framing check paused', 'Return to the monitor and wait for fresh camera frames.'],
  NO_PERSON: ['watch', 'No person detected', 'Sit in front of the camera. Make sure your face is well lit and the lens is clear.'],
  SHOULDERS: ['watch', 'Both shoulders needed', 'Move into the middle of the frame or sit a little farther back so both shoulders are visible.'],
  HEAD: ['watch', 'Head not clearly visible', 'Look toward the camera, uncover your face, and adjust the camera so your head is fully in view.'],
  HIGH: ['watch', 'Head near the top edge', 'Aim the camera slightly higher or move back to leave space above your head.'],
  LOW: ['watch', 'Shoulders near the bottom edge', 'Aim the camera slightly lower or move back to fit your head and shoulders together.'],
  TIGHT: ['watch', 'Framing too tight', 'Move back a little so both shoulders have space on either side.'],
  CENTER: ['watch', 'Move toward the center', 'Shift yourself or the camera until your shoulders are centered in the preview.'],
  SMALL: ['watch', 'Upper body appears small', 'Move the camera a little closer or sit closer while keeping your head and shoulders fully visible.'],
  READY: ['good', 'Framing looks good', 'Head and shoulders are visible and centered. Keep the camera fixed while you save your reference posture.'],
  UNAVAILABLE: ['idle', 'Framing unavailable', 'Check camera permission and model loading, then start the camera again.'],
};

export function framingState(code, checks = {}) {
  const [tone, title, detail] = instructions[code] || instructions.CHECKING;
  return {code, tone, title, detail, head: checks.head ?? null, shoulders: checks.shoulders ?? null, centered: checks.centered ?? null};
}

function visible(point, threshold) {
  return !!point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
    point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 &&
    effectiveVisibility(point) >= threshold;
}

/**
 * Provides a qualitative framing recommendation, not a test of sitting posture.
 * A diagonal view or a single visible ear is acceptable if the head is visible.
 * Hips, legs, and torso depth are deliberately not used.
 */
export function assessFraming(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 13) return framingState('NO_PERSON');
  const shoulders = [landmarks[LM.L_SHOULDER], landmarks[LM.R_SHOULDER]];
  const shouldersOk = shoulders.every(p => visible(p, CONFIG.VIS.shoulder));
  const ears = [landmarks[LM.L_EAR], landmarks[LM.R_EAR]].filter(p => visible(p, CONFIG.VIS.ear));
  const nose = landmarks[LM.NOSE];
  const noseOk = visible(nose, CONFIG.VIS.nose);
  const headOk = ears.length >= 1 && (noseOk || ears.length === 2);
  const head = [...ears, ...(noseOk ? [nose] : [])];
  const center = shouldersOk ? (shoulders[0].x + shoulders[1].x) / 2 : null;
  const centered = center == null ? null : Math.abs(center - .5) <= .17;
  const checks = {head: headOk, shoulders: shouldersOk, centered};
  if (!shouldersOk) return framingState('SHOULDERS', checks);
  if (!headOk) return framingState('HEAD', checks);
  const headTop = Math.min(...head.map(p => p.y));
  const shoulderBottom = Math.max(...shoulders.map(p => p.y));
  const shoulderWidth = Math.abs(shoulders[0].x - shoulders[1].x);
  const shoulderLeft = Math.min(...shoulders.map(p => p.x));
  const shoulderRight = Math.max(...shoulders.map(p => p.x));
  if (headTop < FRAME_MARGIN.top) return framingState('HIGH', checks);
  if (shoulderBottom > FRAME_MARGIN.bottom) return framingState('LOW', checks);
  if (shoulderLeft < FRAME_MARGIN.x || shoulderRight > 1-FRAME_MARGIN.x || shoulderWidth > .8) return framingState('TIGHT', checks);
  if (!centered) return framingState('CENTER', checks);
  const headCenterY = head.reduce((sum,p)=>sum+p.y,0)/head.length;
  const shoulderCenterY = (shoulders[0].y+shoulders[1].y)/2;
  // Use vertical spread as well as shoulder width so a profile view is not
  // mistaken for a small subject just because shoulder span is foreshortened.
  if (shoulderWidth < .23 && shoulderCenterY-headCenterY < .10) return framingState('SMALL', checks);
  return framingState('READY', checks);
}

/** Debounce guide changes to avoid flashing on one noisy landmark frame. */
export class FramingTracker {
  constructor(dwellMs=350) { this.dwellMs=dwellMs; this.reset(); }
  reset(code='CHECKING') { this.current=framingState(code); this.pending=null; this.since=null; return this.current; }
  update(landmarks, t) {
    const next = assessFraming(landmarks);
    const signature = r => [r.code,r.head,r.shoulders,r.centered].join('|');
    if (signature(next) === signature(this.current)) { this.pending=null; this.since=null; return this.current; }
    if (this.pending == null || signature(this.pending)!==signature(next) || t < this.since) {
      this.pending=next; this.since=t;
    }
    if (t-this.since >= this.dwellMs) {
      this.current=next; this.pending=null; this.since=null;
    }
    return this.current;
  }
}
