# Examiner demo (8–10 minutes)

1. Open Overview and explain the target audience: students and computer users. State the problem: awareness of repeated posture deviation and response to reminders, not diagnosis.
2. Show Live Monitor. Explain camera privacy and the calibrated reference. Start camera, grant permission, wait for model readiness. Open Settings, save reference while sitting comfortably; return to monitor.
3. Demonstrate a comfortable brief forward neck/torso deviation. Observe angles, confidence and classification. Wait for sustained alert, then return to the baseline. Show the correction-event timeline and rolling score. Stop if uncomfortable; do not force exaggerated movement.
4. Demonstrate digital twin view presets and reference overlay. If WebGL is unavailable, explain the fallback projection.
5. Save session, open Analytics. Show actual session, duration breakdown, weighted quality, event timeline, details and report print. The prediction panel may correctly say insufficient evidence.
6. Open Examiner Demo. Explicitly say this is synthetic. Start Baseline, switch Forward neck, wait 2 seconds plus filtering time, then return Baseline. The real classifier and alert state machine execute on generated landmarks. Show measured response. Load example history to demonstrate the median rule. Real records remain separate.
7. Open coach, ask about common deviation or score. Explain the rule-based engine is offline and data-aware. Show assessment checklist and arm-raise counter if camera works. Finish exercise to release camera.
8. Open diagnostics. Explain software layers, model limits and tests. Export a report or JSON if asked. Close with next steps: physical validation, database authentication and optional trained prediction.

## Fallback if webcam or internet fails

Keep Python server running. Use the labelled Examiner demo, show real engine processing of synthetic coordinates, sample history and separate exports. Never imply simulated values are measurements of the examiner. Show the tested UI and source modules. Do not disable Windows security.
