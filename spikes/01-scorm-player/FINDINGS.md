# Spike 01 — Findings: SCORM 2004 player (scorm-again)

**Verdict: GO.** Verified end-to-end by a human on 2026-07-13 with Rustici's
a SCORM 2004 (3rd Ed.) sample package: playback, progress tracking,
resume after closing the tab, quiz scoring, and exit-to-results all worked.

## What worked

- **scorm-again v3** (`Scorm2004API` from `dist/scorm-again.js`) mounted as
  `window.API_1484_11` on the parent page; content in a same-origin iframe
  finds it via the standard ADL discovery algorithm. No shimming needed.
- **Autocommit** (`autocommit: true, autocommitSeconds: 10`) plus listening
  to `Commit`/`Terminate` events; `api.renderCMIToJSONObject().cmi` gives the
  full CMI state to POST to the server. `sendBeacon` on `beforeunload` as a
  final-save fallback.
- **Resume**: persist the CMI JSON; on next load `api.loadFromJSON({...cmi,
  entry: 'resume'})` restores `location` + `suspend_data` and the content
  offers to continue where the learner left off.
- **Exit → results**: content's Exit calls Terminate; our `Terminate`
  handler saves and redirects to a results page. Completion status, success
  status, and scaled score all came through correctly (verified: completed +
  failed quiz at 20%).

## Gotchas

- npm version drift: scorm-again is at 3.x (2.x specifiers fail).
- Package content must be served **same-origin** with the player page, or
  the iframe can't reach `API_1484_11`. Fine for us: we serve extracted
  packages from our own app.
- `cmi.total_time` from this sample reported `PT0S` — don't rely on
  content-reported time alone; track wall-clock server-side too.
- Raw CMI vocabulary is learner-hostile ("success: failed", `PT0S`,
  numeric `location`). Keep a translation layer: progress Finished/In
  progress, quiz Passed/Not passed, humanized durations; never show
  `location` (it's only a resume bookmark).

## Recommendation for the main build

Player page per course attempt: mount Scorm2004API, restore prior CMI,
autocommit + commit-on-terminate to an attempts API, redirect to a
plain-language results/course page on Terminate. Store the full CMI JSON
per attempt (audit) plus extracted columns (completion, success, score,
time) for queries and badge rules.
