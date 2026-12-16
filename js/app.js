/**
 * app.js - wires every module together. Contains the per-frame pipeline:
 *
 *   camera frame -> MediaPipe -> visibility check -> body frame -> orientation (auto)
 *     -> 3D angles + confidence -> One-Euro filter -> compare with reference
 *     -> classify -> alert timer -> beep / dashboard / 3D model / session stats
 *
 * Dependencies are injectable so the whole pipeline can be tested without a webcam.
 */
import { CONFIG } from './config.js';
import { assessVisibility } from './landmarks.js';
import { bodyFrame, computeMeasurements, selectDisplayed, DISPLAY_KEYS } from './angles.js';
import { rawYawDeg, OrientationTracker } from './orientation.js';
import { MeasurementFilter } from './filters.js';
import { PostureClassifier, STATUS } from './classifier.js';
import { Calibrator, ReferenceStore } from './calibration.js';
import { AlertManager } from './alerts.js';
import { AudioManager } from './audio.js';
import { SessionStats } from './session.js';
import { CameraManager, describeCameraError } from './camera.js';
import { PoseDetector } from './poseDetector.js';
import { SkeletonOverlay } from './overlay.js';
import { BehaviorTracker } from './intelligence.js';
import { Dashboard } from './dashboard.js';
import { FramingTracker } from './framing.js';

export function createApp(deps = {}) {
  const doc = deps.doc || document;
  const win = deps.win || window;
  const now = deps.now || (() => performance.now());
  const dashboard = deps.dashboard || new Dashboard(doc);
  const video = dashboard.el['camera-video'];
  const detector = deps.detector || new PoseDetector();
  const audio = deps.audio || new AudioManager(win);
  const overlay = deps.overlay || new SkeletonOverlay(dashboard.el['pose-canvas']);
  const store = deps.store || new ReferenceStore();
  const request = deps.requestFrame || ((cb) => win.requestAnimationFrame(cb));
  const cancel = deps.cancelFrame || ((id) => win.cancelAnimationFrame(id));

  const orientation = new OrientationTracker();
  const framing = new FramingTracker();
  const filter = new MeasurementFilter();
  const classifier = new PostureClassifier();
  const calibrator = new Calibrator();
  const session = new SessionStats();
  const behavior = new BehaviorTracker();
  let model = null; // Three.js module (loaded lazily; the app still works without 3D)

  const S = {
    running: false, starting: false, raf: null, startGeneration:0,
    threshold: CONFIG.CLASSIFY.defaultThresholdDeg,
    reference: store.load(),
    lastFrameT: null, lostSince: null, lastVideoTime: -1, lastDetectT: 0, lastUi: 0, detectErrors: 0,
    lastAlertUi: { state: 'IDLE', elapsedMs: 0, remainingMs: 0 },
  };

  const alerts = new AlertManager({
    delaySec: CONFIG.ALERT.defaultDelaySec,
    onAlert: () => {
      session.addAlert();
      // The timed alert calls the SAME audio function as the Test Beep button.
      audio.playAlert().then((res) => {
        if (!res.ok) dashboard.setAudioStatus('bad', 'Audio blocked — click Test Beep once to enable sound');
        else dashboard.describeAudioState('running');
      });
    },
  });

  audio.onStateChange = (st) => dashboard.describeAudioState(st);

  // ------------------------------------------------------------------ helpers
  function resetTemporal() {
    filter.reset(); orientation.reset(); classifier.reset(); alerts.reset(); behavior.interrupt();
    S.lostSince = null; S.lastFrameT = null;
    framing.reset();
  }

  function handleCalibration(res) {
    if (res.state === 'collecting') {
      dashboard.setCalibrationProgress(res.progress);
      dashboard.setCalibrationNote(`Hold still… ${Math.round(res.progress * 100)}%`);
    } else if (res.state === 'done') {
      S.reference = res.reference; store.save(res.reference);
      classifier.reset(); alerts.reset();
      dashboard.setCalibrationProgress(1); dashboard.setCalibrateBusy(!S.running);
      dashboard.renderReference(S.reference);
      dashboard.setCalibrationNote('Reference saved. Keep the camera in the same position and continue working.');
      setTimeout(() => dashboard.setCalibrationProgress(0), 800);
    } else if (res.state === 'failed') {
      dashboard.setCalibrationProgress(0); dashboard.setCalibrateBusy(!S.running);
      dashboard.setCalibrationNote(res.error);
    }
  }

  function handleLost(t, message) {
    S.latest = null; behavior.interrupt();
    if (calibrator.active) handleCalibration(calibrator.tick(t));
    if (S.lostSince === null) S.lostSince = t;
    if (t - S.lostSince < CONFIG.TRACKING.lostGraceMs) { session.tick(t, 'HOLD'); return; } // brief dropout
    classifier.reset(); alerts.update(false, false, t); filter.reset(); orientation.reset();
    session.tick(t, 'LOST');
    model?.setPosture({});
    if (t - S.lastUi >= CONFIG.UI_UPDATE_MS) {
      S.lastUi = t;
      dashboard.renderNoReadings('Tracking required'); dashboard.renderRawPreviewEmpty();
      dashboard.setStatus(STATUS.LOST, { description: `${message}. Please sit so your head and shoulders are fully visible.` });
      dashboard.setOverlayLabel(message); dashboard.setConnection('Waiting for body', '#ffbd73');
      dashboard.setOrientation(null); dashboard.renderAlert({ state: 'IDLE' }, alerts.delaySec);
      dashboard.showCameraWarning(false); dashboard.renderSession(session.snapshot());
    }
  }

  // ------------------------------------------------------------------ the pipeline
  function processFrame(result, t) {
    if (S.lastFrameT !== null && t - S.lastFrameT > CONFIG.TRACKING.maxFrameGapMs) { resetTemporal(); session.pause(); } // tab was frozen
    S.lastFrameT = t;

    const lm = result?.landmarks, world = result?.worldLandmarks;
    const guide=framing.update(lm && world ? lm : null,t);
    dashboard.renderFraming(guide);
    overlay.draw(lm && world ? lm : null, video, '#62e4c5', guide);
    if (!lm || !world) { handleLost(t, 'NO PERSON DETECTED'); return; }
    const vis = assessVisibility(lm);
    dashboard.setConfidence(vis.trackingConfidence);
    if (!vis.shouldersOk) { handleLost(t, 'SHOULDERS NOT VISIBLE'); return; }
    const frame = bodyFrame(world);
    if (!frame) { handleLost(t, 'BODY ORIENTATION UNCLEAR'); return; }

    const o = orientation.update(rawYawDeg(frame, vis), t);
    const m = computeMeasurements(world, vis, frame, o.yaw);
    if (!m.ok) { handleLost(t, 'BODY NOT FULLY VISIBLE'); return; }

    const filtered = filter.apply(m.all, t / 1000);
    const shown = selectDisplayed(filtered, m.hipsVisible);
    const calibrated = !!S.reference;

    // Compare each reading with the reference (or the camera vertical before calibration).
    const rows = DISPLAY_KEYS.map((key) => {
      const x = shown[key];
      const hasValue = x.value !== null && x.conf >= CONFIG.CONF.show;
      let delta = null;
      if (hasValue) {
        if (!calibrated) delta = x.value;
        else { const rv = S.reference.values[x.id]; delta = rv == null ? null : x.value - rv; }
      }
      return {
        key, id: x.id, value: x.value, conf: x.conf, reason: x.reason, hasValue, delta,
        usable: hasValue && x.conf >= CONFIG.CONF.use && delta !== null,
        refMissing: hasValue && calibrated && delta === null,
      };
    });

    if (calibrator.active) handleCalibration(calibrator.push(filtered, o.yaw, t));

    // 3D model: measured angles (relative to the reference); N/A joints stay neutral.
    model?.setPosture(Object.fromEntries(rows.map((r) => [r.key, calibrated && r.usable ? r.delta : null])));

    // Classification (only once a reference exists)
    let kind, result2 = null;
    if (!calibrated) { kind = 'UNCALIBRATED'; classifier.reset(); }
    else {
      result2 = classifier.update(rows.filter((r) => r.usable).map((r) => ({ key: r.key, id: r.id, delta: r.delta })), S.threshold);
      kind = result2.status;
      if (kind === STATUS.LOST) { // valid tracking but nothing reliable for this view
        dashboard.renderReadings(rows, { calibrated, threshold: S.threshold });
        handleLost(t, 'NOT ENOUGH RELIABLE MEASUREMENTS FOR THIS VIEW'); return;
      }
    }
    S.lostSince = null;
    const a = alerts.update(kind === STATUS.INCORRECT, true, t);
    session.tick(t, kind);
    S.latest = {rows, kind, confidence:vis.trackingConfidence, t, yaw:o.yaw};
    behavior.update(t,kind,result2?.issues||[],a.justFired,session.snapshot().monitoringMs);

    // ----- throttled UI refresh -----
    if (a.justFired || a.state !== S.lastAlertUi.state || t - S.lastUi >= CONFIG.UI_UPDATE_MS) {
      S.lastUi = t; S.lastAlertUi = a;
      dashboard.setOrientation(o);
      dashboard.setConnection('AI tracking active', '#62e4c5');
      dashboard.setOverlayLabel(`${o.label} VIEW · BODY TRACKED`);
      dashboard.renderReadings(rows, { calibrated, threshold: S.threshold });
      dashboard.renderRawPreview(rows);
      dashboard.renderAlert(a, alerts.delaySec);
      dashboard.showCameraWarning(a.state === 'ALERT');
      dashboard.renderSession(session.snapshot());
      renderStatus(kind, result2, a, calibrated, m, rows);
    }
  }

  function renderStatus(kind, r, a, calibrated, m, rows) {
    if (!calibrated) {
      dashboard.setStatus('CALIBRATE', {
        description: 'Your head and shoulders are visible. Save a comfortable sitting reference first.',
        suggestion: 'Sit naturally upright, relax your shoulders, look ahead, then choose Save reference posture beside the camera.'
      });
      return;
    }
    const goodScope = m.hipsVisible ? 'The reliable visible measurements' : 'The available head and shoulder measurements';
    const limited = rows.some(row => !row.usable) ? ' Other angles are not reliably measurable from this view.' : '';
    if (kind === STATUS.GOOD) {
      dashboard.setStatus(kind, { description: `${goodScope} are within your reference range.${limited}`, suggestion: 'Keep working comfortably. Change positions regularly.' });
      return;
    }
    const issues = r.issues.slice(0, 3);
    const names = issues.map(i => i.text[0]).join(' ') || 'Your visible posture is outside your reference range.';
    const corrections = issues.map(i => i.text[1]).join(' ') || 'Return gently toward your saved reference.';
    const tail = kind === STATUS.INCORRECT
      ? (a.state === 'ALERT' ? `Alert active for sustained deviation.` : `Alert in ${(a.remainingMs / 1000).toFixed(1)} s if it continues.`)
      : '';
    dashboard.setStatus(kind, { description: `${names} ${tail}`.trim(),
      suggestion: corrections, pulsing: a.state === 'ALERT' });
  }

  // ------------------------------------------------------------------ camera lifecycle
  function loop() {
    if (!S.running) return;
    S.raf = request(loop);
    if (!detector.ready || video.readyState < 2 || video.currentTime === S.lastVideoTime) {
      if (S.lastFrameT !== null && now()-S.lastFrameT > CONFIG.TRACKING.maxFrameGapMs) { dashboard.renderFraming(framing.reset('PAUSED')); overlay.clear(); }
      return;
    }
    S.lastVideoTime = video.currentTime;
    const t = now();
    if (t <= S.lastDetectT) return; // MediaPipe needs strictly increasing timestamps
    S.lastDetectT = t;
    let result;
    try { result = detector.detect(video, t); S.detectErrors = 0; }
    catch (e) {
      console.error('Pose detection error', e);
      if (++S.detectErrors > 30) stopCamera('Pose detection keeps failing. Reload the page and try again.');
      return;
    }
    processFrame(result, t);
  }

  async function startCamera() {
    if (S.running || S.starting) return;
    S.starting = true;
    const generation=++S.startGeneration;
    audio.unlock(); // inside the click: this is what lets the later beep play
    dashboard.setStartButtonBusy(true);
    dashboard.renderFraming(framing.reset('LOADING'));
    dashboard.setHelp('Requesting camera access…'); dashboard.setConnection('Connecting…', '#ffbd73');
    try {
      await camera.start();
      if(generation!==S.startGeneration){camera.stop();return;}
      S.running = true;
      dashboard.setCameraRunning(true); dashboard.setCalibrateBusy(true);
      dashboard.setConnection('Webcam connected', '#62e4c5');
      dashboard.setStatus('IDLE', { title: 'LOADING AI MODEL', description: 'Camera is on. Loading the pose model (first time may take a few seconds)…' });
      dashboard.setOverlayLabel('LOADING AI MODEL…');
      await detector.init((txt) => { dashboard.setHelp(txt); dashboard.setOverlayLabel(txt.toUpperCase()); });
      if (!S.running || generation!==S.startGeneration) return; // user pressed Stop while the model was loading
      dashboard.setCalibrateBusy(false); resetTemporal(); dashboard.renderFraming(framing.reset()); session.pause(); S.lastVideoTime = -1; S.lastDetectT = 0; S.detectErrors = 0;
      dashboard.setHelp('AI is tracking your posture. Keep your head and shoulders visible.');
      dashboard.setStatus('IDLE', { title: 'DETECTING POSTURE', description: 'Looking for your body…' });
      loop();
    } catch (e) {
      console.error(e);
      const msg = e?.name ? describeCameraError(e) : (e?.message || 'Something went wrong.');
      stopCamera(msg, true);
    } finally { S.starting = false; }
  }

  function stopCamera(message, isError = false) {
    S.startGeneration++; S.running = false; S.latest = null;
    if (S.raf) cancel(S.raf); S.raf = null;
    calibrator.cancel(); dashboard.setCalibrationProgress(0);
    camera.stop(); overlay.clear();
    resetTemporal(); session.pause(); model?.setPosture({});
    dashboard.setCameraRunning(false);
    dashboard.renderFraming(framing.reset(isError?'UNAVAILABLE':'OFF'));
    dashboard.renderNoReadings('Tracking required'); dashboard.renderRawPreviewEmpty();
    dashboard.renderAlert({ state: 'IDLE' }, alerts.delaySec); dashboard.renderSession(session.snapshot());
    dashboard.setCalibrationNote(S.reference ? 'Reference saved. Start the camera to continue.' : 'Start the camera to save a reference.');
    dashboard.setConnection(isError ? 'Camera unavailable' : 'Camera stopped', '#ffbd73');
    dashboard.setHelp(message || 'Camera stopped. Press Start Camera to resume monitoring.');
    dashboard.setStatus('IDLE', { title: isError ? 'CAMERA PROBLEM' : 'CAMERA STOPPED', description: message || 'Start the camera to resume posture monitoring.' });
  }

  const camera = deps.camera || new CameraManager(video, { onDisconnect: () => stopCamera('The camera was disconnected. Reconnect it and press Start Camera.', true) });

  // ------------------------------------------------------------------ UI events
  const on = (id, ev, fn) => dashboard.el[id].addEventListener(ev, fn);
  on('start-camera', 'click', startCamera);
  on('stop-camera', 'click', () => stopCamera());
  on('threshold', 'input', (e) => { S.threshold = Number(e.target.value); dashboard.setThreshold(S.threshold); });
  on('alert-delay', 'input', (e) => { alerts.setDelay(e.target.value); dashboard.setAlertDelayLabel(alerts.delaySec); });
  on('test-beep', 'click', async () => {
    const res = await audio.testBeep();
    dashboard.setAudioStatus(res.ok ? 'ok' : 'bad', res.ok ? 'Audio: beep played ✓ (if you heard nothing, check volume)' : `Audio problem: ${res.error?.message || res.state}`);
  });
  on('live-calibrate', 'click', () => dashboard.el['calibrate'].click());
  on('calibrate', 'click', () => {
    if (!S.running || !detector.ready) { dashboard.setCalibrationNote('Start the camera first.'); return; }
    audio.unlock();
    calibrator.start(now()); dashboard.setCalibrateBusy(true);
    dashboard.setCalibrationProgress(0); dashboard.setCalibrationNote('Hold still in your natural upright posture…');
  });
  on('clear-reference', 'click', () => {
    store.clear(); S.reference = null; calibrator.cancel(); classifier.reset(); alerts.reset();
    dashboard.renderReference(null); dashboard.setCalibrationProgress(0); dashboard.setCalibrateBusy(!S.running);
    dashboard.setCalibrationNote('Reference cleared. Save a new one to continue posture checks.');
  });
  on('reset-session', 'click', () => { session.reset(); behavior.reset(); dashboard.renderSession(session.snapshot()); });
  on('reset-view', 'click', () => model?.resetView());

  // ------------------------------------------------------------------ init
  async function init() {
    dashboard.renderReference(S.reference); dashboard.renderNoReadings('Tracking required');
    dashboard.setThreshold(S.threshold); dashboard.setAlertDelayLabel(alerts.delaySec);
    dashboard.renderAlert({ state: 'IDLE' }, alerts.delaySec); dashboard.renderSession(session.snapshot());
    dashboard.setStatus('IDLE', { description: 'Start the camera to analyse your posture.' });
    dashboard.describeAudioState(audio.state);
    dashboard.renderFraming(framing.reset('OFF'));
    audio.installAutoUnlock?.(doc);
    win.addEventListener?.('beforeunload', () => { camera.stop(); detector.close(); });
    doc.addEventListener?.('visibilitychange',()=>{if(doc.hidden){resetTemporal();session.pause();S.latest=null;if(S.running){dashboard.renderFraming(framing.reset('PAUSED'));overlay.clear();}}});
    try {
      const loader = deps.loadModel || (() => import('./model3d.js'));
      let timeout;
      try {
        model = await Promise.race([loader(), new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('3D library download timed out')), 15000); })]);
      } finally { clearTimeout(timeout); }
      model.initModel(dashboard.el['three-canvas'], dashboard.el['model-load']);
    } catch (e) {
      console.error('3D model unavailable:', e); model = null;
      dashboard.el['model-load'].classList.remove('hidden');
      dashboard.el['model-load'].textContent = 'Local avatar · 3D unavailable';
    }
  }

  return { init, processFrame, startCamera, stopCamera, state: S, alerts, session, behavior, classifier, calibrator, orientation, dashboard, audio, modelView: (view) => model?.setView?.(view), modelReference: (visible) => model?.showReference?.(visible) };
}
