/**
 * audio.js - Web Audio beeps that work in real browsers.
 *
 * Browsers keep an AudioContext "suspended" until the page had a user gesture, and
 * a context created later (e.g. after a slow model download) may never start. So:
 *   1. unlock() is called synchronously inside click handlers (Start Camera, Test Beep) and
 *      on the very first pointer/key event anywhere on the page;
 *   2. playAlert() always awaits resume() and reports honestly whether sound can play;
 *   3. nothing depends on audio files - the tones are synthesised with oscillators.
 */
export class AudioManager {
  constructor(win = globalThis.window) {
    this.win = win;
    this.ctx = null;
    this.master = null;
    this.lastError = null;
    this.onStateChange = null;
  }

  get Ctor() { return this.win?.AudioContext || this.win?.webkitAudioContext || null; }
  get supported() { return !!this.Ctor; }
  get state() { return this.ctx ? this.ctx.state : (this.supported ? 'not-started' : 'unsupported'); }

  /** Attach one-time listeners so the first user gesture anywhere unlocks audio. */
  installAutoUnlock(doc = this.win?.document) {
    if (!doc) return;
    const handler = () => { this.unlock(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => doc.addEventListener(ev, handler, { capture: true, once: true }));
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden && this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {}); });
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const Ctor = this.Ctor;
    if (!Ctor) throw new Error('This browser does not support the Web Audio API.');
    this.ctx = new Ctor();
    // Master chain: gain -> compressor (prevents clipping) -> speakers
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    this.ctx.onstatechange = () => this.onStateChange?.(this.ctx.state);
    return this.ctx;
  }

  /** Create/resume the context. Must be called from a user gesture the first time. */
  async unlock() {
    try {
      const ctx = this._ensureContext();
      if (ctx.state === 'suspended') await ctx.resume();
      // Play one silent sample: required by some Safari/iOS versions to fully unlock output.
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start(0);
      this.lastError = null;
    } catch (e) {
      this.lastError = e; console.warn('Audio unlock failed:', e);
    }
    this.onStateChange?.(this.state);
    return this.state === 'running';
  }

  /**
   * Play the 3-tone alert (rising, then falling). Returns {ok, state, error}.
   * ok=false means the browser refused to play (usually: no user gesture yet).
   */
  async playAlert() {
    try {
      const ctx = this._ensureContext();
      if (ctx.state !== 'running') {
        await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))]);
      }
      if (ctx.state !== 'running') {
        const error = new Error('Audio is blocked by the browser. Click "Test Beep" once to enable sound.');
        this.lastError = error; this.onStateChange?.(ctx.state);
        return { ok: false, state: ctx.state, error };
      }
      const t0 = ctx.currentTime + 0.03;
      // [frequency Hz, start s, duration s] - clearly audible rising/falling pattern
      const notes = [[784, 0.00, 0.16], [1047, 0.20, 0.16], [1319, 0.40, 0.16], [1047, 0.60, 0.16], [1319, 0.80, 0.30]];
      for (const [freq, start, dur] of notes) this._tone(ctx, freq, t0 + start, dur);
      this.lastError = null;
      return { ok: true, state: ctx.state };
    } catch (error) {
      this.lastError = error; console.warn('Audio alert failed:', error);
      return { ok: false, state: this.state, error };
    }
  }

  testBeep() { return this.playAlert(); }

  _tone(ctx, freq, start, dur) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';                       // bright, easy to hear over room noise
    osc.frequency.setValueAtTime(freq, start);
    // Short attack/release envelope avoids clicks.
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.35, start + 0.01);
    gain.gain.setValueAtTime(0.35, start + Math.max(0.011, dur - 0.03));
    gain.gain.linearRampToValueAtTime(0, start + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(start); osc.stop(start + dur + 0.02);
  }
}
