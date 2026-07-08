# AI Data Cleaner

Upload a messy Excel/CSV → the system finds problems, **proposes** fixes as a diff,
you accept/reject → download a clean file + a change report.

**Core principle:** the AI never changes data silently. Every fix is a proposal you review.

---

## Quick start

Requires **Docker** (with Compose v2). Nothing else needed to run.

```bash
cp .env.example .env
docker compose up --build
```

Then open:

- **Web:** http://localhost:5173 — status page shows backend health
- **API:** http://localhost:3000/health — `{ "status": "ok", ... }`
- **MinIO console:** http://localhost:9001

Acceptance for Iteration 0: web page shows PostgreSQL + Redis green.

### Local dev without Docker (optional)

```bash
pnpm install            # requires pnpm 9 (npm i -g pnpm@9)
pnpm dev:api            # needs local Postgres + Redis
pnpm dev:web
pnpm dev:worker
```

Useful checks: `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm build`

---

## Architecture

Monorepo (pnpm workspaces).

```
apps/api          Fastify REST API (+ Drizzle migrations run on boot)
apps/worker       BullMQ worker (processing pipeline lives here)
apps/web          React + Vite + Tailwind + TanStack Query/Virtual
packages/shared   zod schemas & domain types shared by api + web
packages/parsing  encoding/CSV/XLSX parsing, header detection, type inference
packages/storage  MinIO (S3) client + NDJSON writer/reader with pagination index
packages/db       Drizzle schema, client, migrations (shared by api + worker)
```

Services (docker-compose): `api`, `worker`, `postgres`, `redis`, `minio`.

**Data flow (Iteration 1).** Upload is proxied through the API and stored raw &
immutable in MinIO. The worker downloads it, parses it (streaming rows), and writes
a canonical **NDJSON** artifact to MinIO with byte-offset **checkpoints** (every 200
rows) recorded in Postgres. Row pages are served by a bounded range-GET over that
NDJSON — the frontend never loads the whole dataset. Column metadata, warnings and
job progress live in Postgres.

API (I1): `POST /files` · `GET /jobs/:id` · `GET /files/:id/profile` · `GET /files/:id/rows?offset&limit`

**Detection & review (Iteration 2).** After profiling, the worker runs all detectors
in one streaming pass (`detect → suggest`), persisting every finding as an `issue`
(grouped summary) and every safe fix as a proposed `diff`. The user accepts/rejects
per group; bulk "accept all" is gated to deterministic fixes at confidence ≥ 0.95.
Export overlays **accepted** diffs onto the immutable source → clean `.csv` + an
`.xlsx` change report. Detectors: empty rows/columns, exact duplicates, email
(validate + safe trim/lowercase normalization + disposable-domain flag).

API (I2): `GET /files/:id/issues` · `GET /files/:id/diffs` · `PATCH /files/:id/diffs`
(accept/reject) · `POST /files/:id/export` · `GET /files/:id/download?which=clean|report`

**More detectors & clarifications (Iteration 3).** Added phones (libphonenumber-js,
default region **BY**), dates (→ ISO), whitespace/case, numbers-as-text, and fuzzy
duplicates. Detectors are routed by column type so they never propose two fixes for
one cell. Two hard cases follow the "ask, don't guess" rule via a **question loop**:
ambiguous slash dates raise a per-column question; fuzzy dedup is opt-in by choosing a
key column. Answers are stored and fed into a **re-detect** run. Fuzzy matches are
confidence-capped below the auto-accept threshold — always reviewed manually.

API (I3): `GET /files/:id/questions` · `POST /files/:id/answers` · `POST /files/:id/redetect`

**LLM layer (Iteration 4).** Optional and off by default. With user consent, an LLM
classifies columns (ФИО/город/должность/…) and normalizes free-text non-PII columns
(cities, positions: «мск»→«Москва»). Runs after the deterministic pass so results
show first. Safeguards: PII columns are never sent for value normalization; only
capped unique samples leave the app (never the full file); values are wrapped as data
with an injection guard; output is JSON validated by zod with retry→fallback;
`temperature=0` + a Postgres response cache (same value never re-sent) + a per-job
token budget. LLM suggestions are capped below 0.95 confidence — never auto-accepted.
Provider is any OpenAI-compatible endpoint (OpenRouter/Gemini/OpenAI) via env; the
provider retries transient 429s.

API (I4): `POST /files/:id/consent`. To enable, set `LLM_*` in `.env`
(e.g. OpenRouter: `LLM_PROVIDER=openai-compatible`, `LLM_BASE_URL=https://openrouter.ai/api/v1`,
`LLM_API_KEY=...`, `LLM_MODEL=<a free-tier model id>`).

**Accounts, limits & retention (Iteration 5).** Passwordless login via magic link
(email → one-time token → signed JWT in an httpOnly cookie). Every file belongs to a
user; all file/diff/export routes require a session and enforce ownership. Free plan:
3 files/month, ≤1000 rows/file (over-limit fails with a clear message, never silently
truncated); `paid` is a flag stub (no Stripe). Uploaded files and all derived data are
deleted after 7 days by a daily cleanup job (privacy). Email delivery is pluggable:
`dev-log` by default (the magic link is logged and returned to the client for local
use); set `EMAIL_PROVIDER=smtp` + `SMTP_*` for real delivery.

API (I5): `POST /auth/request` · `POST /auth/verify` · `GET /auth/me` · `POST /auth/logout`

**Known limitations (Iteration 1).** XLSX is parsed via exceljs `load()` (whole
workbook) rather than its streaming reader, which crashes on many files — bounded by
the 20 MB upload cap; the row interface stays streaming so this is swappable later.
Only the first worksheet is processed. Header detection uses a simple heuristic (first
non-empty row with unique cells); a manual override is a later candidate.
Iteration 2: clean export is CSV (report is XLSX); empty **columns** are flagged but
not auto-removed (no column-delete diff kind yet); table highlighting fetches up to
1000 diffs. Dev note: `tsx watch` doesn't reload on Windows bind mounts — `docker
compose restart api worker` after backend edits.

**Processing pipeline** (built incrementally):
`upload → parse → profile → detect → suggest → review → apply → export`.
Each stage is its own queue step; failure of one stage doesn't kill the job (retry + `failed` status with a human-readable reason).

**Diff model** is the heart: source files are immutable; a clean export = source + accepted diffs. Gives undo, audit, and trust.

---

## Feature status

- [x] **Iteration 0** — repo, docker-compose, back+front skeleton, CI, health check
- [x] **Iteration 1** — upload → parse in worker → file profile → virtualized table view
- [x] **Iteration 2** — 3 deterministic detectors (empty, exact dup, email) + diff model + accept/reject UI + export *(first demo)*
- [x] **Iteration 3** — phones, dates, case/whitespace, numbers-as-text, fuzzy duplicates
- [x] **Iteration 4** — LLM layer (column classification, text normalisation) + cache + token budget
- [x] **Iteration 5** — auth (magic link), limits, file TTL cron, change report, UX polish

---

## Stack

TypeScript (strict, no `any`) · Fastify · Drizzle + PostgreSQL · BullMQ + Redis ·
MinIO (S3-compatible) · React + Vite + Tailwind + TanStack Query/Table · zod everywhere.

## Conventions

- **Commits:** Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- **Branches:** `main` always deployable; features in `feat/*`, fixes in `fix/*`.
- **Secrets:** `.env` is never committed; a pre-commit hook scans for leaked keys.
- **CI:** lint + typecheck + test + build on every push. Red CI blocks merge.
