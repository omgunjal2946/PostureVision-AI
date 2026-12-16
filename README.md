# PostureVision AI 3.1

**Intelligent ergonomic monitoring, behavioral analytics and preventive wellness.** A local-first computer-vision academic prototype. Not a medical device, diagnostic system or validated clinical assessment.

## Quick start (Windows 10/11)

1. Extract the ZIP into a new folder. Open `PostureVision_AI_3.0` (the folder containing `index.html`, `serve.py` and `js`).
2. Open File Explorer's address bar, type `cmd`, press Enter.
3. Run `python serve.py 8000` (or `py serve.py 8000`). No unsigned batch file, Node installation, MongoDB or account is needed for guest mode.
4. Open **http://127.0.0.1:8000/** in Chrome or Edge. If port 8000 is busy, use `python serve.py 8001` and open the corresponding address. Stop previous server with Ctrl+C. If an earlier version is cached, press Ctrl+F5.
5. Keep the server window open. Look for **Workspace ready** in the top bar.
6. Open **More tools → Practice demo** to test the complete simulated feedback loop without webcam permission or network access. Click Baseline posture, Forward neck, wait for a sustained alert, then Baseline posture. Load example history to illustrate the statistical reminder. Example and live records are never combined.
7. For live monitoring, connect to the internet, select Live monitor, Start camera, allow access, and wait for the AI model. Use **Save reference posture** immediately below the camera (30 frames); keep a comfortable reference position. Then vary your position briefly, read the specific correction guidance above the camera and return toward the reference. **Save & finish** beside the camera stops monitoring and stores the classified session. A new reference is required once after upgrading to 3.1; previous session history is preserved. To pause, stop the camera; start it again to resume the unsaved session.

## Preparing for an offline presentation

The application UI, local storage, statistical analysis and synthetic demo work offline. **Real webcam inference and the Three.js model require the pinned third-party assets.** They are not included in this ZIP. On an internet-connected computer optionally run `python prepare-offline.py` (or `py prepare-offline.py`). This attempts to download the pinned model, ESM libraries, WASM files and licenses into `models/` and `vendor/`. The download/setup route could not be verified in the development environment; verify that it succeeds on your laptop and test live inference with Wi-Fi off before relying on it. CDN fallback remains enabled. If 3D fails, a local upper-body Canvas illustration remains visible. Demo mode is separate and does not simulate a physical camera.

## What is included

- White, monitor-first workspace with just Monitor, Session history and Settings as primary navigation. Extra tools remain available in the collapsed More tools menu.
- Existing MediaPipe Pose Landmarker (33 landmarks), camera orientation detection, calibrated torso/head angles, One-Euro smoothing, confidence filtering and timed alerts.
- Clothed upper-body Three.js avatar (head, neck, shoulders and chest), reference guide and front/profile/perspective presets. A local shaded Canvas illustration works without Three.js or a network. Only reliable relative angles drive the avatar; it is not a reconstruction of the person.
- Weighted session score and rolling 60-second score, deviation trace, correction episode timeline, good-posture streak, voice alerts and movement timer.
- Local history including events, deviations, hourly classified durations, correction time and score; details dialog, CSV and JSON export, print/save PDF via browser.
- Analytics: weighted score, event corrections, most frequent deviation, hourly heatmap, last 7 session chart, selected-period behavioral statistics. The archive and its original summary show all sessions; behavioral period filters change the behavioral panel and overview/coach.
- A transparent historical first-alert median heuristic, requiring at least three sessions with recorded sustained alerts. Local context-aware coach, self-reported ergonomic assessment, a single camera-based bilateral arm raise counter.
- Offline, explicitly simulated landmark engine demo and example historical fixture. No synthetic data enters real history.
- Technical diagnostics, test scripts and presentation materials.

## Desk camera limits

A typical webcam need only see the head, neck, and shoulders. When hips are off-screen, hip-based torso angles show N/A rather than using the model's guessed hips. Shoulder-line tilt and reliable head measurements remain usable. Front-view forward-depth estimates are less reliable than a diagonal view. Feedback compares visible measurements with your personal reference, not a clinician-validated ideal. A reference must be saved before posture scores or corrective alerts.

## Design and data

Live video frames are processed locally. No images or video are stored. `localStorage` stores calibration, preferences and up to 500 session summaries. This is not encrypted per-user storage or a multi-user system. Anyone with access to the same browser profile may access those records. Export and delete records from Analytics. A reset calibration button is available in Settings. Browser storage may be cleared by the browser or user. The system cannot track reliably in a hidden/suspended tab; monitoring requires an active browser and camera.

Quality = 100 × (good + 0.5 × warning) / (good + warning + incorrect). Tracking lost and uncalibrated duration are excluded. The legacy acceptable percentage still counts warnings as acceptable and is explicitly labeled. A correction episode begins with a sustained deviation, records its first alert, and ends when classified posture returns to acceptable; lost tracking marks an interruption, not a successful correction. Multiple alerts in the same episode are not multiple corrections. The observed correction rate uses all recorded alert episodes; interrupted/open events are not successes. Deviation durations may overlap because multiple deviations can occur simultaneously. Prediction uses median time to first alert across at least 3 alerted sessions minus a 2-minute lead; it is a heuristic, not a trained model or clinical risk estimate. No prediction is generated before enough evidence exists.

## Tests and development

- `node tests/run-core.mjs` – dependency-free core and static checks.
- `python build-browser.py` – rebuild the shipped bundle after modifying source modules.
- `python tests/browser-smoke.py` and `python tests/advanced-browser.py` – optional Playwright/Chromium tests. Install Playwright and Chromium separately; set `CHROMIUM_PATH` if not `/usr/bin/chromium`. Browser tests load an isolated HTML document and use simulated storage, not the physical webcam or live HTTP integration.
- `npm install` then `npm test` – optional dependency-based integration and Three.js test suite. Not executed in this build environment because dependency installation was unavailable.
- See `TEST_REPORT.md` and `FEATURE_STATUS.md` for the exact verification boundary.

## Troubleshooting

- All controls unresponsive: verify `Workspace ready`, use the included server, refresh Ctrl+F5, and check Chrome DevTools Console (Ctrl+Shift+J). The supplied classic bundle initializes core UI before external modules.
- Camera denied: click the address-bar permission control, permit camera, close Zoom/Teams if necessary, retry.
- AI loading fails: check internet or try the optional offline asset setup. Demo mode remains usable.
- 3D unavailable: check network/WebGL, reload; use the local angle projection.
- Do not disable Windows Smart App Control. Use the Python terminal command rather than a batch file.

See `ENGINE_REFERENCE.md` for original math and engine design, and `PROJECT_ARCHITECTURE.md` for the new modules.
