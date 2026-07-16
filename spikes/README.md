# Spikes

Small, throwaway, end-to-end experiments to de-risk the tools and themes in
`../PLAN.md` before building the real app. Each spike lives in its own folder,
is runnable in isolation (`npm install && npm start` or a single script), and
ends with a `FINDINGS.md` capturing: what worked, gotchas, and the go/no-go
recommendation for the main build.

Spike code is disposable — we keep the findings, not the code.

## Spike list (roughly in risk order)

| # | Spike | Question it answers |
|---|-------|---------------------|
| 01 | `01-scorm-player` | Can scorm-again play a real SCORM 2004 package in an iframe, fire commits, and resume from suspend_data? |
| 02 | `02-scorm-ingest` | Can we unzip an uploaded package and reliably extract title/launch URL/structure from `imsmanifest.xml` (fast-xml-parser)? |
| 03 | `03-agentic-sso` | Can the Agentic Web SDK sign a user in and can we verify the token server-side to establish identity (email, name)? |
| 04 | `04-storage-adapter` | Does a minimal `Storage` interface (put/get/delete/serveUrl) work cleanly for local disk, and does an S3 stub fit the same shape? |
| 05 | `05-badging-integration` | Can we drive the badging-generation service programmatically — award → `/embed` iframe + Open Badges JSON with a credentialId? |
| 06 | `06-prisma-progress-model` | Does the Attempt/Enrollment/Award schema support the progress and rule-evaluation queries we need (incl. "10 courses completed" milestones)? |

## Conventions

- One folder per spike: `NN-name/`
- Each has its own `README.md` (goal, how to run) and `FINDINGS.md` (written at the end)
- No shared code between spikes; duplication is fine here
- Sample SCORM 2004 packages for 01/02: use any freely available ADL/Rustici samples
