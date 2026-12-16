/**
 * poseDetector.js - MediaPipe Pose Landmarker initialisation + per-frame detection.
 * Tries a local model file first, then the CDN; GPU first, then CPU.
 */
import { CONFIG } from './config.js';

export class PoseDetector {
  constructor() { this.landmarker = null; this.loading = null; }
  get ready() { return !!this.landmarker; }

  /** Loads once; later calls reuse the same model. onStatus(text) reports progress. */
  init(onStatus = () => {}) {
    if (this.landmarker) return Promise.resolve();
    if (!this.loading) {
      this.loading = this._load(onStatus).catch((e) => { this.loading = null; throw e; });
    }
    return this.loading;
  }

  async _load(onStatus) {
    onStatus('Loading MediaPipe…');
    let vision;
    let wasm=CONFIG.WASM_URL;
    try { const local=await import('../vendor/vision_bundle.mjs').catch(()=>null); if(local){vision=local;wasm='vendor/wasm';}else vision=await import(/* @vite-ignore */ CONFIG.MODULE_URL); }
    catch (e) { throw new Error('Could not download MediaPipe from the CDN. Check your internet connection.'); }
    const { FilesetResolver, PoseLandmarker } = vision;
    const fileset = await FilesetResolver.forVisionTasks(wasm);

    const errors = [];
    for (const modelAssetPath of CONFIG.MODEL_URLS) {
      for (const delegate of ['GPU', 'CPU']) {
        try {
          onStatus(`Loading pose model (${delegate})…`);
          this.landmarker = await PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO', numPoses: 1, ...CONFIG.POSE,
          });
          this.delegate = delegate;
          return;
        } catch (e) { errors.push(`${modelAssetPath} [${delegate}]: ${e?.message || e}`); }
      }
    }
    console.error('Pose model load errors:', errors);
    throw new Error('Could not load the pose model. Check your internet connection (or place the model in /models).');
  }

  /** Returns {landmarks, worldLandmarks} for the first person, or null. */
  detect(video, timestampMs) {
    if (!this.landmarker) return null;
    const res = this.landmarker.detectForVideo(video, timestampMs);
    if (!res?.landmarks?.length || !res?.worldLandmarks?.length) return null;
    return { landmarks: res.landmarks[0], worldLandmarks: res.worldLandmarks[0] };
  }

  close() { try { this.landmarker?.close(); } catch { /* ignore */ } this.landmarker = null; this.loading = null; }
}
