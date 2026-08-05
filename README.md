# Async Image Processing Service

A small service that accepts a JPEG/PNG image, generates a thumbnail (max
512px on the long edge) in the background, and lets the user track job
progress live in a single-page UI.

## How to run

```bash
docker compose up --build
```

Then open **http://localhost:8080**.

- `web` (frontend) — http://localhost:8080
- `api` (backend, direct access for curl/debugging) — http://localhost:3000
- `db` (Postgres, host-side convenience only) — localhost:5433

No seed data or setup steps are required — the schema is created automatically
on first boot. No `.env` file is needed either; all config has defaults
baked into `docker-compose.yml` (see [Environment variables](#environment-variables)).

### Trying the failure/retry path

- Upload any file whose name **contains "fail"** (e.g. `photo-fail.jpg`) — it
  is accepted, goes `queued → running`, then deliberately fails during
  processing so you can see the full lifecycle and use the **Retry** button
  (bounded at 3 attempts).
- Upload a genuinely corrupt/truncated file — it's rejected immediately at
  submission (`400`, no job created), since that's a request-validation
  concern rather than a processing-time failure.

## Architecture

```
Browser ⇄ nginx (web:80) ──proxy──▶ Express API (api:3000) ⇄ Postgres (job records)
                                          │
                                          ▼
                                    BullMQ Queue (Redis)
                                          │
                                          ▼
                                    Worker (resize via sharp)
                                          │
                                          ▼
                              Postgres (state update) ──▶ SSE push to browser
```

- **Postgres** is the single source of truth for job state (`queued` →
  `running` → `succeeded`/`failed`), retrievable via `GET /jobs` and
  `GET /jobs/:id`, independent of whether Redis/BullMQ is up.
- **BullMQ (Redis)** only coordinates *execution* — which worker picks up
  which task, concurrency, timing. It does not own job history or state.
- **SSE** (`GET /jobs/stream`) pushes job updates to the browser one-way
  (server → client); the frontend never needs to send anything back over
  that channel, which is why SSE was chosen over a WebSocket.
- **nginx** in the `web` container reverse-proxies `/jobs*` and `/files*` to
  the `api` service, so the frontend calls same-origin relative paths with
  no CORS needed — same shape it would have behind a real domain.

## Key design decisions & trade-offs

| Decision | Alternative considered | Why this one |
|---|---|---|
| BullMQ + Redis for execution | Poll-based queue directly on Postgres (`SELECT ... FOR UPDATE SKIP LOCKED`) | Chosen over the simpler poll-based approach specifically to get configurable concurrency (`WORKER_CONCURRENCY`) and mature retry/event primitives for free; the trade-off is one more moving part (Redis) in the stack. |
| SSE for live updates | Client-side polling every 1-2s | One-way push fits the use case exactly; no framing/heartbeat complexity of WebSockets, and no polling latency/overhead. |
| Manual retry (`POST /jobs/:id/retry`), bounded at 3 attempts | Automatic bounded retry | The simulated failure (filename trigger, corrupt file) is **permanent** — automatically retrying an input that will fail identically every time wastes a worker slot. A manual, bounded retry also makes the failure state directly observable and demoable in the UI, which the brief calls out explicitly. |
| Raw `pg` queries behind a single repository module | Prisma/an ORM | The schema is one table; raw SQL keeps full, transparent control over the one query that most needed it — the atomic `retryJob` guard (state='failed' AND attempt_count < max_attempts folded into the `UPDATE ... WHERE`, so two concurrent retry clicks can't both slip through). |
| Corrupt file rejected **at upload** (400, no job created); deliberate-filename failure happens **during processing** (`queued→running→failed`) | Both handled the same way | These are different categories of failure: upload validation vs. simulated processing failure. Splitting them means both paths in the brief ("reject a corrupt file" *or* "fail deliberately on a specific input") are demonstrated, and the deliberate case exercises the full observable state machine + retry UI. |
| Local bind-mounted volumes for file storage (`./data/uploads`, `./data/outputs`) | S3/MinIO | Out of scope for a single-command local demo; the storage layer (`jobs.input_path`/`output_path` as opaque paths) is narrow enough to swap later without touching the state machine. |
| TypeScript end-to-end (Express + React) | Python backend (team's other stated stack) | Keeps one language across the whole codebase, which mattered more here than mirroring the team's primary backend language for a 4-6h scope. |

## Environment variables

Defaults live in `docker-compose.yml`; override there if needed.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | API listen port |
| `DATABASE_URL` | `postgres://postgres:postgres@db:5432/imageproc` | Postgres connection |
| `REDIS_URL` | `redis://redis:6379` | BullMQ/Redis connection |
| `UPLOAD_DIR` / `OUTPUT_DIR` | `/data/uploads` / `/data/outputs` | File storage paths (bind-mounted) |
| `MAX_FILE_SIZE_BYTES` | `20971520` (20MB) | Upload size limit |
| `THUMBNAIL_MAX_DIMENSION` | `512` | Long-edge resize target |
| `PROCESSING_DELAY_MS` | `5000` | Artificial delay so async behaviour is observable (see brief) |
| `MAX_ATTEMPTS` | `3` | Bounded retry limit per job |
| `WORKER_CONCURRENCY` | `2` | Concurrent jobs per worker process |
| `FAIL_TRIGGER_KEYWORD` | `fail` | Filenames containing this deliberately fail during processing |
