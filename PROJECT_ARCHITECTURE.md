# Architecture

## Layers

```mermaid
flowchart TD
    U[User / webcam] --> C[Camera manager]
    C --> P[MediaPipe pose landmarker]
    P --> L[Visibility and body coordinate frame]
    L --> M[Angles and One-Euro filter]
    M --> B[Personal calibration and classifier]
    B --> A[Timed alert manager]
    B --> S[Session statistics]
    B --> T[Behavior tracker]
    M --> V[Upper-body Three.js avatar or local Canvas illustration]
    A --> T
    A --> F[Beep and voice feedback]
    S --> H[Local session history]
    T --> H
    H --> I[Analytics and median heuristic]
    I --> Q[Rule-based coach and preventive reminder]
    H --> R[CSV JSON and print report]
    D[Labelled synthetic demo] --> E[Independent instances of same engine modules]
    E --> X[Separate simulated output and export]
```

## Components

- `main.js`: initialize essential UI and workspace, launch optional asynchronous visualization.
- `app.js`: orchestrate camera lifecycle and frame pipeline; `poseDetector.js`, `camera.js`, `overlay.js` handle acquisition and drawing.
- `landmarks.js`, `angles.js`, `orientation.js`, `filters.js`: mathematical measurements, body frame and visibility confidence; use world landmarks plus normalized visibility.
- `calibration.js`: per-metric medians, reject excessive sample spread, reference persistence.
- `classifier.js`, `alerts.js`: hysteresis and sustained alert timing; good/warning/incorrect/lost states.
- `session.js`, `intelligence.js`: duration accounting, weighted quality, event tracking, aggregated behavior, arm-raise state machine.
- `history.js`: validate and normalize bounded storage; `workspace.js`: navigation, persistence, preference controls and reports.
- `advanced.js`: analytics, coaching, assessment, exercise, diagnostics and isolated demo. `demo-body.js`: deterministic synthetic landmark source only.
- `model3d.js`: stylized procedural body controlled by relative torso/head angles; reference wireframe.
- `build-browser.py`: local modules become a classic JS bundle; `serve.py`: local HTTP, explicit JS/WASM MIME types and no cache.

## Use cases

```mermaid
flowchart LR
  G[Guest user] --> A[Start webcam]
  G --> B[Calibrate reference]
  G --> C[Monitor and correct]
  G --> D[Save session]
  G --> E[Review analytics and coach]
  G --> F[Exercise and breaks]
  G --> H[Export or delete records]
  G --> I[Run isolated demo]
```

## Sequence: sustained alert and correction

```mermaid
sequenceDiagram
    participant U as User
    participant C as Camera
    participant E as Pose engine
    participant T as Alert and behavior tracker
    participant H as Local history
    U->>C: Grant permission and start
    C->>E: Camera frame
    E->>E: Validate landmarks, compute angles, compare baseline
    E->>T: Incorrect state sustained
    T-->>U: Timed alert and correction suggestion
    U->>C: Change posture
    C->>E: New frames
    E->>T: Acceptable state
    T->>T: Record observed correction time
    U->>H: Save and finish
    H-->>U: Analytics and report
```

## Data model (local, not relational database)

```mermaid
erDiagram
    SESSION ||--o{ POSTURE_EVENT : records
    SESSION ||--o{ HOURLY_SEGMENT : aggregates
    SESSION ||--o{ DEVIATION_SUMMARY : records
    SESSION {
        string id PK
        number startedAt
        number endedAt
        number goodMs
        number warningMs
        number badMs
        number lostMs
        number uncalibratedMs
        number firstAlertMs
        number bestStreak
    }
    POSTURE_EVENT {
        string key
        number detectedMs
        number alertMs
        string outcome
        number responseMs
    }
    HOURLY_SEGMENT {
        number hour
        number goodMs
        number warningMs
        number badMs
    }
    DEVIATION_SUMMARY {
        string metric
        number durationMs
    }
```

Calibration and preferences are separate local keys. The diagram is conceptual; there is no MongoDB/REST service in this build. A future backend could store separate user-owned calibration, session, event and exercise records using authorization and password hashing. Do not present proposed endpoints as implemented.

## Mathematical model

MediaPipe supplies normalized image landmarks and estimated world landmarks. Use the shoulder axis, vertical and cross products to construct a person-relative frame. Project the torso and head vectors on forward/lateral and upward axes; `atan2(horizontal, vertical)` gives a signed inclination in degrees. The exact conventions are in `ENGINE_REFERENCE.md` and `angles.js`. Subtract the median reference measurement for each metric. Low-confidence values are unavailable for classification. One-Euro filtering uses adaptive low-pass smoothing: more smoothing at rest and less during motion. Classification enters incorrect at the threshold and exits below 85% of threshold; warning starts at 60%. Timed alerts wait for the configured sustained interval.

Session quality weights warning duration at 0.5 and excludes nonclassified time. Corrections use the timestamp difference from first alert to acceptable state; lost tracking interrupts rather than proving correction. The historical reminder uses median first-alert time from at least three alerted sessions with a two-minute lead. It does not estimate disease risk or use a trained prediction model.
