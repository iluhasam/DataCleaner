# Changelog

All notable changes to this project are documented here.
Format loosely follows [Keep a Changelog](https://keepachangelog.com/); versioning is [SemVer](https://semver.org/).

## [Unreleased]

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
