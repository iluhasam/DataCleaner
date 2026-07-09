# Roadmap

[English](#english) · [Русский](#русский)

The MVP is complete (v0.5.0): the full flow **login → upload → detect → review →
export** works, with an optional LLM layer, per-user limits and 7-day retention.
This document tracks what comes after the MVP. Items are roughly ordered by priority,
not committed dates.

---

## English

### 🟢 Done (v0.0.1 → v0.5.0)

- [x] Monorepo, docker-compose, CI, health checks
- [x] Upload → streaming parse (CSV/XLSX, encodings) → profile → virtualized table
- [x] Diff model + deterministic detectors (empty, duplicates, email, phone, date, number, whitespace, fuzzy)
- [x] Review UI (accept/reject, bulk gated at confidence ≥ 0.95) + clean export + XLSX change report
- [x] "Ask, don't guess" question loop (ambiguous dates, fuzzy key)
- [x] LLM layer (classification + text normalization) with cache, token budget, PII guard
- [x] Passwordless auth, ownership, free-tier limits, 7-day retention cron

### 🚀 Milestone 1 — Production & VPS deployment

Turn the dev-only compose stack into something that can run on a VPS for real users.

- [ ] **Production Docker images** — multi-stage builds, non-root user, no dev deps, smaller images (currently one dev image per app with the whole workspace).
- [ ] **`docker-compose.prod.yml`** — no published DB/Redis/MinIO ports, resource limits, restart policies, secrets via env/secret files.
- [ ] **Reverse proxy + HTTPS** — Caddy or Nginx + Let's Encrypt (automatic TLS); `secure` cookies; `WEB_URL` on the real domain.
- [ ] **VPS provisioning notes** — a step-by-step guide (server, firewall, Docker install, deploy, DNS).
- [ ] **Backups** — scheduled Postgres dumps + MinIO bucket backup; documented restore.
- [ ] **CI/CD deploy** — build & push images on tag, deploy to the VPS (GitHub Actions).
- [ ] **Observability** — structured logs shipping, basic uptime/health monitoring, error alerts.
- [ ] **Secrets hardening** — real `AUTH_JWT_SECRET`, rotate MinIO/Postgres credentials, secret manager.

### 📧 Milestone 2 — Real email & accounts

- [ ] **Real email delivery** — Resend/Postmark/SMTP for magic links (dev-log stays for local).
- [ ] **Server-side session store** — revocable sessions / "log out all devices".
- [ ] **Account page** — email, plan, usage this month, delete-my-data.

### 🤖 Milestone 3 — LLM improvements & model changes

The provider is already swappable via env (`LLM_*`) — any OpenAI-compatible endpoint
(OpenRouter, Gemini, OpenAI, local). Planned improvements:

- [ ] **Model presets & easy switching** — pick a model in the UI/config; document known-good models.
- [ ] **Paid / stronger models** — better normalization quality than small free models; per-plan model selection.
- [ ] **Provider fallback chain** — try model B if model A is rate-limited/unavailable.
- [ ] **Offline dictionary fallback** — a local city/region dictionary so common cases don't need the LLM at all (cheaper, private, deterministic).
- [ ] **Per-column consent** — instead of one file-level flag.
- [ ] **Per-user token accounting & caps** — surface LLM cost per user/plan.
- [ ] **Prompt & schema tuning** — stricter JSON, better unification of near-synonyms.

### 💳 Milestone 4 — Billing

- [ ] **Stripe** — replace the `paid` flag stub with real checkout & webhooks.
- [ ] **Plan management** — upgrade/downgrade, invoices, higher limits for paid.

### 🛠️ Fixes & tech debt

- [ ] **Format-preserving XLSX export** — clean export is currently CSV only (report is XLSX).
- [ ] **Fuzzy dedup: token-reorder blocking** — catch "Ivan Petrov" ~ "Petrov Ivan".
- [ ] **Manual header-row override** — when the header heuristic guesses wrong.
- [ ] **Empty-column removal** — add a `column_delete` diff kind.
- [ ] **GitHub Actions Node 20 bump** — silence the deprecation warning.
- [ ] **More golden fixtures** — larger files, more encoding/Excel traps.

### 🔭 Post-MVP features (currently out of scope)

- [ ] CRM / API source integrations
- [ ] Google Sheets live sync, PDF input
- [ ] Team accounts, roles, shared files
- [ ] Realtime collaboration
- [ ] Fine-tuned / self-hosted model

---

## Русский

### 🟢 Сделано (v0.0.1 → v0.5.0)

- [x] Монорепо, docker-compose, CI, health-check
- [x] Загрузка → потоковый парсинг (CSV/XLSX, кодировки) → профиль → виртуализированная таблица
- [x] Diff-модель + детерминированные детекторы (пустые, дубли, email, телефон, дата, число, пробелы, fuzzy)
- [x] UI ревью (принять/отклонить, массово при уверенности ≥ 0.95) + чистый экспорт + отчёт XLSX
- [x] Петля «спроси, не угадывай» (неоднозначные даты, ключ fuzzy)
- [x] LLM-слой (классификация + нормализация текста) с кешем, бюджетом токенов, PII-guard
- [x] Вход без пароля, владение, лимиты free-тарифа, автоудаление через 7 дней

### 🚀 Веха 1 — Продакшн и развёртывание на VPS

Превратить dev-стек из compose в то, что можно поднять на VPS для реальных пользователей.

- [ ] **Прод-образы Docker** — multi-stage, non-root, без dev-зависимостей, меньше размер (сейчас один dev-образ на приложение со всем воркспейсом).
- [ ] **`docker-compose.prod.yml`** — без публикации портов БД/Redis/MinIO, лимиты ресурсов, restart-политики, секреты через env/secret-файлы.
- [ ] **Reverse proxy + HTTPS** — Caddy или Nginx + Let's Encrypt (авто-TLS); `secure`-cookie; `WEB_URL` на реальном домене.
- [ ] **Инструкция по VPS** — пошагово (сервер, файрвол, установка Docker, деплой, DNS).
- [ ] **Бэкапы** — регулярные дампы Postgres + бэкап бакета MinIO; описанное восстановление.
- [ ] **CI/CD деплой** — сборка и пуш образов по тегу, деплой на VPS (GitHub Actions).
- [ ] **Наблюдаемость** — доставка структурированных логов, базовый мониторинг health/uptime, алерты на ошибки.
- [ ] **Усиление секретов** — реальный `AUTH_JWT_SECRET`, ротация доступов MinIO/Postgres, secret manager.

### 📧 Веха 2 — Реальная почта и аккаунты

- [ ] **Реальная отправка почты** — Resend/Postmark/SMTP для magic-ссылок (dev-log остаётся для локали).
- [ ] **Серверный стор сессий** — отзываемые сессии / «выйти со всех устройств».
- [ ] **Страница аккаунта** — email, тариф, расход за месяц, удалить-мои-данные.

### 🤖 Веха 3 — Улучшения LLM и смена моделей

Провайдер уже сменяемый через env (`LLM_*`) — любой OpenAI-совместимый эндпоинт
(OpenRouter, Gemini, OpenAI, локальный). Планы:

- [ ] **Пресеты моделей и лёгкое переключение** — выбор модели в UI/конфиге; список проверенных моделей.
- [ ] **Платные / более сильные модели** — качество нормализации выше, чем у маленьких free-моделей; выбор модели по тарифу.
- [ ] **Цепочка фолбэка провайдеров** — пробовать модель B, если A залимичена/недоступна.
- [ ] **Офлайн-словарь как фолбэк** — локальный справочник городов/регионов, чтобы частые случаи вообще не ходили в LLM (дешевле, приватнее, детерминированнее).
- [ ] **По-колоночное согласие** — вместо одного флага на файл.
- [ ] **Учёт токенов и лимиты на пользователя** — показывать стоимость LLM по юзеру/тарифу.
- [ ] **Тюнинг промптов и схем** — строже JSON, лучше объединение близких синонимов.

### 💳 Веха 4 — Биллинг

- [ ] **Stripe** — заменить заглушку флага `paid` реальным checkout и webhooks.
- [ ] **Управление тарифом** — upgrade/downgrade, счета, повышенные лимиты для платных.

### 🛠️ Фиксы и техдолг

- [ ] **Экспорт XLSX с сохранением формата** — сейчас чистый экспорт только CSV (отчёт — XLSX).
- [ ] **Fuzzy: блокинг по переставленным токенам** — ловить «Иван Петров» ~ «Петров Иван».
- [ ] **Ручной выбор строки заголовков** — когда эвристика ошиблась.
- [ ] **Удаление пустых колонок** — добавить diff-kind `column_delete`.
- [ ] **Бамп GitHub Actions Node 20** — убрать предупреждение о deprecation.
- [ ] **Больше golden-фикстур** — крупные файлы, больше ловушек кодировок/Excel.

### 🔭 Пост-MVP фичи (сейчас вне scope)

- [ ] Интеграции с CRM / API-источниками
- [ ] Google Sheets live-sync, ввод из PDF
- [ ] Командные аккаунты, роли, общие файлы
- [ ] Realtime-коллаборация
- [ ] Fine-tuned / self-hosted модель
