import { test, testAsync, section, assert, near, eq } from './harness.mjs';
import { makeBody } from './synth.mjs';
import { CONFIG } from '../js/config.js';
import { assessVisibility } from '../js/landmarks.js';
import { bodyFrame, computeMeasurements, selectDisplayed } from '../js/angles.js';
import { rawYawDeg, OrientationTracker } from '../js/orientation.js';
import { OneEuroFilter, MeasurementFilter } from '../js/filters.js';
import { PostureClassifier, STATUS } from '../js/classifier.js';
import { AlertManager } from '../js/alerts.js';
import { AudioManager } from '../js/audio.js';
import { Calibrator, ReferenceStore } from '../js/calibration.js';
import { SessionStats } from '../js/session.js';

function measure(opts, yawForConf = opts.yaw ?? 0) {
  const b = makeBody(opts); const vis = assessVisibility(b.norm); const fr = bodyFrame(b.world);
  return { b, vis, fr, m: computeMeasurements(b.world, vis, fr, yawForConf) };
}

export async function run() {
  section('Measurement engine (synthetic skeleton with KNOWN angles)');
  for (const yaw of [0, 20, 45, 60, 90]) {
    test(`torso forward/side & neck forward recovered exactly at yaw ${yaw}°`, () => {
      const { m } = measure({ yaw, forward: 18, side: -9, neckForward: 22, neckRoll: 11, shoulderRoll: -7 });
      near(m.all.forward.value, 18, 0.01, 'forward'); near(m.all.side.value, -9, 0.01, 'side');
      near(m.all.neckForward.value, 22, 0.01, 'neckForward'); near(m.all.sideShoulder.value, -7, 0.01, 'shoulder line');
      near(m.all.neckSide.value, 11, 0.01, 'neckSide');
    });
  }
  test('sign conventions: forward lean +, lean to person\'s right +, head tilt right +', () => {
    const { m } = measure({ forward: 15, side: 10, neckForward: 12, neckRoll: 8 });
    assert(m.all.forward.value > 0 && m.all.side.value > 0 && m.all.neckForward.value > 0 && m.all.neckSide.value > 0);
    const n = measure({ forward: -15, side: -10, neckForward: -12, neckRoll: -8 }).m;
    assert(n.all.forward.value < 0 && n.all.side.value < 0 && n.all.neckForward.value < 0 && n.all.neckSide.value < 0);
  });
  test('upright posture measures ~0 (no phantom offsets)', () => {
    const { m } = measure({});
    for (const k of ['forward', 'side', 'sideShoulder', 'neckForward', 'neckSide']) near(m.all[k].value, 0, 0.01, k);
  });
  test('confidence: side-type angles collapse in profile, depth-type are weaker face-on', () => {
    const front = measure({ yaw: 0 }).m, prof = measure({ yaw: 90 }).m;
    assert(front.all.side.conf > 0.9 && prof.all.side.conf < CONFIG.CONF.show, 'side conf');
    assert(prof.all.neckSide.conf < CONFIG.CONF.show, 'neck side conf in profile');
    assert(front.all.forward.conf < prof.all.forward.conf, 'forward conf front < profile');
  });
  test('hips not visible: torso angles unavailable, shoulder-line side tilt still usable', () => {
    const f = measure({ yaw: 0, hipsVisible: true }).m, h = measure({ yaw: 0, hipsVisible: false }).m;
    assert(h.hipsVisible === false && f.hipsVisible === true);
    assert(h.all.forward.conf < f.all.forward.conf, 'forward conf drops');
    assert(h.all.forward.value === null && h.all.side.value === null, 'hidden hips must not supply torso readings');
    const profile = measure({ yaw: 90, hipsVisible: false }).m;
    assert(profile.all.forward.value === null && profile.all.side.value === null, 'never infer hidden hips even in profile');
    assert(h.all.sideShoulder.conf >= CONFIG.CONF.use, 'shoulder line still usable');
    eq(selectDisplayed(h.all, h.hipsVisible).side.id, 'sideShoulder'); eq(selectDisplayed(f.all, f.hipsVisible).side.id, 'side');
  });
  test('missing ears => neck metrics are NULL (never 0)', () => {
    const { m } = measure({ earVis: [0.05, 0.05] });
    eq(m.all.neckForward.value, null); eq(m.all.neckSide.value, null); eq(m.all.neckForward.conf, 0);
    assert(m.all.neckForward.reason.length > 0, 'has a reason string');
  });
  test('one ear visible (profile): neck forward still measured, neck side N/A', () => {
    const { m } = measure({ yaw: 80, neckForward: 20, earVis: [0.95, 0.05] }, 80);
    near(m.all.neckForward.value, 20, 1.5, 'single-ear neckForward');
    eq(m.all.neckSide.value, null);
  });
  test('shoulders not visible => measurement refuses (ok:false)', () => {
    const b = makeBody({}); b.norm[11].visibility = 0.1;
    const vis = assessVisibility(b.norm);
    eq(computeMeasurements(b.world, vis, bodyFrame(b.world), 0).ok, false);
  });
  test('landmarks outside the frame are treated as invisible even with high visibility score', () => {
    const b = makeBody({}); b.norm[23].y = 1.4; b.norm[23].visibility = 0.99; b.norm[24].y = 1.4; b.norm[24].visibility = 0.99;
    eq(assessVisibility(b.norm).hipsOk, false);
  });

  section('Orientation estimation');
  test('yaw estimate follows the true body yaw', () => {
    for (const yaw of [0, 25, 50, 75]) { const { vis, fr } = measure({ yaw }); near(rawYawDeg(fr, vis), yaw, 0.5, `yaw ${yaw}`); }
  });
  test('hidden far ear raises the estimate towards profile', () => {
    const { vis, fr } = measure({ yaw: 40, earVis: [0.95, 0.05] }); assert(rawYawDeg(fr, vis) > 40);
  });
  test('label does not flicker around a threshold (hysteresis + dwell)', () => {
    const o = new OrientationTracker(); let t = 0; o.update(20, t); eq(o.label, 'FRONT');
    const labels = new Set(); const jitter = [31, 28, 33, 29, 34, 27, 32, 30];
    for (let i = 0; i < 80; i++) { t += 33; labels.add(o.update(jitter[i % jitter.length], t).label); }
    eq(labels.size, 1, 'labels seen: ' + [...labels]);
  });
  test('label does change after a sustained turn: FRONT -> DIAGONAL -> SIDE', () => {
    const o = new OrientationTracker(); let t = 0; o.update(5, t); const seen = [];
    for (let i = 0; i < 200; i++) { t += 33; const r = o.update(i < 90 ? 45 : 85, t); if (seen.at(-1) !== r.label) seen.push(r.label); }
    eq(seen.join('>'), 'FRONT>DIAGONAL>SIDE');
  });
  test('a brief spike (< dwell time) does not change the label', () => {
    const o = new OrientationTracker(); let t = 0; o.update(5, t);
    for (let i = 0; i < 10; i++) { t += 33; o.update(90, t); }   // 330 ms spike
    for (let i = 0; i < 60; i++) { t += 33; o.update(5, t); }
    eq(o.label, 'FRONT');
  });

  section('Temporal filter (jitter vs responsiveness)');
  test('reduces jitter on a still signal', () => {
    const f = new OneEuroFilter(); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 4; // ±2°
    const raw = [], out = []; for (let i = 0; i < 300; i++) { const v = 10 + rnd(); raw.push(v); out.push(f.filter(v, i / 30)); }
    const sd = (a) => { const m = a.reduce((x, y) => x + y) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
    assert(sd(out.slice(30)) < sd(raw.slice(30)) * 0.5, `filtered sd ${sd(out.slice(30)).toFixed(2)} vs raw ${sd(raw.slice(30)).toFixed(2)}`);
  });
  test('follows a real 20° movement quickly (little lag)', () => {
    const f = new OneEuroFilter(); for (let i = 0; i < 30; i++) f.filter(0, i / 30);
    let t = 30, frames = 0; while (f.filter(20, t / 30) < 18 && frames < 60) { t++; frames++; }
    assert(frames <= 15, `took ${frames} frames (~${(frames * 33).toFixed(0)} ms) to reach 90 %`);
  });
  test('filter is reset when a measurement becomes unavailable (no stale values)', () => {
    const mf = new MeasurementFilter(); const mk = (v) => ({ a: { id: 'a', value: v, conf: 1 } });
    mf.apply(mk(30), 0); mf.apply(mk(30), 0.03); mf.apply(mk(null), 0.06);
    near(mf.apply(mk(0), 0.09).a.value, 0, 1e-9);
  });

  section('Posture classification');
  const C = (items, thr = 15, c = new PostureClassifier()) => c.update(items, thr);
  test('GOOD / WARNING / INCORRECT / TRACKING_LOST', () => {
    eq(C([{ key: 'forward', delta: 3 }]).status, STATUS.GOOD);
    eq(C([{ key: 'forward', delta: 10 }]).status, STATUS.WARNING);
    eq(C([{ key: 'forward', delta: 16 }]).status, STATUS.INCORRECT);
    eq(C([]).status, STATUS.LOST);
  });
  test('hysteresis: stays INCORRECT until below 85 % of the threshold', () => {
    const c = new PostureClassifier();
    eq(C([{ key: 'forward', delta: 16 }], 15, c).status, STATUS.INCORRECT);
    eq(C([{ key: 'forward', delta: 14 }], 15, c).status, STATUS.INCORRECT);
    eq(C([{ key: 'forward', delta: 12 }], 15, c).status, STATUS.WARNING);
  });
  test('messages name the right problem and direction', () => {
    const r = C([{ key: 'neckForward', delta: 20 }, { key: 'side', delta: -18 }]);
    assert(r.issues[0].text[0].includes('head has moved forward'));
    assert(r.issues.some((i) => i.text[0].includes('leaning to your left')));
  });

  test('cropped-camera shoulder tilt gives shoulder-specific correction', () => {
    const r=C([{key:'side',id:'sideShoulder',delta:20}]);
    assert(r.issues[0].text[0].includes('shoulders are uneven'));
    assert(r.issues[0].text[1].includes('level position'));
  });

  section('Alert timer');
  const mkAlert = (delay = 5) => { const log = []; const a = new AlertManager({ delaySec: delay, onAlert: () => log.push(1) }); return { a, log }; };
  test('does not alert for a brief deviation', () => {
    const { a, log } = mkAlert(5); for (let t = 0; t <= 3000; t += 100) a.update(true, true, t); a.update(false, true, 3100);
    eq(log.length, 0);
  });
  test('alerts once after the configured delay and reports countdown', () => {
    const { a, log } = mkAlert(5); let last;
    for (let t = 0; t <= 4900; t += 100) last = a.update(true, true, t);
    eq(last.state, 'COUNTDOWN'); near(last.remainingMs, 100, 1); eq(log.length, 0);
    last = a.update(true, true, 5000); eq(last.state, 'ALERT'); eq(log.length, 1);
  });
  test('returning to good posture resets the timer', () => {
    const { a, log } = mkAlert(5); for (let t = 0; t <= 4000; t += 100) a.update(true, true, t);
    a.update(false, true, 4100); for (let t = 4200; t <= 8000; t += 100) a.update(true, true, t);
    eq(log.length, 0, 'second bad period only 3.8 s');
  });
  test('losing tracking resets the timer', () => {
    const { a, log } = mkAlert(5); for (let t = 0; t <= 4000; t += 100) a.update(true, true, t);
    a.update(true, false, 4100); for (let t = 4200; t <= 8000; t += 100) a.update(true, true, t);
    eq(log.length, 0);
  });
  test('cool-down: no rapid re-beeping; repeats after >= 8 s', () => {
    const { a, log } = mkAlert(2); for (let t = 0; t <= 9000; t += 33) a.update(true, true, t);
    eq(log.length, 1, 'only first alert within 9 s'); // first at 2 s, repeat due at 10 s
    for (let t = 9000; t <= 10100; t += 33) a.update(true, true, t);
    eq(log.length, 2, 'repeat after cool-down');
  });
  test('delay is clamped to 2..30 s and can change while running', () => {
    const { a } = mkAlert(5); a.setDelay(1); eq(a.delaySec, 2); a.setDelay(99); eq(a.delaySec, 30); a.setDelay(12); eq(a.delaySec, 12);
  });

  section('Audio (Web Audio mocked - REAL sound still needs a browser, see README)');
  function mockWin(initial = 'running', resumes = true) {
    const created = { osc: [], gains: 0, ctx: null };
    class Ctx {
      constructor() { this.state = initial; this.currentTime = 1; this.destination = {}; created.ctx = this; }
      createGain() { created.gains++; return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
      createDynamicsCompressor() { return { connect() {} }; }
      createBuffer() { return {}; } createBufferSource() { return { connect() {}, start() {} }; }
      createOscillator() { const o = { frequency: { setValueAtTime(f) { o.f = f; } }, connect() {}, started: false, start() { o.started = true; }, stop() {} }; created.osc.push(o); return o; }
      resume() { if (resumes) this.state = 'running'; return Promise.resolve(); }
    }
    return { win: { AudioContext: Ctx }, created };
  }
  await testAsync('playAlert creates and starts multiple oscillators (multi-tone)', async () => {
    const { win, created } = mockWin(); const a = new AudioManager(win); const r = await a.playAlert();
    assert(r.ok); assert(created.osc.length >= 3 && created.osc.every((o) => o.started)); assert(new Set(created.osc.map((o) => o.f)).size >= 3, 'different tones');
  });
  await testAsync('suspended context is resumed before playing', async () => {
    const { win, created } = mockWin('suspended', true); const a = new AudioManager(win); const r = await a.testBeep();
    assert(r.ok && created.ctx.state === 'running');
  });
  await testAsync('blocked audio is reported honestly (ok:false), not silently ignored', async () => {
    const { win } = mockWin('suspended', false); const a = new AudioManager(win); const r = await a.playAlert();
    assert(r.ok === false && r.error instanceof Error);
  });
  await testAsync('unsupported browser is handled without throwing', async () => {
    const a = new AudioManager({}); const r = await a.playAlert(); eq(r.ok, false); eq(a.state, 'unsupported');
  });

  section('Calibration');
  const frameAll = (v = {}, conf = 0.9) => {
    const o = {}; for (const id of ['forward', 'side', 'sideShoulder', 'neckForward', 'neckSide']) o[id] = { id, value: v[id] ?? 0, raw: v[id] ?? 0, conf };
    return o;
  };
  test('averages many frames into a median reference (not a single frame)', () => {
    const c = new Calibrator(); c.start(0); let res;
    for (let i = 0; i < 30; i++) res = c.push(frameAll({ forward: 5 + (i % 3 - 1) * 0.5, neckForward: -3, side: 2, sideShoulder: 1.5, neckSide: 0.5 }), 10, i * 33);
    eq(res.state, 'done'); near(res.reference.values.forward, 5, 0.6); near(res.reference.values.neckForward, -3, 0.01);
  });
  test('rejects calibration if the person moved (large spread)', () => {
    const c = new Calibrator(); c.start(0); let res;
    for (let i = 0; i < 30; i++) res = c.push(frameAll({ forward: i % 2 ? 12 : 0 }), 0, i * 33);
    eq(res.state, 'failed'); assert(/moved/.test(res.error));
  });
  test('does not save a baseline when too few landmarks are reliable', () => {
    const c = new Calibrator(); c.start(0); let res;
    for (let i = 0; i < 30; i++) res = c.push(frameAll({}, 0.1), 0, i * 33);   // conf below "show" => no samples
    eq(res.state, 'failed'); assert(/reliably visible/.test(res.error), res.error); eq(c.active, false);
  });
  test('times out if frames are invalid (tracking keeps dropping)', () => {
    const c = new Calibrator(); c.start(0); eq(c.tick(1000).state, 'collecting'); eq(c.tick(9000).state, 'failed');
  });
  test('reference store round-trips and survives broken storage', () => {
    const mem = {}; const st = new ReferenceStore({ getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => delete mem[k] }, 'k');
    st.save({ values: { forward: 1 }, yawDeg: 2, savedAt: 3 }); eq(st.load().values.forward, 1); st.clear(); eq(st.load(), null);
    const broken = new ReferenceStore({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } }, 'k');
    broken.save({ values: { a: 1 } }); eq(broken.load().values.a, 1);
  });

  section('Session statistics');
  test('only classified frames count towards posture %; lost time is separate', () => {
    const s = new SessionStats(); let t = 0; s.tick(t, 'GOOD');
    for (let i = 0; i < 30; i++) { t += 100; s.tick(t, 'GOOD'); }       // 3 s good
    for (let i = 0; i < 10; i++) { t += 100; s.tick(t, 'INCORRECT'); }  // 1 s bad
    for (let i = 0; i < 20; i++) { t += 100; s.tick(t, 'LOST'); }       // 2 s lost
    const r = s.snapshot(); near(r.acceptableMs, 3000, 1); near(r.badMs, 1000, 1); near(r.lostMs, 2000, 1); near(r.percent, 75, 0.1);
  });
  test('no data => percent is null (shown as —, not 0 % or 100 %)', () => {
    const s = new SessionStats(); s.tick(0, 'LOST'); s.tick(100, 'LOST'); eq(s.snapshot().percent, null);
  });
  test('a frozen tab cannot inflate statistics (dt is capped)', () => {
    const s = new SessionStats(); s.tick(0, 'GOOD'); s.tick(60000, 'GOOD'); assert(s.snapshot().goodMs <= 250);
  });
  test('uncalibrated time is never counted as good or bad', () => {
    const s = new SessionStats(); s.tick(0, 'UNCALIBRATED'); s.tick(200, 'UNCALIBRATED'); const r = s.snapshot(); eq(r.goodMs + r.badMs, 0); eq(r.percent, null);
  });
}
