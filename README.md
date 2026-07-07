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
apps/api      Fastify REST API (+ Drizzle migrations run on boot)
apps/worker   BullMQ worker (processing pipeline lives here)
apps/web      React + Vite + Tailwind + TanStack Query
packages/shared  zod schemas & domain types shared by api + web
```

Services (docker-compose): `api`, `worker`, `postgres`, `redis`, `minio`.

**Processing pipeline** (built incrementally):
`upload → parse → profile → detect → suggest → review → apply → export`.
Each stage is its own queue step; failure of one stage doesn't kill the job (retry + `failed` status with a human-readable reason).

**Diff model** is the heart: source files are immutable; a clean export = source + accepted diffs. Gives undo, audit, and trust.

---

## Feature status

- [x] **Iteration 0** — repo, docker-compose, back+front skeleton, CI, health check
- [ ] **Iteration 1** — upload → parse in worker → file profile → table view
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
