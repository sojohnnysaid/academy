# Deploying Agentic Academy to GCP (pilot: 50–100 users)

This guide describes the smallest sensible GCP footprint for running the
Academy with a test cohort of 50–100 learners. It optimizes for low cost and
low ops burden, while keeping a clean path to a production setup later.

## What has to run

| Component | Repo location | Runtime | Notes |
|---|---|---|---|
| Academy app | `academy/` | Next.js 16 (Node 20+) | UI + API routes + SCORM player |
| Badging service | `badging-generation/` | Plain Node (`server.js`, port 4848) | Must be **publicly reachable** — badge tiles are `<iframe src="$BADGE_SVC/embed?...">` loaded by the learner's browser |
| Postgres | — | Cloud SQL | Prisma schema in `academy/prisma/` |
| SCORM package files | — | Persistent storage | Uploaded zips are unpacked to disk via `LocalDiskStorage` (`academy/src/lib/storage.ts`), rooted at `STORAGE_ROOT` (default `./data`) |

## Recommended architecture

Two **Cloud Run** services + **Cloud SQL** + a **GCS bucket** mounted as a
volume:

```mermaid
flowchart LR
    browser["Learners (50–100)"] -->|HTTPS| academy["Cloud Run: academy"]
    browser -->|HTTPS iframes| badging["Cloud Run: badging"]
    academy -->|private IP / connector| sql[("Cloud SQL Postgres")]
    academy -->|"GCS FUSE volume (STORAGE_ROOT)"| gcs[("GCS bucket: scorm packages")]
    academy -.->|server-side fetch| badging
    browser -.->|OAuth 2.1 + PKCE| agentic["Agentic-hosted sign-in"]
```

Why Cloud Run over GKE/GCE for a pilot: no cluster to babysit, scales to zero
overnight, built-in TLS and revisions/rollbacks. At this cohort size the whole
stack fits comfortably in the smallest instance classes.

### Storage caveat (important)

Cloud Run filesystems are **ephemeral** — uploaded SCORM packages would vanish
on every deploy or instance restart. Two options:

1. **No code change (recommended for the pilot)**: mount a GCS bucket as a
   [Cloud Run volume](https://cloud.google.com/run/docs/configuring/services/cloud-storage-volume-mounts)
   (GCS FUSE) at e.g. `/data` and set `STORAGE_ROOT=/data`. Course zips are
   unpacked once at upload and then served read-heavy, which is exactly the
   workload FUSE handles fine. Cap the academy service at `max-instances=1`
   so there's never more than one writer to the volume — a single instance is
   plenty for 50–100 users anyway (see sizing).
2. **Small code change (for production later)**: implement a `GcsStorage`
   adapter behind the existing `Storage` interface and select it via
   `STORAGE_DRIVER`. The interface was designed for this swap.

## Step-by-step

Assumes `gcloud` is authenticated and `$PROJECT` / `$REGION` are set
(pick a region close to the cohort, e.g. `us-central1`).

### 1. One-time project setup

```bash
gcloud services enable run.googleapis.com sqladmin.googleapis.com \
  secretmanager.googleapis.com artifactregistry.googleapis.com \
  cloudbuild.googleapis.com --project $PROJECT

gcloud artifacts repositories create academy \
  --repository-format=docker --location=$REGION
```

### 2. Cloud SQL (Postgres)

The smallest tier is fine for this cohort — SCORM autocommits every 10s per
active learner are the main write load, and even 100 concurrent learners is
~10 writes/sec.

```bash
gcloud sql instances create academy-pg \
  --database-version=POSTGRES_17 --tier=db-f1-micro \
  --region=$REGION --storage-size=10GB

gcloud sql databases create academy --instance=academy-pg
gcloud sql users create academy --instance=academy-pg --password=<generated>
```

Use the Cloud SQL connector from Cloud Run (`--add-cloudsql-instances`) and a
socket-style `DATABASE_URL`:

```
postgresql://academy:<pw>@localhost/academy?host=/cloudsql/$PROJECT:$REGION:academy-pg
```

### 3. GCS bucket for SCORM packages

```bash
gcloud storage buckets create gs://$PROJECT-academy-packages \
  --location=$REGION --uniform-bucket-level-access
```

The bucket stays private; the app serves package files itself through
`/packages/...`.

### 4. Secrets

Put every sensitive env var in Secret Manager rather than plain env:

```bash
for s in SESSION_SECRET DATABASE_URL COURSE_AGENT_TOKEN GOVERNANCE_API_TOKEN; do
  gcloud secrets create $s --replication-policy=automatic
done
# then: echo -n "<value>" | gcloud secrets versions add SESSION_SECRET --data-file=-
```

`SESSION_SECRET` must be a random 32+ char string (`openssl rand -hex 32`).

### 5. Containerize

Neither service has a Dockerfile in-repo yet; these are sufficient.

`academy/Dockerfile`:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000
CMD ["npm", "start"]
```

`badging-generation/Dockerfile`:

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY . .
EXPOSE 4848
CMD ["node", "server.js"]
```

Build and push:

```bash
gcloud builds submit academy \
  --tag $REGION-docker.pkg.dev/$PROJECT/academy/academy:v1
gcloud builds submit badging-generation \
  --tag $REGION-docker.pkg.dev/$PROJECT/academy/badging:v1
```

### 6. Deploy the badging service first

It has no dependencies and the academy needs its public URL.

```bash
gcloud run deploy academy-badging \
  --image $REGION-docker.pkg.dev/$PROJECT/academy/badging:v1 \
  --region $REGION --allow-unauthenticated \
  --port 4848 --memory 256Mi --min-instances 0 --max-instances 2
```

Note the service URL (e.g. `https://academy-badging-xxxx.a.run.app`). If the
badging service uses Gemini for motifs, also set `GEMINI_API_KEY` here.

### 7. Deploy the academy

```bash
gcloud run deploy academy \
  --image $REGION-docker.pkg.dev/$PROJECT/academy/academy:v1 \
  --region $REGION --allow-unauthenticated \
  --port 3000 --memory 1Gi --cpu 1 \
  --min-instances 1 --max-instances 1 \
  --add-cloudsql-instances $PROJECT:$REGION:academy-pg \
  --add-volume name=packages,type=cloud-storage,bucket=$PROJECT-academy-packages \
  --add-volume-mount volume=packages,mount-path=/data \
  --set-env-vars "APP_ORIGIN=https://academy.<your-domain>,BADGE_SVC=https://academy-badging-xxxx.a.run.app,STORAGE_ROOT=/data,AGENTIC_BACKEND=https://<instance>-be.agentic.com,AGENTIC_CLIENT_ID=<client-id>,ADMIN_EMAILS=you@agentic.com,COURSE_AGENT_ID=<agent-id>" \
  --set-secrets "SESSION_SECRET=SESSION_SECRET:latest,DATABASE_URL=DATABASE_URL:latest,COURSE_AGENT_TOKEN=COURSE_AGENT_TOKEN:latest,GOVERNANCE_API_TOKEN=GOVERNANCE_API_TOKEN:latest"
```

Sizing rationale: `min-instances=1` avoids cold starts during work hours and
keeps the FUSE mount warm; `max-instances=1` sidesteps any multi-writer
concerns with the volume. One 1 GiB / 1 vCPU instance handles 100 casual
learners easily — the SCORM player runs client-side; the server mostly does
small JSON commits and static package serving.

Leave `AUTH_MODE` **unset** (empty) — `dev` bypasses Agentic SSO entirely and
must never reach a shared environment.

### 8. Run migrations

Prisma migrations aren't run at container start. Run them per deploy, either
from a workstation through the Cloud SQL Auth Proxy, or as a Cloud Run job:

```bash
gcloud run jobs create academy-migrate \
  --image $REGION-docker.pkg.dev/$PROJECT/academy/academy:v1 \
  --region $REGION \
  --add-cloudsql-instances $PROJECT:$REGION:academy-pg \
  --set-secrets DATABASE_URL=DATABASE_URL:latest \
  --command npx --args "prisma,migrate,deploy"
gcloud run jobs execute academy-migrate --region $REGION --wait
```

Optionally seed initial content with `npm run seed` the same way.

### 9. Domain + Agentic OAuth

1. Map a custom domain (or accept the `*.run.app` URL for the pilot):
   `gcloud run domain-mappings create --service academy --domain academy.<your-domain>`.
2. In the **Agentic admin console**, register/update the OAuth client so the
   redirect URI is exactly `$APP_ORIGIN/auth/callback`.
3. Set `APP_ORIGIN` to the final HTTPS origin (mismatches break the PKCE
   callback and session cookies).

### 10. Smoke test with the cohort

- Sign in with your own Agentic account first — `ADMIN_EMAILS` bootstraps you as
  super admin; promote a second admin in **Users & roles** for bus factor.
- Upload one SCORM course, play it to completion, confirm the badge mints and
  renders (this exercises DB, storage volume, and the badging service in one
  pass).
- Push the org chart via `POST /api/org/sync` (bearer `GOVERNANCE_API_TOKEN`)
  if you want the **My team** tree during the pilot.
- Then invite the cohort; anyone on the Agentic instance can sign in — role
  gating (learner/admin) is enforced in-app.

## Cost expectation

At this size, the stack is dominated by fixed floors, roughly:

- Cloud SQL `db-f1-micro` + 10 GB: ~$10–15/mo
- Cloud Run academy at `min-instances=1`: ~$15–25/mo (24/7 warm instance);
  drop to `min-instances=0` to nearly zero this out if cold starts are OK
- Cloud Run badging at `min-instances=0`: pennies
- GCS + egress at pilot scale: negligible

**Total: on the order of $30–45/month.**

## Monitoring & retention for the pilot

- Cloud Run gives request logs/metrics out of the box; add a simple uptime
  check + alert on `academy` in Cloud Monitoring.
- Cloud SQL automated backups are on by default (7 days) — sufficient here.
- The app's own **reports** area (`/admin/reports`) is the functional
  dashboard for how the cohort is doing.

## Path to production (after the pilot)

- Replace the FUSE-mounted volume with a real `GcsStorage` adapter
  (`STORAGE_DRIVER`), lift the `max-instances=1` cap, and set
  `min-instances=2` for zero-downtime deploys.
- Move Cloud SQL to a HA tier (`db-custom-*` with regional availability).
- Put both services behind a global external HTTPS load balancer + Cloud Armor
  if exposure beyond the company is a concern.
- Wire `gcloud builds submit` + `run deploy` into CI on merges to `main`.
