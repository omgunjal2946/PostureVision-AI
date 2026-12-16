# Technical viva — 35 short questions

1. **What is PostureVision?** A webcam-based ergonomic-awareness prototype that detects personal posture deviations, provides feedback and records behavioral metrics.
2. **Who can use it?** Students, computer users and office workers interested in posture awareness.
3. **What is MediaPipe?** A framework providing a pretrained pose-landmark model and browser inference tools.
4. **How many pose landmarks?** The pose model returns 33 body landmarks per detected person.
5. **Which landmarks matter most here?** Shoulders, hips, ears and nose for the upper-body measurements; wrists for arm raises.
6. **Why world landmarks?** They provide estimated three-dimensional coordinates useful for relative angle calculation; they are not a direct anatomical measurement.
7. **How are angles calculated?** Project a body vector onto vertical and horizontal axes and use atan2 to calculate signed inclination.
8. **Why calibration?** Users and camera setups differ; the reference captures a comfortable personal baseline.
9. **How is calibration made stable?** Multiple valid frames, per-metric median and rejection of large sample spread.
10. **Why median rather than a single frame?** Median is less sensitive to outliers and measurement jitter.
11. **What is confidence?** The system uses landmark visibility and geometric reliability to decide whether readings are trustworthy.
12. **Why show N/A?** Unreliable values should not be mistaken for zero-angle or good posture.
13. **What is One-Euro filtering?** Adaptive low-pass filtering that smooths slow signals while responding more quickly to movement.
14. **What is hysteresis?** Different enter/exit thresholds reduce oscillation near a decision boundary.
15. **What are the posture states?** Good, warning, incorrect, tracking lost, plus uncalibrated monitoring.
16. **Why use a sustained alert?** Short movements are normal; waiting reduces nuisance alerts.
17. **What is a digital twin here?** A generic upper-body avatar driven by reliable calibrated head/shoulder/torso changes; it does not reconstruct the person or infer unseen hips or legs.
18. **Why a reference wireframe?** It visually compares the current relative-angle model with a neutral baseline.
19. **How is session quality calculated?** 100 × (good time + half warning time) / classified time.
20. **Why exclude tracking-lost duration?** No valid posture is observed during those intervals, so including it would bias the metric.
21. **How do you track correction?** Record the first sustained alert and measure elapsed time until posture becomes acceptable again.
22. **What if tracking is lost after an alert?** Mark the episode interrupted, not corrected.
23. **Why count distinct episodes?** Repeated alerts during one deviation should not inflate the number of independent corrections.
24. **What is behavioral analytics?** Summarizing measured durations, deviations, response times and hourly quality across recorded sessions.
25. **How does predictive assistance work?** Use median time to first sustained alert from at least three alerted sessions, minus a two-minute lead.
26. **Is the prediction trained ML?** No. MediaPipe is pretrained AI; the preventive heuristic is transparent statistical logic.
27. **How is corrective feedback generated?** The classifier maps reliable calibrated deviations to specific guidance.
28. **Does feedback use an LLM?** No. MediaPipe estimates pose landmarks; deterministic measurement and classification logic generates the correction.
29. **Why only three pages?** The workspace focuses on monitoring, genuine session history and alert/calibration settings.
30. **Where are records stored?** Browser localStorage in guest mode; only measurements and events, not webcam footage.
31. **Why no database?** A local-first demo is easier to run without internet; multi-user backend is future work in this release.
32. **How is the pipeline tested?** Synthetic landmark inputs in automated tests exercise the actual angle, filter, classifier and alert modules separately from user sessions.
33. **What tests were run?** Core math, storage, behavior and static tests plus isolated Chromium navigation, simulation, export and failure-handling checks. Physical webcam tests were not run here.
34. **What are the limitations?** Occlusion, lighting, camera position and monocular estimation affect accuracy; real WebGL/model loading needs local verification. It is not a clinical assessment.
35. **What is future scope?** Physical validation, secure multi-user backend, additional guided movements, more calibrated features and evidence-based predictive model evaluation.
