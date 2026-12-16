/**
 * camera.js - webcam lifecycle: start, stop, errors, disconnection.
 */
export function describeCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'Camera permission was denied. Click the camera/lock icon in the address bar, allow the camera, then press Start Camera again.';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No camera was found. Connect a webcam and try again.';
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'The camera is in use by another application (Zoom, Teams, another tab...). Close it and try again.';
  if (name === 'SecurityError') return 'Camera access needs HTTPS or localhost. Open the project with Live Server or a local web server, not by double-clicking index.html.';
  return err?.message ? `Could not start the camera: ${err.message}` : 'Could not start the camera.';
}

export class CameraManager {
  constructor(videoEl, { onDisconnect } = {}) {
    this.video = videoEl; this.onDisconnect = onDisconnect; this.stream = null;
  }
  get running() { return !!this.stream; }

  async start() {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      const e = new Error('getUserMedia unavailable'); e.name = 'SecurityError'; throw e;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (err) {
      if (err?.name === 'OverconstrainedError') stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      else throw err;
    }
    this.stream = stream;
    stream.getVideoTracks().forEach((t) => t.addEventListener('ended', () => { if (this.stream === stream) this.onDisconnect?.(); }));
    this.video.srcObject = stream;
    try { await this.video.play(); } catch (e) { this.stop(); throw e; }
  }

  /** Releases every track so the camera light turns off. */
  stop() {
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.pause?.();
    this.video.srcObject = null;
  }
}
