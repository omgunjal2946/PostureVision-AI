# Test report — PostureVision AI 3.2

| Suite | Actual result |
|---|---|
| `node tests/run-core.mjs` | 74 passed, 0 failed |
| Three-page workspace regression | Passed: startup, removed-route fallback, navigation, save and analytics |
| Included dependency-free desk-camera integration | Passed: nearby calibration control, hidden hips, head and shoulder corrections, recovery, camera stop |
| Browser smoke / advanced Playwright checks | Updated for 3.2; could not launch Chromium in this execution environment (missing executable) |
| Optional jsdom and Three.js dependency suite | Not executed |
| Physical webcam + actual MediaPipe inference | Not executed |
| Actual 3D rendering / appearance | Requires local visual verification |

The 3.0 browser results in `TEST_RESULTS.txt` are retained as prior-version evidence, not proof of the 3.2 layout. The 3.2 desk-camera test drives the real frame-processing pipeline and dashboard through a minimal DOM stub with synthetic landmarks, without a physical camera. Tests establish software behavior, not clinical accuracy.
