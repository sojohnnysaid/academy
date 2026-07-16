# Spike 01 — SCORM 2004 player (scorm-again)

**Question:** Can scorm-again play a real SCORM 2004 package in an iframe,
fire commits we persist server-side, and resume from saved state?

## How it works

- `content/` — drop any extracted SCORM 2004 sample package here
  (sample content was removed from the repo)
  SCORM 2004 (3rd Ed.) sample package, extracted.
- `player.html` — mounts scorm-again's `Scorm2004API` as
  `window.API_1484_11` (autocommit every 10s), loads the course launch page
  in an iframe, restores saved CMI (`entry: resume`) on load.
- `server.mjs` — express: serves content + scorm-again bundle, and a mini
  "LMS DB": `GET /api/attempt`, `POST /api/commit` (writes
  `data/attempt.json`), `POST /api/reset`.

## Run

```bash
npm install
npm start        # → http://localhost:3001/player.html
```

## Acceptance criteria

1. Course renders and is navigable in the iframe.
2. Header status updates with completion/success/location after commits.
3. Close the tab mid-course, reopen → course resumes where you left off.
4. Reach the end (all pages + quiz) → completion_status becomes
   `completed`, success reflects quiz result in `data/attempt.json`.
