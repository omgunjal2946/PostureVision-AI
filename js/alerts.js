/**
 * alerts.js - duration-based alert timer.
 *
 * Rules (from the project specification):
 *   - timer starts the moment posture becomes INCORRECT
 *   - brief movements never alert (the user-selected delay must elapse)
 *   - returning to acceptable posture OR losing tracking resets the timer
 *   - after an alert, repeats only after a cool-down (>= minRepeatSec) - never rapid beeping
 * The clock is passed in, which makes the timer fully unit-testable.
 */
import { CONFIG } from './config.js';

export class AlertManager {
  constructor({ onAlert, delaySec = CONFIG.ALERT.defaultDelaySec }) {
    this.onAlert = onAlert;
    this.delaySec = delaySec;
    this.alertCount = 0;
    this.reset();
  }
  setDelay(sec) {
    this.delaySec = Math.min(CONFIG.ALERT.maxDelaySec, Math.max(CONFIG.ALERT.minDelaySec, Number(sec) || CONFIG.ALERT.defaultDelaySec));
  }
  reset() { this.badSince = null; this.lastAlertAt = null; this.alerting = false; }
  resetAll() { this.reset(); this.alertCount = 0; }

  /** @returns {{state:'IDLE'|'COUNTDOWN'|'ALERT', elapsedMs, remainingMs, justFired}} */
  update(isBad, trackingOk, nowMs) {
    if (!isBad || !trackingOk) {
      this.reset();
      return { state: 'IDLE', elapsedMs: 0, remainingMs: this.delaySec * 1000, justFired: false };
    }
    if (this.badSince === null) this.badSince = nowMs;
    const elapsedMs = nowMs - this.badSince;
    const delayMs = this.delaySec * 1000;
    let justFired = false;
    if (elapsedMs >= delayMs) {
      const cooldownMs = Math.max(delayMs, CONFIG.ALERT.minRepeatSec * 1000);
      if (this.lastAlertAt === null || nowMs - this.lastAlertAt >= cooldownMs) {
        this.lastAlertAt = nowMs; this.alertCount += 1; this.alerting = true; justFired = true;
        try { this.onAlert?.(); } catch (e) { console.error('Alert callback failed', e); }
      }
      return { state: 'ALERT', elapsedMs, remainingMs: 0, justFired };
    }
    return { state: 'COUNTDOWN', elapsedMs, remainingMs: delayMs - elapsedMs, justFired };
  }
}
