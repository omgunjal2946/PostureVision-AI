# Test report — PostureVision AI 3.0

Environment: Node.js core tests and Python Playwright with local Chromium. The browser tests use an isolated HTML document, a simulated browser-storage implementation and explicit camera-permission denial; they do not exercise a physical webcam. The advanced test blocks HTTPS assets to verify fallback behavior.

| Suite | Actual result |
|---|---|
| `node tests/run-core.mjs` | 71 passed, 0 failed |
| `python tests/browser-smoke.py` | 14 PASS checks |
| `python tests/advanced-browser.py` | 20 PASS checks |
| Optional integration and Three.js dependency suite | Not executed |
| Physical webcam + actual MediaPipe model | Not executed |
| Actual Three.js/WebGL rendering and baseline overlay | Not executed |
| Offline asset download script | Not executed against remote sources |
| Edge / Windows-specific compatibility | Requires user verification |

The browser suite tested actual click handlers, navigation, theme, threshold, timer, session save (injected test measurements), CSV export, clear history, camera-denial error, synthetic landmark classification, sustained alert and measured return, labelled demo export, real/demo separation, period filter and exercise-permission handling. No uncaught JS errors were recorded in those runs.

See `TEST_RESULTS.txt` for captured output. These results establish software behavior on test inputs, not medical accuracy or production readiness.
