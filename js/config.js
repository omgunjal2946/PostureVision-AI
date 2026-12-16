/**
 * config.js - every tunable number lives here so it can be explained in the report
 * and changed without touching the logic.
 */
export const CONFIG = {
  // ---- MediaPipe ---------------------------------------------------------
  MODULE_URL: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm',
  WASM_URL: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
  // Tried in order. The local copy is optional (see models/README.txt).
  MODEL_URLS: [
    'models/pose_landmarker_full.task',
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  ],
  POSE: { minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 },

  // ---- Landmark visibility (0..1) needed before a landmark is trusted ------
  VIS: { shoulder: 0.5, ear: 0.4, hip: 0.5, nose: 0.4 },

  // ---- Measurement confidence (0..1) -------------------------------------
  // < show  : the card says "N/A" (value is hidden, never shown as 0)
  // < use   : value is shown as "low confidence" but NOT used for alerts
  CONF: { show: 0.25, use: 0.4 },

  // ---- Sign conventions ----------------------------------------------------
  // If your very first webcam test shows a reversed direction (e.g. leaning forward gives a
  // NEGATIVE forward tilt) flip the matching sign to -1. See README "Verifying signs".
  SIGN: { forward: 1, side: 1, neckForward: 1, neckSide: 1 },

  // ---- Temporal filtering (One-Euro filter) --------------------------------
  // Low minCutoff = steadier when still. Higher beta = less lag when you move.
  FILTER: { minCutoff: 1.2, beta: 0.08, dCutoff: 1.0 },

  // ---- Orientation (front / diagonal / side) -------------------------------
  ORIENT: { tauMs: 300, frontMaxDeg: 30, sideMinDeg: 60, hysteresisDeg: 6, dwellMs: 600 },

  // ---- Classification ------------------------------------------------------
  CLASSIFY: { warningFraction: 0.6, releaseFraction: 0.85, defaultThresholdDeg: 15 },

  // ---- Alerts --------------------------------------------------------------
  ALERT: { minDelaySec: 2, maxDelaySec: 30, defaultDelaySec: 5, minRepeatSec: 8 },

  // ---- Tracking lifecycle ----------------------------------------------------
  TRACKING: { lostGraceMs: 600, maxFrameGapMs: 1500 },

  // ---- Calibration -----------------------------------------------------------
  CALIB: { frames: 30, maxDurationMs: 8000, maxStdDeg: 4, storageKey: 'postureVision.reference.v3.1' },

  // ---- Misc ------------------------------------------------------------------
  HEAD_HALF_WIDTH_M: 0.075, // used only when a single ear is visible (profile)
  UI_UPDATE_MS: 66,
};
