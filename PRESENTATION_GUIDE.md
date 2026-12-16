# Presentation guide

Suggested title: PostureVision AI — Intelligent Ergonomic Monitoring, Behavioral Analytics & Preventive Wellness.

**Opening:** Many people study or work at computers for long periods. A reminder alone does not tell us which deviations recur or whether a user responds. Our prototype combines webcam pose estimation, a personal baseline, feedback and local behavioral analytics to improve awareness.

## Suggested slide structure
1. Title and team details (add your actual names and PRNs).
2. Real-world problem and target users.
3. Objective and scope: ergonomic awareness, not diagnosis.
4. System architecture (see PROJECT_ARCHITECTURE.md).
5. AI pipeline: MediaPipe landmarks → angles → filter → calibrated deviations → classifier.
6. Digital twin and live monitoring.
7. Behavioral analysis: correction episodes and weighted score.
8. Preventive median heuristic and contextual live feedback.
9. Local privacy, history and reports.
10. Testing results, live demo, limitations and future scope.

## Innovation statement
The key contribution is the closed feedback loop: measure a personalized deviation, issue a timed reminder, observe the return to acceptable posture and retain the measured response for trend analysis. A transparent historical heuristic can suggest a preventive movement break when there is sufficient recorded evidence. This is not a clinical outcome claim.

## Explain the math simply
The AI estimates landmarks; geometry calculates body inclinations relative to the camera/person frame. Calibration sets a reference. If a deviation exceeds a configured threshold for a sustained duration, the system alerts. Our quality metric weights good time fully and warning time half. A correction time is measured from first alert until the state returns to acceptable. A historical median is less sensitive to extreme first-alert times than a mean.

## Before entering the exam room
- Extract and run the ZIP in a fresh folder. Confirm all navigation works and Workspace ready appears.
- Test real camera permissions, actual MediaPipe download, 3D rendering, calibration, sound and stopping camera on your own PC. Test with internet off only after the optional offline asset setup is verified.
- Keep a genuine saved session and screenshots of a previously verified live run available if the camera fails.
- Save at least one real session if practical. Do not fabricate or merge historical results.
- Read FEATURE_STATUS.md and VIVA_QUESTIONS.md. Avoid claiming unimplemented backend, trained ML or clinical accuracy.
