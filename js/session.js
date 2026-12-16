/**
 * session.js - session statistics built ONLY from real tracking data.
 *
 * tick(now, kind) is called once per processed frame. `kind` is one of
 *   GOOD | WARNING | INCORRECT  -> valid, classified posture (counts towards posture %)
 *   LOST                        -> tracking unavailable (counted separately, never as posture)
 *   UNCALIBRATED                -> valid tracking but no reference yet (not classified)
 *   HOLD                        -> short tracking dropout inside the grace period (not counted)
 * Time between frames is capped, so a frozen/hidden tab cannot inflate any number.
 */
const MAX_DT_MS = 250;

export class SessionStats {
  constructor() { this.reset(); }
  reset() {
    this.monitoringMs = 0; this.goodMs = 0; this.warningMs = 0; this.badMs = 0;
    this.lostMs = 0; this.uncalibratedMs = 0; this.alerts = 0; this.lastT = null;
  }
  pause() { this.lastT = null; }
  addAlert() { this.alerts += 1; }
  tick(nowMs, kind) {
    if (this.lastT === null) { this.lastT = nowMs; return; }
    const dt = Math.min(MAX_DT_MS, Math.max(0, nowMs - this.lastT));
    this.lastT = nowMs;
    this.monitoringMs += dt;
    if (kind === 'GOOD') this.goodMs += dt;
    else if (kind === 'WARNING') this.warningMs += dt;
    else if (kind === 'INCORRECT') this.badMs += dt;
    else if (kind === 'LOST') this.lostMs += dt;
    else if (kind === 'UNCALIBRATED') this.uncalibratedMs += dt;
  }
  snapshot() {
    const acceptableMs = this.goodMs + this.warningMs; // "acceptable" = not INCORRECT
    const classified = acceptableMs + this.badMs;
    return {
      monitoringMs: this.monitoringMs, acceptableMs, goodMs: this.goodMs, warningMs: this.warningMs, badMs: this.badMs, lostMs: this.lostMs, uncalibratedMs: this.uncalibratedMs,
      alerts: this.alerts,
      percent: classified > 0 ? (acceptableMs / classified) * 100 : null, // null => "no data yet"
    };
  }
}
