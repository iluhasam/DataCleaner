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

API: `POST /files` · `GET /jobs/:id` · `GET /files/:id/profile` · `GET /files/:id/rows?offset&limit`

**Known limitations (Iteration 1).** XLSX is parsed via exceljs `load()` (whole
workbook) rather than its streaming reader, which crashes on many files — bounded by
the 20 MB upload cap; the row interface stays streaming so this is swappable later.
Only the first worksheet is processed. Header detection uses a simple heuristic (first
non-empty row with unique cells); a manual override is a later candidate.

**Processing pipeline** (built incrementally):
`upload → parse → profile → detect → suggest → review → apply → export`.
Each stage is its own queue step; failure of one stage doesn't kill the job (retry + `failed` status with a human-readable reason).

**Diff model** is the heart: source files are immutable; a clean export = source + accepted diffs. Gives undo, audit, and trust.

---

## Feature status

- [x] **Iteration 0** — repo, docker-compose, back+front skeleton, CI, health check
- [x] **Iteration 1** — upload → parse in worker → file profile → virtualized table view
- [ ] **Iteration 2** — 3 deterministic detectors (empty, exact dup, email) + diff model + accept/reject UI + export *(first demo)*
- [ ] **Iteration 3** — phones, dates, case/whitespace, numbers-as-text, fuzzy duplicates
- [ ] **Iteration 4** — LLM layer (column classification, text normalisation) + cache + token budget
- [ ] **Iteration 5** — auth (magic link), limits, file TTL cron, change report, UX polish

---

## Stack

TypeScript (strict, no `any`) · Fastify · Drizzle + PostgreSQL · BullMQ + Redis ·
MinIO (S3-compatible) · React + Vite + Tailwind + TanStack Query/Table · zod everywhere.

## Conventions

- **Commits:** Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- **Branches:** `main` always deployable; features in `feat/*`, fixes in `fix/*`.
- **Secrets:** `.env` is never committed; a pre-commit hook scans for leaked keys.
- **CI:** lint + typecheck + test + build on every push. Red CI blocks merge.
