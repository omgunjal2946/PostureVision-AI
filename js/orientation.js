/**
 * orientation.js - automatic FRONT / DIAGONAL / SIDE estimate (information only).
 *
 * Yaw = how far the shoulder line is turned away from the camera plane:
 *   0 deg  -> shoulders side by side in the image (facing the camera)
 *   90 deg -> one shoulder behind the other (profile)
 * Two cues are blended: (1) 3D shoulder line, (2) difference of left/right ear visibility
 * (in profile the far ear is hidden). The result is smoothed in time and the label only changes
 * with hysteresis + dwell time, so it never flickers.
 */
import { CONFIG } from './config.js';
import { radToDeg, clamp01 } from './landmarks.js';

export function rawYawDeg(frame, vis) {
  const shoulderYaw = radToDeg(Math.atan2(Math.abs(frame.across.z), Math.abs(frame.across.x)));
  const earDiff = Math.abs(vis.lEar - vis.rEar);
  const earYaw = 90 * clamp01((earDiff - 0.1) / 0.6);
  // The shoulder line is the primary cue. The ear cue may only RAISE the estimate (one ear
  // hidden => profile); equal ear visibility carries no information and must not lower it.
  return earYaw > shoulderYaw ? 0.5 * (shoulderYaw + earYaw) : shoulderYaw;
}

export class OrientationTracker {
  constructor(cfg = CONFIG.ORIENT) {
    this.cfg = cfg;
    this.reset();
  }
  reset() {
    this.yaw = null; this.label = null; this.lastT = null;
    this.candidate = null; this.candidateSince = 0;
  }
  _classify(yaw, current) {
    const c = this.cfg;
    const frontLimit = current === 'FRONT' ? c.frontMaxDeg + c.hysteresisDeg : c.frontMaxDeg - c.hysteresisDeg;
    const sideLimit = current === 'SIDE' ? c.sideMinDeg - c.hysteresisDeg : c.sideMinDeg + c.hysteresisDeg;
    if (yaw < frontLimit) return 'FRONT';
    if (yaw > sideLimit) return 'SIDE';
    return 'DIAGONAL';
  }
  update(rawYaw, tMs) {
    if (this.yaw === null) {
      this.yaw = rawYaw; this.lastT = tMs;
      this.label = this._classify(rawYaw, null);
      return { yaw: this.yaw, label: this.label };
    }
    const dt = Math.max(0, tMs - this.lastT); this.lastT = tMs;
    const alpha = 1 - Math.exp(-dt / this.cfg.tauMs);
    this.yaw += alpha * (rawYaw - this.yaw);

    const wanted = this._classify(this.yaw, this.label);
    if (wanted === this.label) {
      this.candidate = null;
    } else if (wanted !== this.candidate) {
      this.candidate = wanted; this.candidateSince = tMs;      // start dwell timer
    } else if (tMs - this.candidateSince >= this.cfg.dwellMs) {
      this.label = wanted; this.candidate = null;               // stable long enough
    }
    return { yaw: this.yaw, label: this.label };
  }
}
