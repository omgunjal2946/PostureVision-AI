/**
 * Integration test: loads the REAL index.html into jsdom, builds the REAL app with a fake camera,
 * fake detector (fed with synthetic skeletons), fake audio and fake 3D model, then drives the
 * complete pipeline. This proves the wiring; it does NOT prove MediaPipe accuracy or real sound.
 */
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { test, testAsync, section, assert, eq, near } from './harness.mjs';
import { makeBody } from './synth.mjs';
import { createApp } from '../js/app.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

async function build({ cameraError = null } = {}) {
  const dom = new JSDOM(html, { url: 'http://localhost/', pretendToBeVisual: true });
  const { document } = dom.window;
  const clock = { t: 1000 };
  const fake = { plays: 0, tests: 0, unlocks: 0, modelCalls: [], camera: { running: false, stops: 0 }, result: null, initCalls: 0 };
  const camera = {
    get running() { return fake.camera.running; },
    async start() { if (cameraError) { const e = new Error('x'); e.name = cameraError; throw e; } fake.camera.running = true; },
    stop() { fake.camera.running = false; fake.camera.stops++; },
  };
  const detector = { ready: false, async init() { fake.initCalls++; detector.ready = true; }, detect: () => fake.result, close() {} };
  const audio = {
    state: 'running', onStateChange: null, installAutoUnlock() {},
    async unlock() { fake.unlocks++; return true; },
    async playAlert() { fake.plays++; return { ok: true, state: 'running' }; },
    async testBeep() { fake.tests++; return { ok: true, state: 'running' }; },
  };
  const model = { initModel() {}, setPosture: (p) => fake.modelCalls.push(p), resetView() { fake.reset = true; } };
  const store = { v: null, load() { return this.v; }, save(r) { this.v = r; }, clear() { this.v = null; } };
  let pending = null;
  const app = createApp({
    doc: document, win: dom.window, now: () => clock.t, camera, detector, audio, store,
    overlay: { draw() {}, clear() {} }, loadModel: async () => model,
    requestFrame: (cb) => { pending = cb; return 1; }, cancelFrame: () => { pending = null; },
  });
  await app.init();
  const $ = (id) => document.getElementById(id);
  const txt = (id) => $(id).textContent;
  const click = (id) => $(id).dispatchEvent(new dom.window.Event('click'));
  const setRange = (id, v) => { $(id).value = String(v); $(id).dispatchEvent(new dom.window.Event('input')); };
  const frame = (body) => (body ? { landmarks: body.norm, worldLandmarks: body.world } : null);
  /** feed `ms` of 30-fps frames of the same body (null = nobody in front of the camera) */
  const feed = (ms, body) => { const r = frame(body); for (let e = 0; e < ms; e += 33) { clock.t += 33; app.processFrame(r, clock.t); } };
  return { app, dom, $, txt, click, setRange, feed, frame, clock, fake, camera, detector, pumpLoop: () => pending?.() };
}

const UPRIGHT = () => makeBody({ yaw: 70, hipsVisible: true });
const LEAN = () => makeBody({ yaw: 70, hipsVisible: true, forward: 30 });
const noFakeZero = (s) => !/^[+−]?0\.0°$/.test(s.trim());

export async function run() {
  section('Integration (real index.html + real pipeline; fake camera/MediaPipe/audio)');

  await testAsync('initial dashboard shows N/A / dashes - never 0.0°', async () => {
    const t = await build();
    for (const id of ['current-forward', 'current-side', 'current-neck-forward', 'current-neck-side', 'model-forward', 'calibration-forward'])
      assert(t.txt(id) === 'N/A', `${id} = ${t.txt(id)}`);
    eq(t.txt('status-title'), 'WAITING FOR CAMERA'); eq(t.txt('session-percent'), '—');
  });

  await testAsync('Start Camera: unlocks audio in the click, starts camera, loads model, enables buttons', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    assert(t.fake.unlocks >= 1, 'audio unlock called'); assert(t.fake.camera.running); eq(t.fake.initCalls, 1);
    assert(t.$('stop-camera').disabled === false && t.$('start-camera').disabled === true && t.$('calibrate').disabled === false);
  });

  await testAsync('camera permission denied -> friendly message, Start re-enabled, model not loaded', async () => {
    const t = await build({ cameraError: 'NotAllowedError' }); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    assert(/permission/i.test(t.txt('camera-help')), t.txt('camera-help')); eq(t.$('start-camera').disabled, false); eq(t.fake.initCalls, 0);
    eq(t.txt('status-title'), 'CAMERA PROBLEM');
  });

  await testAsync('Stop Camera releases the camera and resets the display', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.click('stop-camera'); assert(!t.fake.camera.running && t.fake.camera.stops >= 1); eq(t.txt('current-forward'), 'N/A');
    eq(t.$('start-camera').disabled, false); eq(t.$('stop-camera').disabled, true);
  });

  await testAsync('camera disconnection is handled', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.app.stopCamera('The camera was disconnected.', true); assert(/disconnected/.test(t.txt('status-description')));
  });

  await testAsync('main loop pulls frames from the detector only when the video has a NEW frame', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    const video = t.$('camera-video'); Object.defineProperty(video, 'readyState', { value: 4 });
    let calls = 0; t.detector.detect = () => { calls++; return t.frame(UPRIGHT()); };
    video.currentTime = 1; t.clock.t += 40; t.pumpLoop(); eq(calls, 1);
    t.pumpLoop(); eq(calls, 1, 'same video frame must not be re-processed');
    video.currentTime = 2; t.clock.t += 40; t.pumpLoop(); eq(calls, 2);
  });

  await testAsync('before calibration: readings shown, NO alert even after a long bad posture', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(500, UPRIGHT()); eq(t.txt('status-title'), 'CALIBRATION NEEDED');
    t.feed(12000, LEAN()); eq(t.fake.plays, 0, 'must not beep without a reference'); eq(t.txt('session-alerts'), '0');
    assert(t.txt('current-forward') !== 'N/A', 'value still displayed');
  });

  await testAsync('FULL SCENARIO: calibrate -> good -> lean -> timed beep -> recover -> lost tracking', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.setRange('alert-delay', 5); eq(t.txt('alert-delay-value'), '5');

    // --- calibration with stable frames ---
    t.feed(300, UPRIGHT());
    t.click('calibrate'); assert(t.$('calibrate').disabled, 'busy during calibration');
    t.feed(1500, UPRIGHT());
    eq(t.txt('reference-state'), 'Personal baseline saved'); assert(t.app.state.reference, 'reference stored');
    near(t.app.state.reference.values.forward, 0, 0.1);

    // --- good posture ---
    t.feed(1000, UPRIGHT()); eq(t.txt('status-title'), 'GOOD POSTURE'); assert(/Excellent/.test(t.txt('status-description')));
    eq(t.fake.plays, 0);

    // --- lean forward 30°: INCORRECT, countdown runs, NO beep before the delay ---
    t.feed(2500, LEAN());
    eq(t.txt('status-title'), 'INCORRECT POSTURE'); assert(/leaning forward/.test(t.txt('status-description')), t.txt('status-description'));
    assert(/Countdown/.test(t.txt('alert-state')), t.txt('alert-state')); eq(t.fake.plays, 0, 'no beep before 5 s');
    near(parseFloat(t.txt('current-forward')), 30, 3, 'reading ≈ 30°');

    // --- keep leaning past the delay: ONE beep through the real audio function ---
    t.feed(4000, LEAN());
    eq(t.fake.plays, 1, 'timed alert calls audio.playAlert exactly once'); eq(t.txt('session-alerts'), '1');
    assert(!t.$('camera-warning').hidden, 'visual warning visible'); assert(/ALERT ACTIVE/.test(t.txt('alert-state')));
    t.feed(3000, LEAN()); eq(t.fake.plays, 1, 'no rapid re-beeping inside the cool-down');

    // --- recover ---
    t.feed(1500, UPRIGHT());
    eq(t.txt('status-title'), 'GOOD POSTURE'); assert(t.$('camera-warning').hidden); assert(/Idle/.test(t.txt('alert-state')));

    // --- tracking lost: nobody in front of the camera ---
    t.feed(2000, null);
    eq(t.txt('status-title'), 'TRACKING LOST');
    for (const id of ['current-forward', 'current-side', 'current-neck-forward', 'current-neck-side']) eq(t.txt(id), 'N/A', id);
    assert(parseInt(t.txt('session-lost')) >= 0 && t.txt('session-lost') !== '00:00', 'lost time recorded: ' + t.txt('session-lost'));
    const pctBefore = t.txt('session-percent'); t.feed(3000, null); eq(t.txt('session-percent'), pctBefore, 'lost time must not change posture %');
  });

  await testAsync('a deviation shorter than the delay never beeps, and the timer restarts afterwards', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.setRange('alert-delay', 5); t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    t.feed(3500, LEAN()); t.feed(1000, UPRIGHT()); t.feed(3500, LEAN()); eq(t.fake.plays, 0, '3.5 s + reset + 3.5 s must not beep');
  });

  await testAsync('losing tracking in the middle of bad posture restarts the timer', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.setRange('alert-delay', 5); t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    t.feed(4000, LEAN()); t.feed(1500, null); t.feed(4000, LEAN()); eq(t.fake.plays, 0);
    t.feed(2500, LEAN()); eq(t.fake.plays, 1, 'beeps once 5 s after tracking resumed');
  });

  await testAsync('alert delay slider is honoured (2 s)', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.setRange('alert-delay', 2); t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    t.feed(3500, LEAN()); eq(t.fake.plays, 1);
  });

  await testAsync('hips hidden, face-on: forward tilt shows N/A (not 0) while side tilt still works', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(800, makeBody({ yaw: 0, hipsVisible: false, shoulderRoll: 12 }));
    eq(t.txt('current-forward'), 'N/A'); assert(/Hips outside camera view/.test(t.txt('forward-note')), t.txt('forward-note'));
    assert(t.txt('current-side') !== 'N/A' && noFakeZero(t.txt('current-side')), 'side = ' + t.txt('current-side'));
    assert(t.txt('current-neck-forward') !== 'N/A', 'neck forward available from head+shoulders');
  });

  await testAsync('desktop camera: calibrate beside camera, show good head/shoulders then correction', async () => {
    const t=await build(); t.click('start-camera'); await new Promise(r=>setTimeout(r,10));
    t.feed(400,makeBody({yaw:0,hipsVisible:false}));
    t.click('live-calibrate'); t.feed(1600,makeBody({yaw:0,hipsVisible:false}));
    assert(t.app.state.reference); eq(t.txt('status-title'),'GOOD POSTURE');
    t.feed(2000,makeBody({yaw:0,hipsVisible:false,neckForward:30}));
    eq(t.txt('status-title'),'INCORRECT POSTURE');
    assert(t.txt('status-suggestion').includes('bring your head back'));
    eq(t.txt('current-forward'),'N/A');
  });

  await testAsync('profile view: neck side tilt and torso side tilt are N/A, forward readings work', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(800, makeBody({ yaw: 90, neckForward: 20, earVis: [0.95, 0.05] }));
    eq(t.txt('current-side'), 'N/A'); eq(t.txt('current-neck-side'), 'N/A');
    assert(t.txt('current-forward') !== 'N/A' && t.txt('current-neck-forward') !== 'N/A'); eq(t.txt('orientation-label'), 'SIDE');
  });

  await testAsync('orientation is displayed automatically and does not flicker with noise', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    const seen = new Set();
    for (let i = 0; i < 90; i++) { t.clock.t += 33; t.app.processFrame(((y) => ({ landmarks: makeBody({ yaw: y }).norm, worldLandmarks: makeBody({ yaw: y }).world }))(30 + (i % 2 ? 3 : -3)), t.clock.t); seen.add(t.txt('orientation-label')); }
    eq(seen.size, 1, [...seen].join(','));
    assert(!/radio|select/.test(t.dom.window.document.body.innerHTML));
  });

  await testAsync('3D model receives the real measured angles; N/A joints are null (not invented)', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    t.fake.modelCalls.length = 0; t.feed(1500, LEAN());
    const last = t.fake.modelCalls.at(-1); near(last.forward, 30, 3, 'model forward'); assert(last.neckSide === null || typeof last.neckSide === 'number');
    t.fake.modelCalls.length = 0; t.feed(300, makeBody({ yaw: 90, earVis: [0.95, 0.05] }));
    eq(t.fake.modelCalls.at(-1).neckSide, null, 'N/A neck side must reach the model as null');
    t.feed(1500, null); eq(Object.keys(t.fake.modelCalls.at(-1)).length, 0, 'lost tracking => neutral model');
  });

  await testAsync('Test Beep works independently of posture detection (camera never started)', async () => {
    const t = await build(); t.click('test-beep'); await new Promise((r) => setTimeout(r, 5));
    eq(t.fake.tests, 1); assert(/beep played/.test(t.txt('audio-status')), t.txt('audio-status'));
  });

  await testAsync('Reset Reference, threshold slider and session reset work', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT()); assert(t.app.state.reference);
    t.click('clear-reference'); eq(t.app.state.reference, null); eq(t.txt('reference-forward'), '—');
    t.setRange('threshold', 25); eq(t.txt('threshold-value'), '25°');
    t.feed(500, UPRIGHT()); t.click('reset-session'); eq(t.txt('session-duration'), '00:00');
  });

  await testAsync('threshold changes classification (10° lean is GOOD at 25°, INCORRECT at 8°)', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    const L10 = makeBody({ yaw: 70, forward: 10 });
    t.setRange('threshold', 25); t.feed(1500, L10); eq(t.txt('status-title'), 'GOOD POSTURE');
    t.setRange('threshold', 8); t.feed(1500, L10); eq(t.txt('status-title'), 'INCORRECT POSTURE');
  });

  await testAsync('session statistics only count real classified tracking', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    t.feed(3000, UPRIGHT()); t.feed(2000, LEAN()); t.feed(2000, null);
    const s = t.app.session.snapshot(); assert(s.acceptableMs > 2500 && s.badMs > 1000 && s.lostMs > 800, JSON.stringify(s));
    assert(s.percent > 40 && s.percent < 90, 'percent ' + s.percent);
  });

  await testAsync('a frozen tab (large frame gap) resets timers instead of beeping instantly', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.setRange('alert-delay', 5); t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    t.feed(1000, LEAN()); t.clock.t += 60000; t.feed(500, LEAN()); eq(t.fake.plays, 0);
  });

  await testAsync('reload keeps the saved reference (persistence)', async () => {
    const t = await build(); t.click('start-camera'); await new Promise((r) => setTimeout(r, 10));
    t.feed(300, UPRIGHT()); t.click('calibrate'); t.feed(1500, UPRIGHT());
    const saved = t.app.state.reference; assert(saved);
    const dom2 = new JSDOM(html, { url: 'http://localhost/' });
    const app2 = createApp({ doc: dom2.window.document, win: dom2.window, store: { load: () => saved, save() {}, clear() {} }, camera: { start() {}, stop() {} }, detector: { detect() {}, close() {} }, audio: { state: 'running', installAutoUnlock() {} }, overlay: { clear() {}, draw() {} }, loadModel: async () => ({ initModel() {}, setPosture() {} }) });
    await app2.init(); eq(dom2.window.document.getElementById('reference-state').textContent, 'Personal baseline saved');
  });
}
