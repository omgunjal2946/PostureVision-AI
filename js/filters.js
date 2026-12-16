/**
 * filters.js - One-Euro filter.
 *
 * A fixed moving average must trade jitter against lag. The One-Euro filter changes its cut-off
 * with the speed of the signal: nearly still -> strong smoothing (no jitter); moving quickly ->
 * little smoothing (no delay). That is exactly the "responsive but not shaky" behaviour needed.
 */
import { CONFIG } from './config.js';

const alphaFor = (cutoffHz, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoffHz) / dt);

export class OneEuroFilter {
  constructor({ minCutoff, beta, dCutoff } = CONFIG.FILTER) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.reset();
  }
  reset() { this.t = null; this.x = null; this.dx = 0; }
  filter(value, tSec) {
    if (this.t === null) { this.t = tSec; this.x = value; return value; }
    const dt = Math.max(1e-3, tSec - this.t);
    this.t = tSec;
    const rawSpeed = (value - this.x) / dt;
    this.dx += alphaFor(this.dCutoff, dt) * (rawSpeed - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alphaFor(cutoff, dt) * (value - this.x);
    return this.x;
  }
}

/** One filter per measurement id; a filter is reset whenever its measurement is unavailable. */
export class MeasurementFilter {
  constructor() { this.filters = new Map(); }
  reset() { this.filters.forEach((f) => f.reset()); }
  apply(all, tSec) {
    const out = {};
    for (const [id, m] of Object.entries(all)) {
      let f = this.filters.get(id);
      if (!f) { f = new OneEuroFilter(); this.filters.set(id, f); }
      if (m.value === null) { f.reset(); out[id] = m; continue; }
      out[id] = { ...m, raw: m.value, value: f.filter(m.value, tSec) };
    }
    return out;
  }
}
