# PostureVision — AI-Based Smart Posture Monitoring (webcam only)

A browser application that watches your sitting posture through an ordinary laptop webcam, measures
four posture angles with **MediaPipe Pose Landmarker (3D world landmarks)**, classifies your posture
automatically, shows it on a **Three.js 3D model**, and **beeps** (Web Audio API) when poor posture
lasts longer than a time you choose.

No Arduino / ESP32 / MPU6050 / wearable sensor. No simulated or random values. You never select a
posture or a camera view — the viewing angle is estimated automatically.

---

## 1. Run it

1. **Extract** the ZIP (right-click → *Extract All*). You get a folder `PostureVision/`.
2. Open **VS Code** → *File → Open Folder…* → choose `PostureVision`.
3. Install the **Live Server** extension (Ritwick Dey) if you do not have it.
4. Right-click `index.html` → **Open with Live Server** (Chrome or Edge recommended).
5. When the browser asks, click **Allow** for the camera.

Alternative without VS Code: open a terminal in the folder and run `python -m http.server 8000`
(Windows: `py -m http.server 8000`), then open <http://localhost:8000>.

> Do **not** double-click `index.html`: browsers block the camera and ES modules on `file://`.
> The first run needs the internet (Three.js, MediaPipe and the ~6 MB pose model are downloaded from CDNs).
> For offline use see `models/README.txt`.

**Camera permission problems:** click the camera/lock icon in the address bar → *Allow*, then press
*Start Camera* again. If the message says the camera is "in use", close Zoom/Teams/other tabs.

## 2. Use it (in this order)

1. **Start Camera.** Sit so your **head and shoulders** are clearly visible, in good light.
2. Watch the **Camera analysis** panel: skeleton overlay, automatic *Orientation* (FRONT / DIAGONAL / SIDE)
   and *Tracking confidence*.
3. Sit comfortably upright → **Save Reference Posture** → stay still ~1 second (30 frames are averaged).
   The reference is rejected if you move or if too few body parts are visible, and is remembered after reload.
   *Posture checks and alerts only start once a reference exists* — before that the status says
   “CALIBRATION NEEDED” (camera mounting angle makes raw angles meaningless without a baseline).
4. Choose **Alert after** (2–30 s) and the **Deviation threshold** (5°–30°).
5. Move. Statuses: **GOOD POSTURE**, **WARNING** (≥ 60 % of threshold), **INCORRECT POSTURE** (≥ threshold),
   **TRACKING LOST**. While incorrect, the *Alert status* bar counts down; at 0 you get the beep + red banner.

### Test the four measurements
The preview is mirrored like a mirror: your right side is on the right of the screen. Positive = **forward / your right**.

| Reading | Do this | Expected | Needs |
|---|---|---|---|
| Forward tilt | Lean your upper body towards the screen | **+** | Hips in view *or* a side-on camera. Face-on without hips it is **N/A** by design |
| Torso side tilt | Lean to your right / left | **+ / −** | Front or diagonal view (N/A in pure profile) |
| Neck forward bend | Push your head forward (chin out) | **+** | Head + shoulders; works in all views |
| Neck side tilt | Tilt your right ear towards your right shoulder | **+** | Both ears visible (front/diagonal) |

Cards show **N/A** (with the reason) when a value cannot be measured, and **≈ value / “low confidence”**
when it is shown but not trusted enough to trigger alerts. **0.0° is never printed for a missing value.**

### Verifying signs (do this once on your own webcam)
MediaPipe's depth axis convention cannot be confirmed without a real camera. After calibrating, lean
forward: *Forward tilt* must become **positive**. If it is negative, set `SIGN.forward: -1` in `js/config.js`
(same for `side`, `neckForward`, `neckSide`). The 3D model follows automatically.

### Test the audio
* **Test Beep** (Alert settings) plays the alert sound and works even with the camera off.
* The first click anywhere on the page unlocks browser audio; *Start Camera* also unlocks it.
* The timed alert calls exactly the same function. If the browser still blocks sound, the panel says
  “Audio blocked — click Test Beep once” instead of failing silently.
* To demo quickly: set *Alert after* = 2 s, lower the threshold to 8°, lean and hold.

---

## 3. How it works (for the report)

```
webcam frame → MediaPipe Pose Landmarker → landmark visibility check
  → body frame from 3D shoulder line → orientation (front/diagonal/side)
  → 4 angles + confidence → One-Euro filter → compare with reference
  → classifier (hysteresis) → alert timer → beep / dashboard / 3D model / statistics
```

| File | Responsibility |
|---|---|
| `js/camera.js` | start/stop webcam, release tracks, permission / disconnect errors |
| `js/poseDetector.js` | MediaPipe init (local model → CDN; GPU → CPU fallback) and detection |
| `js/landmarks.js` | indices, vector maths, visibility rules (off-frame ⇒ invisible) |
| `js/orientation.js` | automatic yaw + FRONT/DIAGONAL/SIDE with hysteresis and dwell time |
| `js/angles.js` | the four measurements + per-measurement confidence |
| `js/filters.js` | One-Euro filter (steady when still, quick when moving) |
| `js/calibration.js` | 30-frame median reference, rejection rules, persistence |
| `js/classifier.js` | GOOD / WARNING / INCORRECT / TRACKING LOST + correction messages |
| `js/alerts.js` | duration timer, reset rules, cool-down |
| `js/audio.js` | Web Audio unlock/resume + multi-tone beep |
| `js/session.js` | statistics from valid tracking only |
| `js/dashboard.js`, `js/overlay.js`, `js/model3d.js` | UI, skeleton drawing, Three.js model |
| `js/app.js` | wires everything together (the per-frame pipeline) |

### Coordinate conventions and formulas
MediaPipe world landmarks: metres, origin at the hip centre, **x right, y down, z depth (smaller = nearer)**.
A person-attached axis system is built from the 3D shoulders:

* `up` u = (0,−1,0); `left` r = horizontal unit vector right-shoulder → left-shoulder; `forward` f = r × u.
* Torso vector t = hip-centre → shoulder-centre. Head vector h = shoulder-centre → ear-centre. e = right ear → left ear.
* **Forward tilt** = atan2(t·f, t·u) (+ forward)
* **Side tilt** = atan2(−t·r, t·u) (+ to your right); without visible hips the **shoulder-line roll** atan2(a·u, a·r) is used (a = right→left shoulder)
* **Neck forward bend** = atan2(h·f, h·u) (+ head forward). In profile only one ear is seen; it is shifted by half a head width to the head centre.
* **Neck side tilt** = head roll atan2(e·u, e·r) (+ tilt to your right)

Because f and r come from the person's own shoulders, the same formulas hold for front, diagonal and side views.
What changes with the view is **reliability**, encoded as a confidence: depth-type angles (forward) are weaker face-on
(factor 0.55 + 0.45·sin yaw), side-type angles weaker in profile (factor cos yaw), and torso angles are
unavailable when the hips are outside the picture (the network only guesses them). Shoulder-line tilt and reliable head measures can still be used. Constant camera tilt cancels
out because everything is compared with **your** saved reference, not with an absolute zero.

Orientation yaw = angle of the 3D shoulder line away from the image plane (0° facing the camera, 90° profile),
raised when one ear is hidden; shown for information only.

## 4. Verification status (be honest in your viva)

**Implemented and covered by the listed automated tests (see TEST_REPORT.md for actual executed suites):**
JavaScript syntax; HTML ids ↔ JS references; CSS classes; angle formulas recover known angles exactly at
0/20/45/60/90° yaw using synthetic skeletons; sign conventions; N/A instead of 0 for missing data; orientation
hysteresis; filter jitter/lag; classifier hysteresis; alert timer start/reset/cool-down; calibration averaging
and rejection; session statistics; the complete pipeline in a simulated page (calibrate → lean → timed alert calls
the real audio function → recover → tracking lost); the 3D scene graph's rotation directions; all files serve over HTTP.

**NOT verified here (needs your real webcam/browser — I had no camera, speakers, GPU or CDN access):**
* MediaPipe's real landmark quality, depth accuracy and the z-axis sign (see *Verifying signs*).
* Actual **sound** from the speakers (Web Audio was tested with a mock; the code path is correct and
  reports blocked audio, but you must press *Test Beep* once on your machine).
* Visual appearance/layout in a real browser and WebGL rendering of the 3D model.
* Download of MediaPipe/Three.js/model from the CDNs.

## 5. Known limitations
* A single webcam cannot measure every depth-related angle equally well. Face-on, **forward tilt of the torso is weak**
  (and N/A when the hips are not visible); use a diagonal/side camera position to measure it. Neck forward bend
  works from head/shoulders in every view.
* Keep the camera fixed after calibration; changing the camera angle or your distance needs a new reference.
  If you rotate your body more than ~30° from the calibration angle, recalibrate.
* Loose clothing, strong backlight, or a partly visible body reduce accuracy.
* Values are estimates, **not clinical measurements**. PostureVision gives posture-awareness hints only and never diagnoses.
* Only one person (the most prominent) is tracked.

## 6. Changes from your previous version (root causes fixed)
| Problem | Cause | Fix |
|---|---|---|
| Readings stuck at 0 | Half the angles were hard-coded `0`; display started at `0.0°` | Four real measurements; N/A + reason when unavailable |
| “Only face & shoulders” | Code demanded visible **hips** before measuring anything | Only shoulders are required; hips improve torso angles |
| Wrong/jumpy angles | 2D pixel maths without aspect correction, `Math.abs` removed direction | 3D world landmarks, body-frame vectors, signed angles, One-Euro filter |
| Orientation flicker/jumps | Per-view baselines swapped on every label change | One body-frame maths for all views, smoothed yaw, hysteresis + dwell |
| No beep | AudioContext created after slow awaits, `resume()` not awaited, one quiet tone, no test | Unlock inside clicks, awaited resume, 5-tone loud beep, Test Beep, honest error messages |
| 3D model | Torso rotated backwards; hardware “sensor puck” in the mesh | Corrected axes, face cues, puck removed, driven by measurements |
