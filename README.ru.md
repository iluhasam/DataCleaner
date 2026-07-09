# AI Data Cleaner

[English](./README.md) · **Русский**

![CI](https://github.com/iluhasam/DataCleaner/actions/workflows/ci.yml/badge.svg)

Загружаешь кривой Excel/CSV → система находит проблемы, **предлагает** исправления в виде
diff'а, ты принимаешь/отклоняешь → скачиваешь чистый файл + отчёт об изменениях.

**Ключевой принцип:** ИИ никогда не меняет данные молча. Каждое исправление — это
предложение, которое ты просматриваешь и подтверждаешь. Это и есть отличие от «загрузил
в ChatGPT и молись».

> Статус: **MVP готов** (v0.5.0). Что дальше — в [Roadmap](./ROADMAP.md).

---

## Содержание

- [Возможности](#возможности)
- [Архитектура](#архитектура)
- [Быстрый старт](#быстрый-старт)
- [Инструкция по развёртыванию](#инструкция-по-развёртыванию)
  - [Требования](#1-требования)
  - [Запуск (Docker)](#2-запуск-docker)
  - [Первый вход](#3-первый-вход-magic-link)
  - [Конфигурация (.env)](#4-конфигурация-env)
  - [Включить LLM-слой (OpenRouter)](#5-включить-llm-слой-опционально--openrouter)
  - [Включить реальную почту](#6-включить-реальную-почту-опционально)
  - [Локальная разработка без Docker](#7-локальная-разработка-без-docker-опционально)
  - [Про продакшн](#8-про-продакшн)
  - [Решение проблем](#9-решение-проблем)
- [Справочник API](#справочник-api)
- [Разработка](#разработка)

---

## Возможности

- [x] **Итерация 0** — репозиторий, docker-compose, скелет back+front, CI, health-check
- [x] **Итерация 1** — загрузка → парсинг в воркере → профиль файла → виртуализированная таблица
- [x] **Итерация 2** — детерминированные детекторы (пустые, точные дубли, email) + diff-модель + UI принять/отклонить + экспорт
- [x] **Итерация 3** — телефоны, даты, регистр/пробелы, числа-как-текст, нечёткие дубли
- [x] **Итерация 4** — LLM-слой (классификация колонок, нормализация текста) + кеш + бюджет токенов
- [x] **Итерация 5** — auth (magic link), лимиты, автоудаление файлов, владение, полировка UX

**Детекторы**

| Тип | Что делает | Авто-приём? |
|---|---|---|
| empty | флаг пустых строк/колонок | строки: да |
| exact-duplicate | точные дубли строк (по хешу) | да |
| email | валидация + безопасный trim/lowercase + флаг одноразовых доменов | только нормализация |
| whitespace/case | trim + схлопывание пробелов; Title Case | trim: да; регистр: вручную |
| phone | нормализация через libphonenumber (регион по умолчанию BY) | да |
| number | запятая→точка, убор пробелов-тысяч, флаг неоднозначных | да |
| date | → ISO; при неоднозначном порядке дня/месяца задаёт вопрос | нет (ручной) |
| fuzzy-duplicate | похожие строки по выбранной колонке (Jaro-Winkler) | никогда |
| llm-normalize | ИИ-нормализация городов/должностей (по согласию, не-PII) | никогда |

Массовое «принять все» доступно только для детерминированных правок с уверенностью ≥ 0.95.
Всё неоднозначное (fuzzy, даты, LLM) подтверждается вручную.

---

## Архитектура

Монорепо (pnpm workspaces):

```
apps/api          Fastify REST API (auth, загрузки, ревью/экспорт, миграции на старте)
apps/worker       BullMQ-воркер: parse → profile → detect → suggest → (llm) → export; cron очистки
apps/web          React + Vite + Tailwind + TanStack Query/Virtual
packages/shared   zod-схемы и доменные типы для всего приложения
packages/parsing  кодировки/CSV/XLSX, определение заголовков, вывод типов
packages/detectors движок детекторов + все детерминированные детекторы + маршрутизация
packages/storage  клиент MinIO (S3) + NDJSON writer/reader с индексом пагинации
packages/db       Drizzle-схема, клиент, миграции (общие для api + worker)
packages/llm      абстракция LLMProvider, structured-вызовы, кеш, бюджет, задачи
```

**Сервисы** (docker-compose): `api` (:3000), `web` (:5173), `worker`, `postgres`
(:5432), `redis` (:6379), `minio` (:9000 API / :9001 консоль).

**Поток данных.** Загрузка проксируется через API и хранится **иммутабельно** в MinIO.
Воркер парсит её в канонический артефакт **NDJSON** (с байтовыми чекпоинтами в Postgres
для пагинации), профилирует колонки, гоняет детекторы и — при согласии — LLM-проход.
Находки становятся **issues** (сгруппированная сводка), безопасные правки — **предложенными
diff'ами**. Ты принимаешь/отклоняешь; экспорт накладывает принятые diff'ы на иммутабельный
источник → чистый `.csv` + отчёт `.xlsx`. Файлы и производные данные удаляются через 7 дней.

**Стек:** TypeScript (strict, без `any`) · Fastify · Drizzle + PostgreSQL · BullMQ +
Redis · MinIO · React + Vite + Tailwind + TanStack · zod везде.

---

## Быстрый старт

Нужен только **Docker** (с Compose v2). Больше ничего.

```bash
git clone https://github.com/iluhasam/DataCleaner.git
cd DataCleaner
cp .env.example .env
docker compose up --build
```

Открой:

- **Web:** http://localhost:5173
- **API health:** http://localhost:3000/health
- **MinIO console:** http://localhost:9001

Как войти — см. [Первый вход](#3-первый-вход-magic-link).

---

## Инструкция по развёртыванию

### 1. Требования

- **Docker Engine 24+** и **Docker Compose v2** (`docker compose version`).
- Свободные порты на хосте: `5173`, `3000`, `5432`, `6379`, `9000`, `9001`.
- (Опционально, для разработки без Docker) **Node 22+** и **pnpm 9** (`npm i -g pnpm@9`).

### 2. Запуск (Docker)

```bash
cp .env.example .env         # .env никогда не коммитим
docker compose up --build    # добавь -d для фонового режима
```

Поднимутся все шесть сервисов. API на старте применяет миграции БД и создаёт бакет MinIO.
Проверка:

```bash
curl http://localhost:3000/health
# {"status":"ok","services":{"postgres":true,"redis":true}, ...}
```

Полезные команды:

```bash
docker compose logs -f api worker   # следить за логами
docker compose down                 # остановить (данные сохраняются)
docker compose down -v              # остановить и СТЕРЕТЬ тома postgres + minio
```

### 3. Первый вход (magic link)

Вход без паролей. По умолчанию почта в режиме **dev-log** — реальные письма не шлются;
magic-ссылка возвращается в браузер и печатается в логи API.

1. Открой http://localhost:5173 → введи любой email → **Получить ссылку для входа**.
2. В режиме dev-log страница покажет ссылку **«войти по ссылке»** — нажми её. (Также её
   можно взять из `docker compose logs api` — ищи `[email:dev-log]`.)
3. Готово. Сессионная cookie ставится на 30 дней.

Про реальную почту — [раздел 6](#6-включить-реальную-почту-опционально).

### 4. Конфигурация (.env)

Вся конфигурация через переменные окружения (`.env`, не коммитится). Значения по
умолчанию из `.env.example` работают из коробки для локального Docker.

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `API_PORT` | `3000` | порт API |
| `NODE_ENV` | `development` | `development` \| `production` |
| `LOG_LEVEL` | `info` | уровень логов pino |
| `VITE_API_URL` | `http://localhost:3000` | URL API для браузера |
| `DATABASE_URL` | `postgres://adc:...@postgres:5432/adc` | подключение к Postgres |
| `REDIS_HOST` / `REDIS_PORT` | `redis` / `6379` | Redis (BullMQ) |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | `adc_minio` / … | доступ к MinIO |
| `MINIO_ENDPOINT` / `MINIO_PORT` / `MINIO_USE_SSL` | `minio` / `9000` / `false` | эндпоинт MinIO |
| `MINIO_BUCKET` | `adc-files` | имя бакета |
| `WEB_URL` | `http://localhost:5173` | URL фронта (CORS + magic link) |
| `AUTH_JWT_SECRET` | dev-значение | **сменить в проде** (≥16 символов) |
| `MAGIC_LINK_TTL_MIN` | `15` | время жизни magic-ссылки (мин) |
| `EMAIL_PROVIDER` | `dev-log` | `dev-log` \| `smtp` |
| `EMAIL_FROM` | `AI Data Cleaner <no-reply@localhost>` | отправитель |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | — | SMTP (при `smtp`) |
| `FILE_TTL_DAYS` | `7` | удалять файлы через N дней |
| `LLM_PROVIDER` | `disabled` | `disabled` \| `openai-compatible` |
| `LLM_BASE_URL` | `https://openrouter.ai/api/v1` | эндпоинт LLM |
| `LLM_API_KEY` | — | ключ LLM |
| `LLM_MODEL` | — | id модели |
| `LLM_TOKEN_BUDGET` | `100000` | лимит токенов на задачу |
| `LLM_REFERER` / `LLM_TITLE` | localhost / … | заголовки атрибуции OpenRouter |

После правки `.env` пересоздай затронутые сервисы, чтобы подхватили значения:

```bash
docker compose up -d --force-recreate api worker
```

### 5. Включить LLM-слой (опционально — OpenRouter)

LLM-слой **выключен по умолчанию**, и приложение полностью работает без него. Чтобы
включить классификацию колонок + нормализацию свободного текста (напр. города
`мск → Москва`):

1. Заведи аккаунт на [openrouter.ai](https://openrouter.ai) и получи API-ключ.
2. Выбери модель на странице **Models** (фильтр **Free**; id заканчиваются на `:free` —
   они ротируются, бери актуальную).
3. Пропиши в `.env`:
   ```env
   LLM_PROVIDER=openai-compatible
   LLM_BASE_URL=https://openrouter.ai/api/v1
   LLM_API_KEY=sk-or-...
   LLM_MODEL=openai/gpt-oss-20b:free
   ```
4. `docker compose up -d --force-recreate worker`
5. В приложении загрузи файл и поставь галочку согласия **«Использовать ИИ»**. PII-колонки
   (ФИО, email, телефон) на нормализацию не отправляются. Free-модели дают rate-limit
   (429); провайдер повторяет запрос автоматически.

Тот же провайдер работает и с OpenAI-совместимым эндпоинтом Google Gemini или с OpenAI —
просто поменяй `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY`.

### 6. Включить реальную почту (опционально)

По умолчанию вход через dev-log (без реальных писем). Для реальной отправки через SMTP:

```env
EMAIL_PROVIDER=smtp
EMAIL_FROM=AI Data Cleaner <no-reply@yourdomain>
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
```

Для доставляемости лучше транзакционный сервис (Resend/Postmark/Mailgun), а не личный
SMTP. Затем `docker compose up -d --force-recreate api`.

### 7. Локальная разработка без Docker (опционально)

Postgres, Redis и MinIO всё равно нужны — проще поднять только их в Docker, а приложения
на хосте:

```bash
docker compose up -d postgres redis minio
pnpm install
# укажи DATABASE_URL/REDIS_HOST/MINIO_ENDPOINT на localhost в переменных окружения
pnpm dev:api      # Fastify на :3000
pnpm dev:web      # Vite на :5173
pnpm dev:worker   # BullMQ-воркер
```

### 8. Про продакшн

Прод-развёртывание (VPS, HTTPS, прод-образы, CI/CD) **пока не автоматизировано** — см.
[Roadmap](./ROADMAP.md). Прежде чем открывать реальным пользователям, минимум:

- задать надёжный `AUTH_JWT_SECRET` (не dev-дефолт);
- поднять за HTTPS (cookie помечаются `secure` при `NODE_ENV=production`);
- настроить реальную почту (`EMAIL_PROVIDER=smtp`);
- закрыть MinIO/Postgres/Redis (не публиковать их порты наружу);
- задать `WEB_URL` на реальный домен (CORS + magic-ссылки).

### 9. Решение проблем

- **Не показывается ссылка входа / нет письма:** ты в `dev-log`. Смотри
  `docker compose logs api` на `[email:dev-log]`, либо настрой SMTP.
- **Правки бэкенда не перезагружаются (Windows):** `tsx watch` не видит изменения в
  bind-mount на Windows — сделай `docker compose restart api worker`.
- **`type "..." already exists` на старте:** устаревший том Postgres от старой схемы.
  В dev сбрось: `docker compose down -v && docker compose up`.
- **LLM ничего не делает / статус `skipped`:** провайдер не настроен — задай `LLM_*` (§5).
- **LLM `429` / частичные предложения:** free-модели лимитируют; повтори или возьми
  платную модель.
- **Порт занят:** останови конфликтующий процесс или поменяй порт в `docker-compose.yml`.

---

## Справочник API

Публичные: `GET /health` · `POST /auth/request` · `POST /auth/verify` · `GET /auth/me` ·
`POST /auth/logout`

С авторизацией (cookie-сессия + проверка владельца):

- `POST /files` — загрузка (multipart, ≤20 МБ) → постановка parse
- `GET /jobs/:id` — статус/прогресс задачи
- `GET /files/:id/profile` — колонки, типы, предупреждения, статус LLM
- `GET /files/:id/rows?offset&limit` — строки постранично
- `GET /files/:id/issues` — сгруппированная сводка проблем
- `GET /files/:id/diffs` · `PATCH /files/:id/diffs` — список / принять-отклонить (масс. ≥0.95)
- `POST /files/:id/consent` — переключить LLM-слой
- `GET /files/:id/questions` · `POST /files/:id/answers` · `POST /files/:id/redetect`
- `POST /files/:id/export` · `GET /files/:id/export` · `GET /files/:id/download?which=clean|report`

---

## Разработка

```bash
pnpm install
pnpm lint          # eslint (без `any`)
pnpm typecheck     # tsc по всем пакетам
pnpm test          # vitest (llm, detectors, parsing, api)
pnpm build         # сборка всех пакетов
```

**Соглашения**

- Коммиты: Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- Ветки: `main` всегда рабочий; фичи в `feat/*`, багфиксы в `fix/*`.
- Секреты: `.env` не коммитим; pre-commit hook сканирует на утёкшие ключи.
- CI (GitHub Actions): lint + typecheck + test + build на каждый push. Красный CI — мерж запрещён.
- PII: логи никогда не содержат значений ячеек (только id/колонки/счётчики).

История релизов — в [CHANGELOG.md](./CHANGELOG.md), планы — в [ROADMAP.md](./ROADMAP.md).
