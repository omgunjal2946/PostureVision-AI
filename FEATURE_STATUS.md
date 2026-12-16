# Feature status — 3.3

| Feature | Status / verification |
|---|---|
| White three-page navigation | Implemented; static checks and navigation integration test passed |
| Local startup independent of remote assets | Implemented; isolated Chromium tested with HTTPS requests blocked |
| Live camera framing checks and visual guide brackets | Implemented; synthetic unit and desk-camera integration checks passed; real webcam and visual appearance not yet verified |
| Original live MediaPipe inference, calibration, classifier, timed alerts | Retained; core math tests passed; physical camera/model loading requires local verification |
| Clothed upper-body 3D avatar, front/profile/perspective, reference guide | Implemented source; real WebGL rendering not verified here |
| Local Canvas upper-body illustration | Implemented; offline rendering retest pending; illustrative, not full 3D |
| Session and rolling weighted scores | Implemented; unit tests |
| Correction episodes, interruption handling, duration tracking | Implemented; unit and synthetic pipeline checks |
| Real-time deviation trace | Implemented; synthetic pipeline tested; real camera verification pending |
| History, details, local persistence, CSV/JSON, print to PDF | Implemented; history, CSV and persistence logic tested; manual PDF print and detail verification advised |
| Analytics and period-filtered behavior, hourly heatmap | Implemented; core aggregation and browser filter tested |
| Preventive statistical reminder | Implemented; minimum 3 alerted sessions, median minus two minutes; unit tests |
| Voice feedback | Implemented; actual voice requires local check |
| Optional asset download script | Implemented but download not verified here; external assets not bundled |
| Guided calibration | Camera-side button, reliable 30-frame median/stability rejection and progress; advanced onboarding/automatic camera-change detection not completed |
| Full digital-twin angle arcs, zoom and skeleton switches | Not completed; reference overlay and view presets implemented |
| Camera selection, separate multi-session profile handling | Not implemented |
| Dedicated goal/achievement module | Not implemented |
| Automatic break detection, exercise history | Not implemented |
| MongoDB, server auth, REST API, admin, multi-user separation | Not implemented; deliberately prioritize working local guest mode |
| LLM integration or trained prediction model | Not implemented; transparent local rule/heuristic system |
| Dedicated PDF generation library | Not implemented; print-friendly report via browser Save as PDF |
| HTTPS deployment / production security | Not implemented; local loopback server only |

No claims of medical diagnosis, exact 3D anatomical reconstruction, or clinical accuracy. Real-life accuracy is not measured by synthetic/unit tests.

3.3 core, framing, navigation and simulated desk-camera tests passed. Earlier browser checks refer to 3.0; Chromium was unavailable for a complete 3.3 rerun. See TEST_REPORT.md.
