/**
 * calibration.js - personal reference posture.
 *
 * Instead of saving ONE possibly bad frame, ~30 valid frames are collected, each measurement is
 * reduced to its MEDIAN, and the reference is REJECTED if the person moved (large spread) or if
 * too few measurements were reliable. Nothing is saved from frames where tracking was invalid.
 */
import { CONFIG } from './config.js';

export const METRIC_IDS = ['forward', 'side', 'sideShoulder', 'neckForward', 'neckSide'];

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const std = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };

export class Calibrator {
  constructor(cfg = CONFIG.CALIB) { this.cfg = cfg; this.active = false; }

  start(nowMs) {
    this.active = true; this.startedAt = nowMs; this.frames = 0; this.yaws = [];
    this.samples = Object.fromEntries(METRIC_IDS.map((id) => [id, []]));
  }
  cancel() { this.active = false; }

  /**
   * Feed ONE valid frame (raw, unfiltered values). Returns
   * {state:'collecting'|'done'|'failed'|'idle', progress, reference?, error?}
   */
  push(all, yawDeg, nowMs) {
    if (!this.active) return { state: 'idle', progress: 0 };
    this.frames += 1; this.yaws.push(yawDeg);
    for (const id of METRIC_IDS) {
      const m = all[id];
      if (m && m.value !== null && m.conf >= CONFIG.CONF.show) this.samples[id].push(m.raw ?? m.value);
    }
    if (this.frames >= this.cfg.frames) return this._finish();
    return this.tick(nowMs);
  }

  /** Call every frame (even invalid ones) so the time-out works. */
  tick(nowMs) {
    if (!this.active) return { state: 'idle', progress: 0 };
    if (nowMs - this.startedAt > this.cfg.maxDurationMs) {
      this.active = false;
      return { state: 'failed', progress: this.frames / this.cfg.frames, error: 'Could not collect enough clear frames. Make sure your head and shoulders stay in view, then try again.' };
    }
    return { state: 'collecting', progress: this.frames / this.cfg.frames };
  }

  _finish() {
    this.active = false;
    const need = Math.ceil(this.cfg.frames * 0.8);
    const values = {};
    for (const id of METRIC_IDS) {
      const s = this.samples[id];
      if (s.length >= need) {
        if (std(s) > this.cfg.maxStdDeg) {
          return { state: 'failed', progress: 1, error: `You moved too much during calibration (${id} varied by ${std(s).toFixed(1)}°). Sit still and try again.` };
        }
        values[id] = median(s);
      } else values[id] = null;
    }
    const torso = values.side !== null || values.sideShoulder !== null;
    const available = [values.forward, torso ? 1 : null, values.neckForward, values.neckSide].filter((v) => v !== null).length;
    if (available < 2) {
      return { state: 'failed', progress: 1, error: 'Too few body parts were reliably visible. Show your head and shoulders clearly (good light, camera at face height) and try again.' };
    }
    return { state: 'done', progress: 1, reference: { values, yawDeg: median(this.yaws), savedAt: Date.now() } };
  }
}

/** localStorage persistence with an in-memory fallback (private mode / blocked storage). */
export class ReferenceStore {
  constructor(storage, key = CONFIG.CALIB.storageKey) {
    if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
    this.storage = storage; this.key = key; this.memory = null;
  }
  load() {
    try {
      const raw = this.storage?.getItem(this.key);
      if (raw) { const ref = JSON.parse(raw); if (ref?.values) return ref; }
    } catch { /* ignore */ }
    return this.memory;
  }
  save(ref) { this.memory = ref; try { this.storage?.setItem(this.key, JSON.stringify(ref)); } catch { /* ignore */ } }
  clear() { this.memory = null; try { this.storage?.removeItem(this.key); } catch { /* ignore */ } }
}
