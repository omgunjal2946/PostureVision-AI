/**
 * overlay.js - skeleton drawn over the webcam. The <canvas> and <video> are both mirrored by CSS
 * (selfie view), so drawing in raw image coordinates stays perfectly aligned.
 */
import { SKELETON, effectiveVisibility } from './landmarks.js';

export class SkeletonOverlay {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas?.getContext?.('2d') || null; }
  clear() { if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }
  draw(lm, video, color = '#62e4c5') {
    const ctx = this.ctx; if (!ctx) return;
    const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = Math.max(2, w / 300); ctx.strokeStyle = color; ctx.fillStyle = '#f3fffb';
    const ok = (i) => effectiveVisibility(lm[i]) > 0.35;
    for (const [a, b] of SKELETON) {
      // Monitor the visible head and shoulders; do not draw lower-body guesses.
      if (a >= 23 || b >= 23) continue;
      if (!ok(a) || !ok(b)) continue;
      ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
    }
    for (const i of [0, 7, 8, 11, 12, 13, 14, 15, 16]) {
      if (!ok(i)) continue;
      ctx.beginPath(); ctx.arc(lm[i].x * w, lm[i].y * h, Math.max(3, w / 190), 0, Math.PI * 2); ctx.fill();
    }
  }
}
