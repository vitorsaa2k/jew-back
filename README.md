# jew-back

Backend for a single-shop jewelry e-commerce and production management platform.

Stack: Node.js, TypeScript, Hono, PostgreSQL, Prisma, Zod, Vitest, Docker.

## Prerequisites

- Node.js 24+
- npm
- Docker Desktop (for PostgreSQL and Redis)

## Quick start

```bash
npm install
Copy-Item .env.example .env
docker compose up -d db redis
npm run prisma:generate
npm run prisma:migrate:deploy
npm run dev
```

Health checks:

```bash
curl http://localhost:3000/api/v1/health
curl http://localhost:3000/api/v1/health/ready
```

`/health` is a liveness probe. `/health/ready` checks PostgreSQL and, when `JOBS_ENABLED=true`, Redis; it returns `503` when a required dependency is unavailable.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the API with watch mode |
| `npm run build` | Generate Prisma client and compile TypeScript |
| `npm start` | Run the compiled server from `dist/` |
| `npm run typecheck` | Type-check without emitting |
| `npm test` | Run the unit and route tests |
| `npm run test:watch` | Run unit and route tests in watch mode |
| `npm run test:integration` | Run PostgreSQL integration tests |
| `npm run prisma:generate` | Generate the Prisma client |
| `npm run prisma:validate` | Validate the Prisma schema |
| `npm run prisma:migrate` | Create/apply development migrations |
| `npm run prisma:migrate:deploy` | Apply committed migrations |
| `npm run prisma:studio` | Open Prisma Studio |

## Database

Docker Compose runs PostgreSQL 17 on host port `5433` (port `5432` is often occupied by a local PostgreSQL installation) and Redis 7 on host port `6380`.

```bash
docker compose up -d db redis
npm run prisma:migrate:deploy
```

Environment variables live in `.env`; see `.env.example`. The database URL must be a PostgreSQL connection string. `DEFAULT_CURRENCY` controls storefront pricing and defaults to `BRL`. Reference images use `STORAGE_LOCAL_DIR` (`storage/uploads` by default), and `STORAGE_MAX_FILE_BYTES` limits each upload.

Payments use the mock provider by default. `PAYMENT_WEBHOOK_SECRET` signs webhook bodies with HMAC-SHA256; the signature is sent in `x-mock-signature`. Production startup rejects a missing payment webhook secret.

Background jobs use `REDIS_URL` (default `redis://localhost:6380`). `JOBS_ENABLED=true` starts the BullMQ workers and schedulers; set it to `false` for API-only processes without Redis. Notification email uses a logging mock by default, WhatsApp is disabled, and the mock metal price provider is rejected in production. Job intervals are controlled by `QUOTATION_EXPIRY_INTERVAL_MINUTES`, `METAL_RATE_SYNC_INTERVAL_MINUTES` and `NOTIFICATION_SWEEP_INTERVAL_MINUTES`.

Request hardening is enabled by default. Mutating browser requests must carry an `Origin` matching `FRONTEND_URL`; the payment webhook is exempt because it is server-to-server. Login/register and webhook endpoints have in-memory fixed-window rate limits controlled by `RATE_LIMIT_ENABLED`, `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`, `WEBHOOK_RATE_LIMIT_MAX` and `WEBHOOK_RATE_LIMIT_WINDOW_SECONDS`. Non-multipart request bodies are limited by `REQUEST_BODY_LIMIT_BYTES`; uploads keep their dedicated file limit. Every response includes `X-Request-Id`, and requests can supply their own correlation ID. Rate limits are per process; a multi-instance deployment should use a shared Redis-backed limiter. Client IPs come from the socket unless `TRUST_PROXY=true`, which must only be used behind a proxy that overwrites forwarded IP headers.

Integration tests use a separate database and live Redis. Create `jew_test`, apply migrations, then run the suite:

```bash
docker compose up -d db redis
docker exec jew-back-db psql -U jew -d postgres -c "CREATE DATABASE jew_test"
$env:DATABASE_URL='postgresql://jew:jew_dev_password@localhost:5433/jew_test?schema=public'
npm run prisma:migrate:deploy
npm run test:integration
```

Override the default test database with `TEST_DATABASE_URL` and the default Redis with `TEST_REDIS_URL`.

## Current API surface

- Health: `GET /api/v1/health` (liveness), `GET /api/v1/health/ready` (PostgreSQL and optional Redis readiness)
- Auth: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- Employees: `POST`, `GET /api/v1/employees`, `PATCH /api/v1/employees/:id`
- Materials: public read, manager writes, purity management
- Categories: public read, manager writes
- Products: public read with live prices, manager writes and soft archive
- Pricing: manager metal rates and rules, public and staff price calculation
- Customers: `GET/PATCH /api/v1/customers/me`, dashboard CRUD under `/api/v1/dashboard/customers`
- Storefront: `GET /api/v1/store/products`, `/store/products/:id`, `/store/categories`
- Custom requests: customer submission, manager review, protected image attachments
- Quotations: manager create/edit/send, customer accept/reject, lazy expiry
- Orders: customer checkout, accepted-quotation conversion, pricing snapshots, status history
- Payments: mock provider initialization, signed webhook, manual pickup confirmation
- Dashboard orders: list/detail, status transitions, customer and internal pricing data
- Production: generated tasks, manager assignment and history, employee task updates and image attachments
- Employee tasks: assigned task list/detail under `/api/v1/employee/tasks`
- Notifications: authenticated inbox, read state and per-type email/WhatsApp preferences
- Background jobs: notification delivery, quotation expiry, metal rate sync and delivery sweep via Redis/BullMQ

See [API contract](docs/api-contract.md) for request and response details.

## Docker image

```bash
docker build -t jew-back:latest .
docker run --rm -p 3000:3000 --env-file .env jew-back:latest
```

Migrations are not applied by the runtime image. Run `npm run prisma:migrate:deploy` from the host or CI before starting the container. The image includes a `HEALTHCHECK` against `/api/v1/health`; use `/api/v1/health/ready` in your orchestrator readiness probe.

## Documentation

- [Architecture](docs/architecture.md)
- [API contract](docs/api-contract.md)
- [Decisions](docs/decisions.md)
- [Progress](docs/progress.md)
