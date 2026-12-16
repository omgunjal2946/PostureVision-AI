# Feature status — 3.0

| Feature | Status / verification |
|---|---|
| Nine-view dark/light UI, navigation | Implemented; browser-tested |
| Local startup independent of remote assets | Implemented; isolated Chromium tested with HTTPS requests blocked |
| Original live MediaPipe inference, calibration, classifier, timed alerts | Retained; core math tests passed; physical camera/model loading requires local verification |
| Relative-angle 3D model, front/profile/perspective, baseline wireframe | Implemented source; real WebGL rendering not verified here |
| Local SVG angle projection | Implemented; browser-tested with 3D unavailable; illustrative 2D projection, not full 3D |
| Session and rolling weighted scores | Implemented; unit tests |
| Correction episodes, interruption handling, duration tracking | Implemented; unit and simulator checks |
| Real-time deviation trace | Implemented; simulator tested; real camera verification pending |
| History, details, local persistence, CSV/JSON, print to PDF | Implemented; history, CSV and persistence logic tested; manual PDF print and detail verification advised |
| Analytics and period-filtered behavior, hourly heatmap | Implemented; core aggregation and browser filter tested |
| Preventive statistical reminder | Implemented; minimum 3 alerted sessions, median minus two minutes; unit tests |
| Rule-based personalized coach | Implemented; browser empty state tested; uses recorded history |
| Movement timer, voice feedback | Retained; timer tested; actual audio and voice require local check |
| Manual completion of timed movement breaks | Implemented; self-reported, no camera proof; manual verification pending |
| Self-reported workstation checklist | Implemented; browser-tested; only latest response stored |
| Bilateral arm-raise counter and live preview | Implemented; deterministic landmark state tests and permission failure tested; real movement verification pending |
| Offline examiner simulation | Implemented; browser-tested synthetic landmarks, timed alert, return to acceptable, export and data isolation |
| Separate example historical fixture | Implemented; deterministic illustrative records; not real measurements |
| Technical diagnostics | Implemented basic status, resolution and reference; FPS and inference profiling not implemented |
| Optional asset download script | Implemented but download not verified here; external assets not bundled |
| Guided calibration | Existing 30-frame median/stability rejection and progress retained; advanced onboarding/automatic camera-change detection not completed |
| Full digital-twin angle arcs, zoom and skeleton switches | Not completed; reference overlay and view presets implemented |
| Camera selection, separate multi-session profile handling | Not implemented |
| Dedicated goal/achievement module | Not implemented |
| Automatic break detection, exercise history | Not implemented |
| MongoDB, server auth, REST API, admin, multi-user separation | Not implemented; deliberately prioritize working local guest mode |
| LLM integration or trained prediction model | Not implemented; transparent local rule/heuristic system |
| Dedicated PDF generation library | Not implemented; print-friendly report via browser Save as PDF |
| HTTPS deployment / production security | Not implemented; local loopback server only |

No claims of medical diagnosis, exact 3D anatomical reconstruction, or clinical accuracy. Real-life accuracy is not measured by synthetic/unit tests.
