# Spike 04 — Findings: storage adapter

**Verdict: GO.** Self-verified via automated assertions (`node test.mjs`,
all passing) — no human-in-the-loop step needed for this one.

## The interface

`put / get / getStream / delete / deletePrefix / exists / list / serveUrl`
(see `storage.mjs`). Key design points:

- Keys are S3-style `prefix/like/paths` — one namespace, so
  `deletePrefix('courses/<id>')` removes an entire extracted SCORM package.
- `put` accepts Buffer **or** Readable — large SCORM zips stream to storage
  instead of buffering in memory.
- `serveUrl` abstracts "how the browser gets the file": local = an express
  static route; S3 = public URL or presigned URL. The player/iframe code
  never knows which.
- LocalDiskStorage guards against path traversal (`..` keys throw).

`S3StorageStub` maps each method 1:1 onto AWS SDK v3 commands, confirming
the interface fits object storage without reshaping call sites.

## Caveat for the S3 future

SCORM playback requires content to be **same-origin** with the player page
(spike 01 finding). With S3, don't serve content directly from the bucket
origin — proxy through the app (`getStream`) or put a CDN/same-domain route
in front. `serveUrl` can hide either.

## Recommendation

Copy `storage.mjs` into the main app as `lib/storage/` (interface +
LocalDiskStorage), config-select the adapter via env
(`STORAGE_DRIVER=local|s3`).
