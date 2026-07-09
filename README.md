# AI Data Cleaner

**English** · [Русский](./README.ru.md)

![CI](https://github.com/iluhasam/DataCleaner/actions/workflows/ci.yml/badge.svg)

Upload a messy Excel/CSV → the system finds problems, **proposes** fixes as a diff,
you accept/reject → download a clean file + a change report.

**Core principle:** the AI never changes data silently. Every fix is a proposal you
review and confirm. That is the difference from "paste it into ChatGPT and pray".

> Status: **MVP complete** (v0.5.0). See the [Roadmap](./ROADMAP.md) for what's next.

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Quick start](#quick-start)
- [Deployment guide](#deployment-guide)
  - [Prerequisites](#1-prerequisites)
  - [Run it (Docker)](#2-run-it-docker)
  - [First login](#3-first-login-magic-link)
  - [Configuration (.env)](#4-configuration-env)
  - [Enable the LLM layer (OpenRouter)](#5-enable-the-llm-layer-optional--openrouter)
  - [Enable real email](#6-enable-real-email-optional)
  - [Local dev without Docker](#7-local-dev-without-docker-optional)
  - [Production notes](#8-production-notes)
  - [Troubleshooting](#9-troubleshooting)
- [API reference](#api-reference)
- [Development](#development)

---

## Features

- [x] **Iteration 0** — repo, docker-compose, back+front skeleton, CI, health check
- [x] **Iteration 1** — upload → parse in worker → file profile → virtualized table
- [x] **Iteration 2** — deterministic detectors (empty, exact dup, email) + diff model + accept/reject UI + export
- [x] **Iteration 3** — phones, dates, case/whitespace, numbers-as-text, fuzzy duplicates
- [x] **Iteration 4** — LLM layer (column classification, text normalization) + cache + token budget
- [x] **Iteration 5** — auth (magic link), limits, file TTL cron, ownership, UX polish

**Detectors**

| Kind | What it does | Auto-accept? |
|---|---|---|
| empty | flags empty rows/columns | rows: yes |
| exact-duplicate | identical rows (hashed) | yes |
| email | validate + safe trim/lowercase + disposable-domain flag | normalize only |
| whitespace/case | trim + collapse spaces; Title-case | trim: yes; case: manual |
| phone | normalize via libphonenumber (default region BY) | yes |
| number | comma→dot decimals, strip thousands, flag ambiguous | yes |
| date | → ISO; asks a question when day/month order is ambiguous | no (review) |
| fuzzy-duplicate | near-duplicate rows by a chosen key (Jaro-Winkler) | never |
| llm-normalize | LLM city/position normalization (opt-in, non-PII) | never |

Bulk "accept all" is gated to deterministic fixes at confidence ≥ 0.95. Everything
uncertain (fuzzy, dates, LLM) is reviewed manually.

---

## Architecture

Monorepo (pnpm workspaces):

```
apps/api          Fastify REST API (auth, uploads, review/export, migrations on boot)
apps/worker       BullMQ worker: parse → profile → detect → suggest → (llm) → export; retention cron
apps/web          React + Vite + Tailwind + TanStack Query/Virtual
packages/shared   zod schemas & domain types shared across the app
packages/parsing  encoding/CSV/XLSX parsing, header detection, type inference
packages/detectors detector engine + all deterministic detectors + routing
packages/storage  MinIO (S3) client + NDJSON writer/reader with pagination index
packages/db       Drizzle schema, client, migrations (shared by api + worker)
packages/llm      LLMProvider abstraction, structured calls, cache, budget, tasks
```

**Services** (docker-compose): `api` (:3000), `web` (:5173), `worker`, `postgres`
(:5432), `redis` (:6379), `minio` (:9000 API / :9001 console).

**Data flow.** Upload is proxied through the API and stored **immutable** in MinIO.
The worker parses it into a canonical **NDJSON** artifact (with byte-offset checkpoints
in Postgres for pagination), profiles columns, runs detectors, and — with consent —
an LLM pass. Findings become **issues** (grouped summary) and safe fixes become
**proposed diffs**. You accept/reject; export overlays accepted diffs onto the
immutable source → clean `.csv` + an `.xlsx` change report. Files and derived data are
deleted after 7 days.

**Stack:** TypeScript (strict, no `any`) · Fastify · Drizzle + PostgreSQL · BullMQ +
Redis · MinIO · React + Vite + Tailwind + TanStack · zod everywhere.

---

## Quick start

Requires **Docker** (with Compose v2). Nothing else needed.

```bash
git clone https://github.com/iluhasam/DataCleaner.git
cd DataCleaner
cp .env.example .env
docker compose up --build
```

Open:

- **Web:** http://localhost:5173
- **API health:** http://localhost:3000/health
- **MinIO console:** http://localhost:9001

To log in, see [First login](#3-first-login-magic-link).

---

## Deployment guide

### 1. Prerequisites

- **Docker Engine 24+** and **Docker Compose v2** (`docker compose version`).
- Ports free on the host: `5173`, `3000`, `5432`, `6379`, `9000`, `9001`.
- (Optional, for non-Docker dev) **Node 22+** and **pnpm 9** (`npm i -g pnpm@9`).

### 2. Run it (Docker)

```bash
cp .env.example .env        # never commit .env
docker compose up --build   # add -d to run detached
```

This starts all six services. The API applies database migrations and creates the
MinIO bucket on boot. Acceptance check:

```bash
curl http://localhost:3000/health
# {"status":"ok","services":{"postgres":true,"redis":true}, ...}
```

Useful commands:

```bash
docker compose logs -f api worker   # follow logs
docker compose down                 # stop (keeps data volumes)
docker compose down -v              # stop and WIPE postgres + minio volumes
```

### 3. First login (magic link)

Auth is passwordless. By default email is in **dev-log** mode — no real email is sent;
the magic link is returned to the browser and printed to the API logs.

1. Open http://localhost:5173 → enter any email → **Get login link**.
2. In dev-log mode the page shows a **"login by link"** link — click it. (You can also
   grab it from `docker compose logs api` — look for `[email:dev-log]`.)
3. You're in. A session cookie is set for 30 days.

For real email delivery see [section 6](#6-enable-real-email-optional).

### 4. Configuration (.env)

All configuration is via environment variables (`.env`, never committed). Defaults in
`.env.example` work out of the box for local Docker.

| Variable | Default | Purpose |
|---|---|---|
| `API_PORT` | `3000` | API port |
| `NODE_ENV` | `development` | `development` \| `production` |
| `LOG_LEVEL` | `info` | pino log level |
| `VITE_API_URL` | `http://localhost:3000` | API URL the browser calls |
| `DATABASE_URL` | `postgres://adc:...@postgres:5432/adc` | Postgres connection |
| `REDIS_HOST` / `REDIS_PORT` | `redis` / `6379` | Redis (BullMQ) |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | `adc_minio` / … | MinIO credentials |
| `MINIO_ENDPOINT` / `MINIO_PORT` / `MINIO_USE_SSL` | `minio` / `9000` / `false` | MinIO endpoint |
| `MINIO_BUCKET` | `adc-files` | bucket name |
| `WEB_URL` | `http://localhost:5173` | frontend URL (CORS + magic link) |
| `AUTH_JWT_SECRET` | dev default | **change in production** (≥16 chars) |
| `MAGIC_LINK_TTL_MIN` | `15` | magic-link lifetime (minutes) |
| `EMAIL_PROVIDER` | `dev-log` | `dev-log` \| `smtp` |
| `EMAIL_FROM` | `AI Data Cleaner <no-reply@localhost>` | sender |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | — | SMTP (when `smtp`) |
| `FILE_TTL_DAYS` | `7` | delete files after N days |
| `LLM_PROVIDER` | `disabled` | `disabled` \| `openai-compatible` |
| `LLM_BASE_URL` | `https://openrouter.ai/api/v1` | LLM endpoint |
| `LLM_API_KEY` | — | LLM key |
| `LLM_MODEL` | — | model id |
| `LLM_TOKEN_BUDGET` | `100000` | per-job token cap |
| `LLM_REFERER` / `LLM_TITLE` | localhost / … | OpenRouter attribution headers |

After changing `.env`, recreate the affected services so they pick up new values:

```bash
docker compose up -d --force-recreate api worker
```

### 5. Enable the LLM layer (optional — OpenRouter)

The LLM layer is **off by default** and the app works fully without it. To enable
column classification + free-text normalization (e.g. cities `мск → Москва`):

1. Create an account at [openrouter.ai](https://openrouter.ai) and get an API key.
2. Pick a model from the **Models** page (filter by **Free**; ids end in `:free` —
   they rotate, so grab a current one).
3. Set in `.env`:
   ```env
   LLM_PROVIDER=openai-compatible
   LLM_BASE_URL=https://openrouter.ai/api/v1
   LLM_API_KEY=sk-or-...
   LLM_MODEL=openai/gpt-oss-20b:free
   ```
4. `docker compose up -d --force-recreate worker`
5. In the app, upload a file and tick **"Use AI"** consent. PII columns (name, email,
   phone) are never sent for normalization. Free models rate-limit (429); the provider
   retries automatically.

The same provider also works with Google Gemini's OpenAI-compatible endpoint or OpenAI
— just change `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY`.

### 6. Enable real email (optional)

By default logins use dev-log (no real mail). For real delivery via SMTP:

```env
EMAIL_PROVIDER=smtp
EMAIL_FROM=AI Data Cleaner <no-reply@yourdomain>
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
```

A transactional provider (Resend/Postmark/Mailgun) is recommended over personal SMTP
for deliverability. Then `docker compose up -d --force-recreate api`.

### 7. Local dev without Docker (optional)

You still need Postgres, Redis and MinIO — the simplest is to run just those in Docker
and the apps on the host:

```bash
docker compose up -d postgres redis minio
pnpm install
# point DATABASE_URL/REDIS_HOST/MINIO_ENDPOINT at localhost in your shell env
pnpm dev:api      # Fastify on :3000
pnpm dev:web      # Vite on :5173
pnpm dev:worker   # BullMQ worker
```

### 8. Production notes

Production deployment (VPS, HTTPS, prod images, CI/CD) is **not yet automated** — see
the [Roadmap](./ROADMAP.md). Before exposing this to real users you must at minimum:

- set a strong `AUTH_JWT_SECRET` (not the dev default);
- run behind HTTPS (cookies are marked `secure` when `NODE_ENV=production`);
- configure real email (`EMAIL_PROVIDER=smtp`);
- lock down MinIO/Postgres/Redis (don't publish their ports publicly);
- set `WEB_URL` to your real domain (CORS + magic links).

### 9. Troubleshooting

- **Login link not shown / no email:** you're in `dev-log`. Check `docker compose logs api`
  for `[email:dev-log]`, or configure SMTP.
- **Backend code edits don't reload (Windows):** `tsx watch` doesn't see bind-mounted
  changes on Windows — run `docker compose restart api worker`.
- **`type "..." already exists` on boot:** a stale Postgres volume from an older schema.
  In dev, reset with `docker compose down -v && docker compose up`.
- **LLM does nothing / status `skipped`:** no provider configured — set `LLM_*` (§5).
- **LLM `429` / partial suggestions:** free models rate-limit; retry, or use a paid model.
- **Port already in use:** stop the conflicting process or change the published port in
  `docker-compose.yml`.

---

## API reference

Public: `GET /health` · `POST /auth/request` · `POST /auth/verify` · `GET /auth/me` ·
`POST /auth/logout`

Authenticated (session cookie + ownership enforced):

- `POST /files` — upload (multipart, ≤20 MB) → enqueue parse
- `GET /jobs/:id` — job status/progress
- `GET /files/:id/profile` — columns, types, warnings, LLM status
- `GET /files/:id/rows?offset&limit` — paged rows
- `GET /files/:id/issues` — grouped problem summary
- `GET /files/:id/diffs` · `PATCH /files/:id/diffs` — list / accept-reject (bulk gated ≥0.95)
- `POST /files/:id/consent` — toggle the LLM layer
- `GET /files/:id/questions` · `POST /files/:id/answers` · `POST /files/:id/redetect`
- `POST /files/:id/export` · `GET /files/:id/export` · `GET /files/:id/download?which=clean|report`

---

## Development

```bash
pnpm install
pnpm lint          # eslint (no `any`)
pnpm typecheck     # tsc across all packages
pnpm test          # vitest (llm, detectors, parsing, api)
pnpm build         # build all packages
```

**Conventions**

- Commits: Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- Branches: `main` always deployable; features in `feat/*`, fixes in `fix/*`.
- Secrets: `.env` is never committed; a pre-commit hook scans for leaked keys.
- CI (GitHub Actions): lint + typecheck + test + build on every push. Red CI blocks merge.
- PII: logs never contain cell values (only ids/columns/counts).

See [CHANGELOG.md](./CHANGELOG.md) for release history and [ROADMAP.md](./ROADMAP.md)
for what's planned.
