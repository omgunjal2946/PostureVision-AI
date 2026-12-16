/**
 * dashboard.js - every DOM update lives here. No measurement maths, no state decisions.
 * All element ids are checked at start-up so a typo fails loudly instead of silently.
 */
import { STATUS } from './classifier.js';

export const ELEMENT_IDS = [
  'camera-connection', 'camera-dot', 'model-orientation', 'model-load', 'model-stage', 'three-canvas', 'reset-view',
  'model-forward', 'model-side', 'model-neck-forward', 'model-neck-side',
  'card-forward', 'card-side', 'card-neck-forward', 'card-neck-side',
  'current-forward', 'current-side', 'current-neck-forward', 'current-neck-side',
  'forward-delta', 'side-delta', 'neck-forward-delta', 'neck-side-delta',
  'forward-bar', 'side-bar', 'neck-forward-bar', 'neck-side-bar',
  'forward-note', 'side-note', 'neck-forward-note', 'neck-side-note',
  'reference-state', 'reference-forward', 'reference-side', 'reference-neck-forward', 'reference-neck-side',
  'posture-status', 'status-icon', 'status-title', 'status-description', 'status-suggestion',
  'threshold', 'threshold-value',
  'camera-video', 'pose-canvas', 'framing-guide', 'framing-title', 'framing-detail', 'framing-head', 'framing-shoulders', 'framing-center', 'camera-placeholder', 'pose-detection-label', 'camera-warning', 'view-mode',
  'orientation-label', 'yaw-value', 'tracking-confidence', 'start-camera', 'stop-camera', 'camera-help',
  'calibration-forward', 'calibration-side', 'calibration-neck-forward', 'calibration-neck-side',
  'calibration-progress', 'calibrate', 'live-calibrate', 'live-reference-state', 'live-calibration-progress', 'side-reading-label', 'clear-reference', 'calibration-state', 'calibration-note',
  'alert-delay', 'alert-delay-value', 'alert-state', 'alert-progress', 'test-beep', 'audio-status',
  'session-duration', 'session-good', 'session-bad', 'session-lost', 'session-alerts', 'session-percent', 'session-bar', 'reset-session',
];

// card key -> element-id fragment
const FRAG = { forward: 'forward', side: 'side', neckForward: 'neck-forward', neckSide: 'neck-side' };

export const fmtSigned = (v) => `${Math.abs(v) < 0.05 ? '' : v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}°`;
export function fmtDuration(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export class Dashboard {
  constructor(doc = document) {
    this.doc = doc; this.el = {};
    const missing = [];
    for (const id of ELEMENT_IDS) { const e = doc.getElementById(id); if (e) this.el[id] = e; else missing.push(id); }
    if (missing.length) throw new Error(`index.html is missing element ids: ${missing.join(', ')}`);
    this.baseTitle = doc.title;
  }

  // ---------------- camera / connection ----------------
  setConnection(text, color) { this.el['camera-connection'].textContent = text; if (color) this.el['camera-dot'].style.background = color; }
  setHelp(text) { this.el['camera-help'].textContent = text; }
  renderFraming(guide) {
    const signature = [guide.code,guide.head,guide.shoulders,guide.centered].join('|');
    if (signature === this.lastFraming) return;
    this.lastFraming = signature;
    this.el['framing-guide'].dataset.tone = guide.tone;
    this.el['framing-title'].textContent = guide.title;
    this.el['framing-detail'].textContent = guide.detail;
    for (const [id,label,value] of [
      ['framing-head','Head',guide.head],['framing-shoulders','Shoulders',guide.shoulders],['framing-center','Centered',guide.centered]
    ]) {
      const el=this.el[id];
      el.dataset.check=value===null?'pending':value?'pass':'adjust';
      el.textContent=label+': '+(value===null?'—':value?'✓':'adjust');
    }
  }
  setOverlayLabel(text) { this.el['pose-detection-label'].textContent = text; }
  setCameraRunning(running) {
    this.el['start-camera'].disabled = running; this.el['stop-camera'].disabled = !running;
    this.setCalibrateBusy(!running);
    this.el['camera-placeholder'].classList.toggle('hidden', running);
    if (!running) {
      this.el['pose-detection-label'].textContent = 'WAITING FOR CAMERA';
      this.el['view-mode'].textContent = 'AUTO VIEW';
      this.setOrientation(null); this.setConfidence(null); this.showCameraWarning(false);
    }
  }
  setStartButtonBusy(busy) { this.el['start-camera'].disabled = busy; }
  setOrientation(o) {
    if (!o) {
      this.el['orientation-label'].textContent = '—'; this.el['yaw-value'].textContent = '—';
      this.el['model-orientation'].textContent = 'Reference preview · waiting for camera'; return;
    }
    this.el['orientation-label'].textContent = o.label;
    this.el['yaw-value'].textContent = `${Math.round(o.yaw)}°`;
    this.el['view-mode'].textContent = `AUTO · ${o.label} VIEW`;
    this.el['model-orientation'].textContent = `Current orientation · ${o.label.toLowerCase()} view (${Math.round(o.yaw)}° turned)`;
  }
  setConfidence(c) { this.el['tracking-confidence'].textContent = c == null ? '—' : `${Math.round(c * 100)}%`; }
  showCameraWarning(on) { this.el['camera-warning'].hidden = !on; this.doc.title = on ? '⚠ Sit upright — PostureVision' : this.baseTitle; }

  // ---------------- readings ----------------
  /**
   * rows: [{key,id,value,conf,reason,hasValue,delta,usable,refMissing}]
   * Never prints 0 for an unavailable measurement: it prints N/A and the reason.
   */
  renderReadings(rows, { calibrated, threshold }) {
    for (const r of rows) {
      const frag = FRAG[r.key];
      if(r.key === 'side') this.el['side-reading-label'].textContent = r.id === 'sideShoulder' ? 'Shoulder tilt' : 'Torso side tilt';
      const card = this.el[`card-${frag}`], big = this.el[`current-${frag}`], small = this.el[`${frag}-delta`];
      const bar = this.el[`${frag}-bar`], note = this.el[`${frag}-note`], mini = this.el[`model-${frag}`];
      card.classList.remove('is-na', 'is-low', 'is-over');
      const showable = r.hasValue && r.delta !== null;
      if (!showable) {
        big.textContent = 'N/A'; small.textContent = ''; bar.style.width = '0%'; mini.textContent = 'N/A';
        note.textContent = r.refMissing ? 'Not in saved reference — recalibrate' : (r.reason || 'Tracking required');
        card.classList.add('is-na'); continue;
      }
      const low = !r.usable;
      const text = (low ? '≈' : '') + fmtSigned(r.delta);
      big.textContent = text; mini.textContent = text;
      small.textContent = calibrated ? `raw ${fmtSigned(r.value)}` : 'uncalibrated';
      bar.style.width = `${Math.min(100, (Math.abs(r.delta) / (threshold * 1.5)) * 100)}%`;
      if (low) { card.classList.add('is-low'); note.textContent = `Low confidence — shown only, not used for alerts${r.reason ? ` (${r.reason})` : ''}`; }
      else {
        if (calibrated && Math.abs(r.delta) >= threshold) card.classList.add('is-over');
        note.textContent = calibrated ? `Change from reference${r.reason ? ` · ${r.reason}` : ''}` : 'Angle vs camera vertical — save a reference';
      }
    }
  }
  renderNoReadings(reason) {
    for (const key of Object.keys(FRAG)) {
      const frag = FRAG[key];
      this.el[`current-${frag}`].textContent = 'N/A'; this.el[`${frag}-delta`].textContent = '';
      this.el[`${frag}-bar`].style.width = '0%'; this.el[`${frag}-note`].textContent = reason || 'Tracking required';
      this.el[`model-${frag}`].textContent = 'N/A';
      const c = this.el[`card-${frag}`]; c.classList.remove('is-low', 'is-over'); c.classList.add('is-na');
    }
  }
  renderRawPreview(rows) {
    for (const r of rows) this.el[`calibration-${FRAG[r.key]}`].textContent = r.hasValue ? fmtSigned(r.value) : 'N/A';
  }
  renderRawPreviewEmpty() { for (const f of Object.values(FRAG)) this.el[`calibration-${f}`].textContent = 'N/A'; }
  setThreshold(deg) { this.el['threshold-value'].textContent = `${deg}°`; }

  // ---------------- status ----------------
  setStatus(kind, { description = '', suggestion = '', pulsing = false, title } = {}) {
    const box = this.el['posture-status'];
    box.classList.remove('status-good', 'status-watch', 'status-alert', 'status-idle', 'status-lost', 'pulsing');
    const map = {
      IDLE: ['status-idle', '◉', 'WAITING FOR CAMERA'],
      CALIBRATE: ['status-idle', '◎', 'CALIBRATION NEEDED'],
      [STATUS.GOOD]: ['status-good', '✓', 'GOOD POSTURE'],
      [STATUS.WARNING]: ['status-watch', '↗', 'WARNING'],
      [STATUS.INCORRECT]: ['status-alert', '!', 'INCORRECT POSTURE'],
      [STATUS.LOST]: ['status-lost', '◌', 'TRACKING LOST'],
    };
    const [cls, icon, defTitle] = map[kind] || map.IDLE;
    box.classList.add(cls); if (pulsing) box.classList.add('pulsing');
    this.el['status-icon'].textContent = icon;
    this.el['status-title'].textContent = title || defTitle;
    this.el['status-description'].textContent = description;
    this.el['status-suggestion'].textContent = suggestion;
  }

  // ---------------- reference / calibration ----------------
  renderReference(ref) {
    const v = ref?.values || {};
    const f = (x) => (x == null ? '—' : fmtSigned(x));
    this.el['reference-forward'].textContent = f(v.forward);
    this.el['reference-side'].textContent = f(v.side ?? v.sideShoulder);
    this.el['reference-neck-forward'].textContent = f(v.neckForward);
    this.el['reference-neck-side'].textContent = f(v.neckSide);
    this.el['reference-state'].textContent = ref ? 'Personal baseline saved' : "Not saved yet — readings are compared with the camera's vertical";
    this.el['live-reference-state'].textContent = ref ? 'Reference saved' : 'No reference saved';
    this.el['calibration-state'].textContent = ref
      ? `Reference: saved ${new Date(ref.savedAt).toLocaleTimeString()} (viewing angle ${Math.round(ref.yawDeg)}°)` : 'Reference: not saved';
  }
  setCalibrationProgress(p) { this.el['calibration-progress'].style.width = `${Math.round(p * 100)}%`; this.el['live-calibration-progress'].style.width = `${Math.round(p * 100)}%`; }
  setCalibrationNote(text) { this.el['calibration-note'].textContent = text; this.el['live-reference-state'].textContent = text; }
  setCalibrateBusy(busy) { this.el['calibrate'].disabled = busy; this.el['live-calibrate'].disabled = busy; }

  // ---------------- alerts / audio ----------------
  setAlertDelayLabel(sec) { this.el['alert-delay-value'].textContent = String(sec); }
  renderAlert(a, delaySec) {
    const live = this.el['alert-state'].closest('.alert-live');
    live.classList.toggle('is-alert', a.state === 'ALERT');
    if (a.state === 'IDLE') { this.el['alert-state'].textContent = 'Idle — posture acceptable'; this.el['alert-progress'].style.width = '0%'; }
    else if (a.state === 'COUNTDOWN') {
      this.el['alert-state'].textContent = `Countdown — alert in ${(a.remainingMs / 1000).toFixed(1)} s`;
      this.el['alert-progress'].style.width = `${Math.min(100, (a.elapsedMs / (delaySec * 1000)) * 100)}%`;
    } else { this.el['alert-state'].textContent = 'ALERT ACTIVE — fix your posture'; this.el['alert-progress'].style.width = '100%'; }
  }
  setAudioStatus(kind, text) { const e = this.el['audio-status']; e.textContent = text; e.classList.remove('ok', 'bad'); if (kind) e.classList.add(kind); }
  describeAudioState(state) {
    if (state === 'running') this.setAudioStatus('ok', 'Audio: ready');
    else if (state === 'unsupported') this.setAudioStatus('bad', 'Audio: not supported in this browser');
    else if (state === 'suspended' || state === 'not-started') this.setAudioStatus('bad', 'Audio: click Test Beep to enable');
    else this.setAudioStatus('bad', `Audio: ${state}`);
  }

  // ---------------- session ----------------
  renderSession(s) {
    this.el['session-duration'].textContent = fmtDuration(s.monitoringMs);
    const good = this.doc.getElementById('metric-good'), warning = this.doc.getElementById('metric-warning');
    if (good) good.textContent = fmtDuration(s.goodMs);
    if (warning) warning.textContent = fmtDuration(s.warningMs ?? (s.acceptableMs - s.goodMs));
    this.el['session-good'].textContent = fmtDuration(s.acceptableMs);
    this.el['session-bad'].textContent = fmtDuration(s.badMs);
    this.el['session-lost'].textContent = fmtDuration(s.lostMs);
    this.el['session-alerts'].textContent = String(s.alerts);
    this.el['session-percent'].textContent = s.percent == null ? '—' : `${s.percent.toFixed(0)}%`;
    this.el['session-bar'].style.width = `${s.percent == null ? 0 : s.percent}%`;
  }
}
