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

## What was left out, and what I'd do with two more days

**Left out deliberately:**
- **Automated tests.** None were written — a conscious time-budget call. The
  first tests I'd write are: the `retryJob` atomic-guard (concurrent retry
  attempts shouldn't both succeed past `max_attempts`), the state machine
  transitions in the repository layer, an API integration test per failure
  path (corrupt file → `400`, exhausted retries → `409`), and a couple of
  Playwright end-to-end runs (upload → succeed, upload → fail → retry).
- **Cancel job** (stretch). Not implemented. Would only support cancelling a
  still-`queued` job via BullMQ's `job.remove()` — a job already `running`
  can't be safely interrupted mid-resize with the current synchronous
  processor, and I'd document that limitation rather than fake it.
- **Metrics endpoint** (stretch). Not implemented — `GET /metrics` (count by
  state, average duration for succeeded jobs) is cheap, mostly one `GROUP BY`
  query away.
- **Orphaned file cleanup.** Uploaded originals in `data/uploads` are never
  deleted, even once a job has permanently failed — grows unbounded over
  time in a long-running deployment.
- **Shared types between frontend and backend.** `ApiJob` is hand-duplicated
  in `frontend/src/api.ts` and `backend/src/jobs/apiMapper.ts`. Fine at this
  size; would extract to a shared package before it drifts.
- **Graceful shutdown / readiness probes** for the `api`/`worker` containers
  (only `db`/`redis` have healthchecks today).

**Concurrency limit** (stretch) ended up essentially free: `WORKER_CONCURRENCY`
is already a configurable env var consumed by BullMQ's `concurrency` option.

**With two more days I would:**
1. Add the test coverage above.
2. Implement cancel-while-queued and the metrics endpoint.
3. Move file storage behind an interface so local disk vs. S3/MinIO is a
   config swap, not a code change.
4. Add upload rate limiting and a periodic sweep to delete files tied to
   jobs that have exhausted their retries.
5. Simplify `frontend/nginx.conf` to a single `location /api/ { proxy_pass
   http://api:3000/; }` prefix instead of one block per resource — came up
   discussing what happens as more backend routes get added.

## A note on AI assistance

This submission was built with Claude Code, end to end, and I want to be
specific about the split rather than give a blanket "AI helped" disclosure.

- **I made the architecture decisions**, each presented to me with explicit
  trade-offs before any code existed: queue pattern (BullMQ vs. poll-based
  Postgres), live-update mechanism (SSE vs. polling), retry strategy (manual
  vs. automatic bounded retry), package manager (pnpm over npm), and styling
  approach (Tailwind over hand-written CSS). I chose an option at each fork.
- **Claude generated the backend and frontend implementation.** I did not
  hand-write or rework the source in this session. I directed it through the
  architecture discussion above, then worked through each layer
  (schema/repository, queue/worker, API, SSE, frontend components) asking for
  a line-by-line explanation until I could defend it — including asking
  pointed questions like why a repository-pattern query needed to fold its
  condition into the `UPDATE`'s `WHERE` clause instead of checking first, and
  why nginx needs a reverse proxy at all instead of a fixed API URL.
- **I caught and drove fixes for real product issues**, even though I didn't
  write the patches myself: a submit button that wasn't actually disabled
  without a file selected, and a first pass at the UI that I rejected as
  "too plain" and asked to be redone with Tailwind and a proper drag-and-drop
  upload area.
- **Two backend bugs were found and fixed during manual testing** (by
  Claude, verified with me watching the results): an Express route-mounting
  order bug where `GET /jobs/:id` was swallowing `GET /jobs/stream`, and a
  BullMQ `removeOnComplete`/`removeOnFail` race where the SSE listener tried
  to look up a job Redis had already removed, silently dropping
  `completed`/`failed` broadcasts. Both are separate commits in the history.
- I made the explicit call to **cut automated tests and two of the three
  stretch goals** given the time budget, once it was clear how much of the
  budget implementation had already consumed.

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
