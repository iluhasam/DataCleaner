# Changelog

All notable changes to this project are documented here.
Format loosely follows [Keep a Changelog](https://keepachangelog.com/); versioning is [SemVer](https://semver.org/).

## [Unreleased]

## [0.1.0] — Iteration 1

First end-to-end pass: upload → parse → profile → view.

### Added

- `packages/parsing`: encoding detection (chardet + iconv-lite, BOM, windows-1251),
  streaming CSV (csv-parse, delimiter auto-detect, quoted newlines), XLSX (exceljs)
  with serial-date / scientific-number / formula handling, header detection, and
  display-only column type inference. Golden tests over trap fixtures.
- `packages/storage`: MinIO (S3) client, NDJSON writer with byte-offset checkpoints,
  bounded range-GET page reader.
- `packages/db`: extracted Drizzle schema (`files`, `file_columns`, `jobs` + progress),
  client factory, migrations shared by api + worker.
- API: `POST /files` (multipart upload, 20 MB cap → object storage → enqueue parse),
  `GET /jobs/:id`, `GET /files/:id/profile`, `GET /files/:id/rows` (paged).
- Worker: parse + profile stages (stream to NDJSON, sample columns, infer types,
  persist profile); failures produce a human-readable reason; logs carry no cell values.
- Web: upload UI, job progress polling, profile panel (types + warnings), and a
  virtualized table that fetches row pages on demand.

### Changed

- Migrations relocated from `apps/api/drizzle` to `packages/db`.

## [0.0.1] — Iteration 0

### Added

- pnpm monorepo scaffold: `apps/api`, `apps/worker`, `apps/web`, `packages/shared`.
- Fastify API with `/health` (checks PostgreSQL + Redis), Drizzle schema (`jobs`) with migrations applied on boot.
- BullMQ worker skeleton that connects to Redis and processes a boot ping.
- React + Vite + Tailwind + TanStack Query web app showing backend health.
- `packages/shared`: zod contracts for `Job`, `Diff`, `Issue`, `Detector`, `HealthResponse`, and the pipeline stages.
- `docker-compose.yml`: api, worker, postgres, redis, minio — one-command dev startup.
- CI (GitHub Actions): lint + typecheck + test + build on every push.
- Tooling: TypeScript strict base config, ESLint (no `any`), Prettier, pre-commit secret guard.
