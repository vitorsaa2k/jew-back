# Architecture

## Overview

Backend for a single-shop jewelry e-commerce and production management platform. The application is a modular monolith built with Node.js, TypeScript, Hono, PostgreSQL, Redis and Prisma.

Current status: Phase 8 complete. Authentication, catalog, pricing, customers, custom requests, quotations, orders, mock payment processing, production tracking, notifications, background jobs, security hardening, readiness checks and end-to-end integration tests are implemented.

## Stack

| Concern | Choice |
| --- | --- |
| Runtime | Node.js 24 |
| Language | TypeScript 7, strict mode |
| HTTP | Hono 4 + `@hono/node-server` |
| Database | PostgreSQL 17 |
| ORM | Prisma 7.10.1 + `@prisma/adapter-pg` |
| Queue | Redis 7 + BullMQ 6 + ioredis |
| Validation | Zod 4 |
| Testing | Vitest 5 |
| Containers | Docker + Docker Compose |
| Password hashing | Argon2id |

## Directory layout

```text
src/
├── modules/
│   ├── auth/           # login, registration, sessions
│   ├── users/          # employees and owner bootstrap
│   ├── materials/      # precious metals and purities
│   ├── categories/     # product categories
│   ├── catalog/        # products, images and variants
│   ├── pricing/        # rates, rules, engine and calculations
│   ├── customers/      # customer profiles
│   ├── custom-requests/# commission requests and attachments
│   ├── quotations/     # custom quotation lifecycle
│   ├── orders/         # order lifecycle, snapshots and history
│   ├── payments/       # payment records, webhook and manual confirmation
│   ├── production/     # production tasks, assignment, history and attachments
│   ├── notifications/  # inbox, preferences and delivery orchestration
│   └── health/
├── integrations/
│   ├── email/          # email provider contract, mock and disabled providers
│   ├── messaging/      # WhatsApp provider contract and disabled provider
│   ├── metal-prices/   # metal price provider contract, mock and disabled providers
│   └── payments/       # provider contract, mock provider and factory
├── jobs/               # BullMQ queues, workers and schedulers
├── shared/
│   ├── auth/           # roles and permissions
│   ├── database/       # Prisma client lifecycle and error mapping
│   ├── errors/         # AppError hierarchy + handlers
│   ├── http/           # response envelope helpers
│   ├── middleware/     # auth, request context, origin guard, rate limiting and body limits
│   ├── money/          # Decimal and currency helpers
│   ├── types/          # shared API types
│   └── validation/     # Zod request parsing helpers
├── integration/        # cross-module end-to-end integration tests
├── test-utils/         # in-memory repositories and test app factory
├── config/             # validated environment
├── generated/prisma/   # generated Prisma client (gitignored)
├── app.ts              # Hono app factory
├── container.ts        # dependency wiring
└── server.ts           # process entry point
```

Planned domains: `settings`. Integrations belong in `src/integrations/`, background jobs in `src/jobs/`.

## Layering rules

- Route handlers stay thin: parse/validate input, call a service, return the envelope.
- Business logic lives in services inside each module.
- Repositories isolate query logic. Each repository has a Prisma implementation and an in-memory test implementation.
- `container.ts` constructs repositories and services; `app.ts` receives dependencies through its factory argument.
- Shared infrastructure is generic. Domain code does not import from another domain's internals, except the catalog service which composes pricing services, and order/payment orchestration which calls the production task generator interface.
- No microservices. No multi-tenancy. No tenant identifiers.

## Request lifecycle

1. `server.ts` validates environment, connects to PostgreSQL, starts BullMQ workers and schedulers when jobs are enabled, then starts Hono.
2. Global middleware: request ID and structured request logging (logging skipped in tests), security headers, CORS from `FRONTEND_URL`, browser origin guard for unsafe methods, and a non-multipart request body limit.
3. Routes are mounted under `/api/v1`.
4. Auth, login/register and payment-webhook rate limits run before the affected handlers.
5. Handlers validate input with Zod helpers and call services.
6. Success responses use `{ success: true, data, message }`.
7. Errors throw `AppError` subclasses and are converted by the centralized `onError` handler.
8. Unknown routes return the structured `NOT_FOUND` envelope.

## Configuration

`src/config/env.ts` validates `process.env` once with Zod and exports a frozen object. Modules never read `process.env` directly.

| Variable | Rules |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production`; defaults to `development` |
| `PORT` | Integer 1-65535; defaults to `3000` |
| `DATABASE_URL` | Required PostgreSQL connection string |
| `FRONTEND_URL` | Required URL used for CORS |
| `DEFAULT_CURRENCY` | Three-letter ISO 4217 code; defaults to `BRL` |
| `SESSION_SECRET` | Required, minimum 32 characters |
| `SESSION_TTL_DAYS` | Integer 1-365; defaults to `7` |
| `SESSION_COOKIE_NAME` | Cookie-safe name; defaults to `jew_session` |
| `SESSION_COOKIE_SAME_SITE` | `lax`, `strict` or `none`; defaults to `lax` |
| `SESSION_COOKIE_SECURE` | Boolean; required `true` when SameSite is `none` |
| `SESSION_COOKIE_DOMAIN` | Optional cookie domain |
| `STORAGE_DRIVER` | `local`; defaults to `local` |
| `STORAGE_LOCAL_DIR` | Local upload directory; defaults to `storage/uploads` |
| `STORAGE_MAX_FILE_BYTES` | Upload size limit; defaults to `5242880`, maximum `52428800` |
| `PAYMENT_PROVIDER` | `mock`; defaults to `mock` |
| `PAYMENT_WEBHOOK_SECRET` | Optional with mock development fallback, minimum 16 characters; required in production |
| `REDIS_URL` | Redis connection string; defaults to `redis://localhost:6380` |
| `JOBS_ENABLED` | Boolean; defaults to `true`; also controls the Redis readiness probe |
| `RATE_LIMIT_ENABLED` | Boolean; defaults to `true`; disabled at app level when `NODE_ENV=test` |
| `AUTH_RATE_LIMIT_MAX` | Integer 1-10000; defaults to `20` |
| `AUTH_RATE_LIMIT_WINDOW_SECONDS` | Integer 1-3600; defaults to `60` |
| `WEBHOOK_RATE_LIMIT_MAX` | Integer 1-100000; defaults to `120` |
| `WEBHOOK_RATE_LIMIT_WINDOW_SECONDS` | Integer 1-3600; defaults to `60` |
| `TRUST_PROXY` | Boolean; defaults to `false`; enable only behind a trusted proxy that overwrites forwarded IP headers |
| `REQUEST_BODY_LIMIT_BYTES` | Integer 1024-50000000; defaults to `1048576` |
| `QUOTATION_EXPIRY_INTERVAL_MINUTES` | Integer 1-1440; defaults to `10` |
| `METAL_RATE_SYNC_INTERVAL_MINUTES` | Integer 1-1440; defaults to `30` |
| `NOTIFICATION_SWEEP_INTERVAL_MINUTES` | Integer 1-1440; defaults to `5` |
| `EMAIL_PROVIDER` | `mock` or `disabled`; defaults to `mock` |
| `EMAIL_FROM` | Sender email address; defaults to `no-reply@example.com` |
| `WHATSAPP_PROVIDER` | `disabled`; defaults to `disabled` |
| `METAL_PRICE_PROVIDER` | `mock` or `disabled`; defaults to `mock`, rejected in production |

Invalid configuration aborts startup with a readable issue list. `prisma.config.ts` also loads `.env` because Prisma CLI does not load it automatically in v7.

## Database

- `prisma/schema.prisma` uses the `prisma-client` generator. Output is `src/generated/prisma` and is gitignored.
- Generated imports use `.ts` extensions. Source imports use `.ts` extensions too; `tsc` rewrites them to `.js` on build.
- `src/shared/database/prisma.ts` creates one `PrismaClient` with the `PrismaPg` adapter.
- Startup runs `SELECT 1`; failure exits the process.
- `SIGINT`/`SIGTERM` close the HTTP server, stop BullMQ workers and queues, disconnect Prisma and force exit after 10 seconds.
- Prisma error helpers translate unique (`P2002`), not-found (`P2025`) and foreign-key (`P2003`) failures.

Catalog tables:

| Table | Purpose |
| --- | --- |
| `materials`, `material_purities` | Precious metals and purity factors |
| `metal_rates` | Append-only reference price per gram, material and currency |
| `product_categories` | Catalog categories |
| `products`, `product_images`, `product_variants` | Catalog records and sellable variants |
| `pricing_rules` | Global, category or product cost and margin rules |
| `customers` | Customer profiles, optional link to a user account, contact and address |
| `custom_order_requests` | Customer commission requests with optional material and purity |
| `custom_request_attachments` | Protected reference-image metadata and storage keys |
| `quotations` | Direct jewelry spec, cost breakdown, final price and lifecycle |
| `orders` | Order header, delivery snapshot, totals and lifecycle |
| `order_items`, `order_customizations` | Purchased lines and custom-order detail |
| `pricing_snapshots` | Immutable rate, rule and price breakdown for each line |
| `payments`, `payment_events` | Payment state and idempotent provider events |
| `order_status_history` | Append-only order and payment status transitions |
| `notifications` | Persisted in-app notifications with recipient snapshot and dedupe key |
| `notification_preferences` | Per-user, per-type email and WhatsApp opt-in flags |
| `notification_deliveries` | One external delivery attempt track per notification and channel |

Database-level invariants:

- Purity factors are greater than zero and at most one.
- Metal rates are positive and currencies are three uppercase letters.
- Product weights are positive when present; fixed prices are non-negative.
- A pricing rule cannot target a product and a category at the same time.
- Partial unique indexes enforce one active rule per global, product or category scope.
- Migration `20261127132745_phase3_catalog_pricing` seeds Gold, Silver and five purities.
- Orders require unique order numbers and at most one order per quotation.
- Payment provider event IDs are globally unique; provider payment IDs are unique per provider.
- Order, payment, snapshot and line amounts are non-negative; quantities and payment amounts are positive.
- Notification dedupe keys and `(notificationId, channel)` delivery pairs are unique.
- Provider metal rates are unique per material, currency, source and `source_ref`; manual rates keep `source_ref` null.

## Pricing

- All money, weight and factor arithmetic uses Prisma `Decimal`; no JavaScript floating point.
- Public prices use the latest `MetalRate` for the variant material and default currency where `recordedAt <= now`.
- Rule precedence: variant rule, product rule, category rule, global rule.
- Variant fixed price takes precedence over material calculation.
- `CUSTOM_ORDER` variants without a fixed price return `priceOnRequest: true`.
- Modified formula: `metalCost = weight * rate * purityFactor * (1 + loss)`.
- `baseCost = metalCost + laborCost + additionalCosts`.
- `unitPrice = round(baseCost * (1 + margin) + adjustment)`; margins are markup, not gross margin. `totalPrice = unitPrice * quantity`.
- Currency rounding uses `ROUND_HALF_UP` with the currency's ISO minor-unit count.
- Public product responses never expose costs, margins, rule IDs, rate IDs or breakdowns. Staff calculation responses include the breakdown.

## Customers and custom requests

- Registration creates a `Customer` linked to the user. If a manager already created a customer with the same email, registration links that record instead of creating a duplicate.
- Customer email is unique and lowercase. Linked profile email is immutable through the customer self endpoint.
- Custom requests store jewelry type, optional material, purity and approximate weight, size, description and customization notes.
- Attachments are image metadata plus a storage key. Binary data never enters PostgreSQL.
- `StorageAdapter` has `put`, `get` and `delete`. The local filesystem adapter is for development; an S3-compatible adapter can replace it without changing services.
- Upload validation checks declared type, magic bytes, byte size and attachment count before storage.
- Attachment downloads require the owning customer or a manager and stream through the API. No public static directory is served.

## Quotations

- A quotation stores its own jewelry spec plus cost inputs; it does not depend on a quotation-item table.
- Cost fields are decimal strings: material, labor, additional, discount and manual adjustment. `subtotal = material + labor + additional`.
- The server computes `finalPrice = round(subtotal - discount + manualAdjustment)` with currency rules. It rejects non-positive final prices and ignores any client final price.
- `DRAFT` quotes can be edited and sent. `SENT` quotes can be accepted or rejected by the owning customer. Managers cannot accept or reject.
- Creating a quote from a `PENDING` request moves the request to `UNDER_REVIEW`. Sending sets it to `QUOTED`. Acceptance and rejection set terminal request states.
- Expiry is lazy on list, detail, accept and reject. A `SENT` quote past `expiresAt` becomes `EXPIRED`; the linked request becomes `EXPIRED` only when no other `DRAFT` or `SENT` quote remains.
- Status synchronization is done in the service after the quote write. A database transaction would tighten the multi-row update; current sequences are ordered so failures leave a recoverable draft/sent state.

## Orders

- Customers create catalog orders directly; managers can create an order from an accepted, unexpired quotation.
- The service recalculates every catalog line server-side with the current rate and active pricing rule. Clients cannot submit prices.
- Each line stores a `PricingSnapshot` with the material, purity, weight, rate ID and timestamp, rule ID/name/version and full calculated breakdown.
- Product names, variant names, customization details and delivery fields are copied into the order so later catalog edits do not rewrite history.
- Order amounts are `Decimal` strings. `subtotal` equals `total` in this phase; shipping and discounts are not modeled yet.
- Status transitions are `PENDING_PAYMENT -> CONFIRMED -> IN_PRODUCTION -> READY -> DELIVERED`, with cancellation allowed before delivery.
- `CONFIRMED` requires a `PAID` payment or a `PAYMENT_ON_PICKUP` payment, which a manager can confirm manually.
- Customers see only their own orders and a safe DTO. Managers see all orders with customer, payment provider data and internal pricing snapshots.
- Checkout creates and commits the order first, then initializes the provider payment. Provider failure marks the payment failed but retains the order.

## Payments

- `PaymentProvider` isolates create-payment and webhook verification. The only implementation is `mock`.
- PIX and card payments start as `PENDING`; pickup payments are confirmed manually by staff after payment at the counter.
- The webhook endpoint is unauthenticated but requires a valid HMAC-SHA256 payload signature.
- Webhook amounts and currencies must match the stored payment when supplied.
- Processing is idempotent: `PaymentEvent.providerEventId` is unique, and duplicates return success without changing state.
- Successful payment in `PENDING_PAYMENT` moves the order to `CONFIRMED` in the same database transaction.
- Payment and order status changes append rows to `order_status_history`.
- Refund events update payment and order payment status; they do not currently restock or reverse production work.

## Notifications

- Domain services publish `NotificationEvent` values through the `NotificationPublisher` interface. Tests default to a no-op publisher; the production container uses a safe publisher that logs failures instead of breaking the domain transaction.
- Routing: `NEW_ORDER`, `QUOTATION_ACCEPTED` and `PRODUCTION_PROBLEM` go to active owners and managers; `PAYMENT_CONFIRMED`, `ORDER_STATUS_CHANGED`, `PRODUCTION_STARTED`, `PRODUCTION_COMPLETED`, `ORDER_READY` and `NEW_QUOTATION` go to the owning customer; `PRODUCTION_ASSIGNED` goes to the assigned employee.
- Notification rows persist synchronously with a recipient snapshot and a unique dedupe key. Repeating an event does not create a second notification or enqueue a second delivery.
- In-app notifications are always available. Email defaults to enabled and WhatsApp defaults to disabled per user and type; users can change both through the preferences API.
- External sends are represented by one `notification_deliveries` row per notification and channel. Disabled providers create a `SKIPPED` row without sending. Delivery workers skip already `SENT` or `SKIPPED` rows.
- Delivery jobs use deterministic `delivery-<id>` job IDs, five attempts with exponential backoff, and a sweep scheduler that re-enqueues stale `PENDING` or `FAILED` deliveries below the attempt limit.
- Email uses `EmailProvider`. The mock provider logs and returns a fake provider message ID; the disabled provider never sends. WhatsApp uses the same contract and is disabled in this phase.

## Background jobs

- BullMQ queues use the `jew` prefix and a dedicated ioredis client per queue or worker.
- `notification-delivery` processes external notification deliveries with concurrency 5.
- `scheduled-jobs` uses idempotent `upsertJobScheduler` entries: quotation expiry every 10 minutes, metal rate sync every 30 minutes and delivery sweep every 5 minutes. Intervals are configurable.
- Jobs start only after PostgreSQL connects and before the HTTP listener starts. Startup fails if Redis is unreachable while `JOBS_ENABLED=true`. Shutdown closes workers, queues and Redis clients before disconnecting Prisma.
- Unit and route tests use in-memory repositories and a no-op delivery queue. The Phase 7 integration test runs against PostgreSQL and live Redis.
- Scheduled metal sync reads active materials, validates provider quotes, stores append-only rates with `isManual=false` and skips duplicate `sourceRef` values. Provider failures return `503` through the manual sync endpoint. Manual routes created by staff keep `isManual=true`.
- The mock metal price provider is rejected in production; a real provider adapter must be added before production sync is enabled.

## Storefront

- Public storefront routes are read-only and unauthenticated.
- Product search matches name and description case-insensitively.
- Filters support category ID or slug, product type, material ID or code. Material filters match active variants only.
- Sorts: newest, oldest, name ascending/descending and lowest active variant price ascending/descending.
- Price sorting is computed in the service because price comes from live pricing. It loads at most 1000 matching products; larger sets return a validation error instead of unbounded memory use.
- Category responses expose only ID, name, slug and description.

## Testing

- Unit and route tests use Vitest with colocated `*.test.ts` files and in-memory repositories. No database is required.
- Database integration tests use `*.integration.test.ts` files, a separate `vitest.integration.config.ts` and a disposable PostgreSQL database.
- Default integration database: `jew_test` on port `5433`. Override it with `TEST_DATABASE_URL`.
- Integration tests also use live Redis on port `6380`. Override it with `TEST_REDIS_URL`.
- Run `npm run test:integration` after applying migrations to the test database and starting Redis.
- `src/integration/phase8.integration.test.ts` covers the owner/customer/staff journey: catalog setup through APIs, storefront pricing, checkout, signed webhook confirmation, production assignment and completion, delivery, custom request to accepted quotation to order, cross-customer isolation and security middleware behavior.
- Security middleware has focused unit tests in `src/shared/middleware/security.test.ts`; readiness logic and health routes are tested in `src/modules/health/readiness.test.ts`.

## Security baseline

- CORS restricted to `FRONTEND_URL` with credentials enabled.
- Unsafe browser requests must carry an `Origin` matching `FRONTEND_URL` or the API origin. Unknown origins and `Origin: null` return `403`; the server-to-server payment webhook is exempt.
- Hono `secureHeaders` applied globally.
- Passwords use Argon2id; sessions use HMAC-hashed random tokens in HttpOnly cookies. Production rejects `SESSION_COOKIE_SECURE=false`; cookies are Secure by default in production.
- Role permissions are enforced server-side by middleware.
- Login/register and payment-webhook endpoints use in-memory fixed-window rate limits. `429` responses include `Retry-After`; limits are disabled at app level during tests. Client IPs come from the socket unless `TRUST_PROXY=true`, in which case forwarded headers must be set by a trusted proxy.
- Non-multipart bodies are limited by `REQUEST_BODY_LIMIT_BYTES`; uploads use magic-byte validation and the per-file storage limit.
- Public catalog endpoints hide inactive, unpublished and archived records by default.
- Frontend-provided prices and permissions are never trusted.
- Payment webhooks require an HMAC-SHA256 signature in constant-time comparison; events are idempotent.
- Attachment downloads require the owner or a manager and are never served from a public static directory.
- Internal errors are hidden in production responses.

## Observability and readiness

- Every response includes `X-Request-Id`. A client-supplied value is accepted only when it matches a short safe character set; otherwise the API generates a UUID.
- Non-test environments emit one structured JSON log line per request with request ID, method, path, status, duration and user ID when authenticated. Unhandled errors include the request ID.
- `GET /api/v1/health` is a liveness probe and does not query dependencies.
- `GET /api/v1/health/ready` checks PostgreSQL with `SELECT 1` and checks Redis only when `JOBS_ENABLED=true`. Each probe has a two-second timeout; any required failure returns `503 SERVICE_UNAVAILABLE` with the failed checks.
- The Docker runtime image has a `HEALTHCHECK` against the liveness endpoint.

## Performance review

- Indexes cover foreign keys, status/date filters, order numbers, payment provider IDs, notification inbox queries and delivery sweeps.
- Pagination is capped at 100 for most lists and 50 order lines; storefront price sorting is capped at 1000 matching products.
- Price calculation is still performed per variant on product reads (ADR-014). This is a known N+1-style query pattern. Phase 8 reviewed the workload and kept the current design because rates and rules are indexed, traffic is single-shop, and batching would add cache invalidation and consistency complexity. Revisit with profiling data or a cache layer.
- Readiness probes use short timeouts so an unhealthy dependency cannot hang the endpoint.
- Full end-to-end evidence lives in `src/integration/phase8.integration.test.ts`.

## Docker

- `docker-compose.yml` runs PostgreSQL (`postgres:17-alpine`) on host port `5433` and Redis 7 on host port `6380`, each with a named volume and healthcheck.
- `Dockerfile` builds the API in three stages: dependencies, build (`prisma generate` + `tsc`), production runtime.
- The runtime image contains compiled JavaScript and production dependencies only.
- The runtime image exposes a `HEALTHCHECK` against `/api/v1/health`; use `/api/v1/health/ready` for orchestrator readiness.
- Migrations are applied from the host or CI with `npm run prisma:migrate:deploy`; the runtime image does not ship the Prisma CLI.
