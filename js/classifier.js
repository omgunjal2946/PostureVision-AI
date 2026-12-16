/**
 * classifier.js - GOOD / WARNING / INCORRECT / TRACKING_LOST with hysteresis.
 *
 * Input: deviations (degrees away from the saved reference) of the measurements that are
 * reliable enough to use. The largest one decides the state:
 *   INCORRECT : enters at >= threshold, leaves only when below 85 % of it (no flicker)
 *   WARNING   : >= 60 % of the threshold
 *   GOOD      : otherwise
 */
import { CONFIG } from './config.js';

export const STATUS = { GOOD: 'GOOD', WARNING: 'WARNING', INCORRECT: 'INCORRECT', LOST: 'TRACKING_LOST' };

const TEXT = {
  sideShoulder: { pos: ['Your shoulders are uneven relative to your reference.', 'Relax both shoulders and bring them back to a comfortable, level position.'], neg: ['Your shoulders are uneven relative to your reference.', 'Relax both shoulders and bring them back to a comfortable, level position.'] },
  forward: { pos: ['You are leaning forward.', 'Move your torso back toward your saved comfortable upright position.'], neg: ['You are leaning backward.', 'Sit up and bring your back forward a little.'] },
  side: { pos: ['Your upper body is leaning to your right.', 'Re-centre your weight over both hips.'], neg: ['Your upper body is leaning to your left.', 'Re-centre your weight over both hips.'] },
  neckForward: { pos: ['Your head has moved forward.', 'Gently bring your head back toward your shoulders and look straight ahead.'], neg: ['Your head is tilted back.', 'Lower your chin slightly.'] },
  neckSide: { pos: ['Your head is tilting to your right.', 'Bring your head gently back to level, without twisting your neck.'], neg: ['Your head is tilting to your left.', 'Bring your head gently back to level, without twisting your neck.'] },
};

export class PostureClassifier {
  constructor() { this.reset(); }
  reset() { this.bad = false; }

  /** @param items [{key, delta}] reliable deviations; empty => tracking lost */
  update(items, thresholdDeg) {
    if (!items.length) { this.bad = false; return { status: STATUS.LOST, maxDelta: null, issues: [] }; }
    const c = CONFIG.CLASSIFY;
    const maxDelta = Math.max(...items.map((i) => Math.abs(i.delta)));
    if (this.bad) { if (maxDelta < thresholdDeg * c.releaseFraction) this.bad = false; }
    else if (maxDelta >= thresholdDeg) this.bad = true;

    let status = STATUS.GOOD;
    if (this.bad) status = STATUS.INCORRECT;
    else if (maxDelta >= thresholdDeg * c.warningFraction) status = STATUS.WARNING;

    // Messages for every measurement that is at least in the warning range, worst first.
    const issues = items
      .filter((i) => Math.abs(i.delta) >= thresholdDeg * c.warningFraction)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .map((i) => ({ key: i.key, delta: i.delta, text: TEXT[i.id === 'sideShoulder' ? 'sideShoulder' : i.key][i.delta >= 0 ? 'pos' : 'neg'] }));
    return { status, maxDelta, issues };
  }
}
