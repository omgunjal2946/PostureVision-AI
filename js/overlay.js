/**
 * overlay.js - skeleton drawn over the webcam. The <canvas> and <video> are both mirrored by CSS
 * (selfie view), so drawing in raw image coordinates stays perfectly aligned.
 */
import { SKELETON, effectiveVisibility } from './landmarks.js';
import { FRAME_MARGIN } from './framing.js';

export class SkeletonOverlay {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas?.getContext?.('2d') || null; }
  clear() { if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }
  draw(lm, video, color = '#62e4c5', guide = null) {
    const ctx = this.ctx; if (!ctx) return;
    const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    // Draw brackets in native video pixels, so they stay aligned with the
    // actual video even when it is letterboxed or mirrored.
    if (guide) {
      const x=w*FRAME_MARGIN.x, r=w*(1-FRAME_MARGIN.x), y=h*FRAME_MARGIN.top, b=h*FRAME_MARGIN.bottom;
      const len=Math.min(w,h)*.065;
      ctx.save(); ctx.strokeStyle=guide.tone==='good'?'#62e4c5':guide.tone==='watch'?'#ffc96b':'#e5e7eb';
      ctx.lineWidth=Math.max(2,w/220); ctx.lineCap='round';
      for (const [px,py,dx,dy] of [[x,y,1,1],[r,y,-1,1],[x,b,1,-1],[r,b,-1,-1]]) {
        ctx.beginPath();ctx.moveTo(px+dx*len,py);ctx.lineTo(px,py);ctx.lineTo(px,py+dy*len);ctx.stroke();
      }
      ctx.restore();
    }
    if (!lm) return;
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
