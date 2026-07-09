# Changelog

All notable changes to this project are documented here.
Format loosely follows [Keep a Changelog](https://keepachangelog.com/); versioning is [SemVer](https://semver.org/).

## [Unreleased]

### Changed

- Free-plan row limit raised from 1 000 to 30 000 rows per file.

## [0.5.0] — Iteration 5 (MVP complete)

### Added

- Passwordless auth: `users` + `magic_links` tables, magic-link request/verify,
  signed-JWT session in an httpOnly cookie, `EmailSender` abstraction (dev-log default,
  SMTP via env). Routes: `/auth/request`, `/auth/verify`, `/auth/me`, `/auth/logout`.
- Ownership: `files`/`jobs` carry `user_id`; all file/diff/export/question routes require
  a session and reject files the caller doesn't own (404).
- Limits: free plan = 3 files/month (upload → 402 over cap) and ≤1000 rows/file
  (parse fails permanently with an upgrade message; no silent truncation). `paid` flag stub.
- Retention: daily BullMQ repeatable cleanup deletes files older than `FILE_TTL_DAYS`
  (default 7) — object storage first, then all derived DB rows.
- Web: login screen (magic link, dev link surfaced), auth-gated app, header with
  email/plan/logout, privacy note.
- Migration 0004.

### Notes

- Email is `dev-log` by default (no real delivery); the change report (.xlsx) shipped in Iteration 2.

## [0.4.0] — Iteration 4

### Added

- `packages/llm`: `LLMProvider` abstraction + OpenAI-compatible implementation
  (OpenRouter/Gemini/OpenAI), structured JSON calls (temperature 0, zod validation,
  retry→fallback), injection-guarded versioned prompts, token budget, cache interface,
  tasks (classify columns, normalize values with per-value caching + batching).
- Worker LLM stage (runs after detect, only with consent): column classification
  (semantic types) and free-text normalization of non-PII columns; Postgres-backed
  response cache; PII columns never sent for value normalization; LLM owns its columns
  (deterministic whitespace/case suggestions on them are dropped to avoid double fixes).
- DB: `llm_cache` table; `files.llm_consent/llm_status/llm_tokens_used`;
  `file_columns.semantic_type`; `diffs.prompt_version`. Migration 0003.
- API: `POST /files/:id/consent` (flag + re-detect). Profile exposes LLM fields.
- Web: consent checkbox with privacy note, semantic-type chips, LLM status/token usage.

### Notes

- LLM is disabled by default and degrades to `skipped` without a configured provider.
- LLM suggestions are confidence-capped below the auto-accept threshold (never bulk-accepted).
- Free-tier models rate-limit (429); the provider retries with backoff.

## [0.3.0] — Iteration 3

### Added

- Detectors: phones (libphonenumber-js, default region BY), dates (→ ISO with
  DMY/MDY resolution), whitespace/case, numbers-as-text (decimal separators),
  fuzzy duplicates (Jaro-Winkler + blocking, opt-in key column).
- Centralized column routing (email/phone/date/number/text) so cell-level detectors
  never overlap.
- "Ask, don't guess" question loop: `column_questions` + `column_answers` tables,
  detector `getQuestions()`, `GET /files/:id/questions`, `POST /files/:id/answers`,
  `POST /files/:id/redetect`, and a re-detect worker queue.
- Web: questions panel (answer ambiguous date order) + fuzzy key-column selector.

### Notes

- Fuzzy-duplicate confidence is capped below 0.95 so it can never be bulk-auto-accepted.
- Fuzzy matching compares near-neighbours after sorting the key (catches typos/case/
  spacing); token-reordered pairs may be missed — a later refinement.

## [0.2.0] — Iteration 2

First user-facing demo: find problems → review → export a clean file.

### Added

- `packages/detectors`: single-pass streaming detector engine + 3 deterministic
  detectors — empty (rows/columns), exact-duplicate (hashed), email (validate +
  safe trim/lowercase normalization + bundled disposable-domain list). Golden tests.
- Diff model: `issues` (grouped summary + flags) and `diffs` (proposed fixes) tables;
  `Diff.kind` (`cell_update` | `row_delete`); export columns on `files`.
- Worker `detect → suggest` stages (persist findings) and `apply → export` stage
  (overlay accepted diffs onto immutable source → clean CSV + XLSX change report).
  Retries are idempotent.
- API: `GET /files/:id/issues` (grouped summary), `GET/PATCH /files/:id/diffs`
  (accept/reject; bulk gated at confidence ≥ 0.95), `POST /files/:id/export`,
  `GET /files/:id/download`.
- Web: "problems summary" panel with per-group accept/reject, diff-highlighted table
  (amber = proposed, green = accepted cell, greyed = deleted row), export + download.

### Fixed

- CI: pnpm version conflict between `packageManager` and `pnpm/action-setup` input.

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
