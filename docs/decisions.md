# Decisions

## ADR-001: Modular monolith

Status: accepted (Phase 1)

Organize by business domain inside one deployable process. Single-shop scope means no tenant isolation and no microservices. Domain modules share infrastructure but keep business logic local.

## ADR-002: npm as package manager

Status: accepted (Phase 1)

The repository already used `package-lock.json` and an npm-installed `node_modules`. Standardize on npm. The leftover `pnpm-workspace.yaml` is not used by the build.

## ADR-003: Prisma 7.10.1 pinned

Status: accepted (Phase 1)

Prisma ORM 7 is stable and Rust-free. The npm `latest` tag currently points to `8.0.0-rc.35`, so `prisma`, `@prisma/client` and `@prisma/adapter-pg` are pinned to `7.10.1` until Prisma 8 is stable and reviewed.

Consequences:

- `prisma.config.ts` holds the datasource URL; the schema datasource block has no `url`.
- The `prisma-client` generator outputs TypeScript to `src/generated/prisma` (gitignored).
- `PrismaClient` requires the `@prisma/adapter-pg` driver adapter.
- Prisma CLI does not load `.env`; `prisma.config.ts` imports `dotenv/config`.

## ADR-004: ESM, NodeNext and TypeScript import extensions

Status: accepted (Phase 1)

The project is ESM (`"type": "module"`). Source imports use explicit `.ts` extensions and the Prisma generator emits `.ts` imports. `tsconfig.json` enables `allowImportingTsExtensions` and `rewriteRelativeImportExtensions`, so:

- `tsx` runs source directly in development.
- `tsc` emits `.js` files with rewritten `.js` import specifiers for `node dist/server.js`.

Fallback if Prisma-generated code or TypeScript 7 becomes incompatible: pin TypeScript 5.9 and keep the same import strategy.

## ADR-005: Empty baseline migration

Status: accepted (Phase 1)

Phase 1 defines no business models, but the migration pipeline must be proven. A baseline migration containing only a SQL comment is applied with `prisma migrate deploy`, creating `_prisma_migrations`. Phase 2 adds the first real schema migration.

## ADR-006: PostgreSQL host port 5433

Status: accepted (Phase 1)

A local PostgreSQL instance already listens on `5432`. Docker Compose maps container port `5432` to host `5433`. `POSTGRES_PORT` and `DATABASE_URL` keep this configurable.

## ADR-007: No Redis or BullMQ yet

Status: superseded by ADR-032 (Phase 7)

Background jobs, caching and queues are not required for foundation work. Add Redis/BullMQ only when a phase introduces asynchronous work.

## ADR-008: Centralized environment validation

Status: accepted (Phase 1)

`src/config/env.ts` validates all required variables with Zod and exports a frozen object. Business modules never read `process.env`. Startup fails fast with a readable list of invalid variables.

## ADR-009: Decimal-only financial arithmetic

Status: accepted (Phase 1, enforced in later phases)

Never use JavaScript floating-point arithmetic for money, prices, weights or totals. Use Prisma `Decimal` and decimal arithmetic in services. API values are serialized as strings.

## ADR-010: Database-only Docker Compose

Status: superseded by ADR-036 (Phase 7)

`docker-compose.yml` starts PostgreSQL only. The backend Dockerfile builds a separate production image. Migrations run from the host or CI using `npm run prisma:migrate:deploy`; the runtime image does not include the Prisma CLI. A full compose stack can be added later if deployment requires it.

## ADR-011: Known audit advisory in Prisma CLI dependency

Status: observed (Phase 1)

`npm audit` reports a high-severity ReDoS advisory in `effect`, pulled transitively by `@prisma/config` (Prisma CLI tooling, development dependency). No fixed Prisma 7 release exists; npm suggests downgrading to Prisma 6.12, which is rejected. The advisory does not affect the production runtime image, which installs with `--omit=dev`. Revisit on Prisma 8 stable.

## ADR-012: Single storefront currency

Status: accepted (Phase 3)

The storefront prices in one currency controlled by `DEFAULT_CURRENCY`, defaulting to `BRL`. Metal rates store a currency per record, but public pricing resolves rates in the default currency only. Multi-currency display or exchange conversion is out of scope.

## ADR-013: Append-only metal rate history

Status: accepted (Phase 3)

Record each metal reference price as a new `MetalRate` row instead of updating a current price. Pricing uses the latest row for the material and currency where `recordedAt <= now`. History supports audits, future quotations and scheduled rates. There is no update or delete endpoint.

## ADR-014: Live pricing with internal admin detail

Status: accepted (Phase 3)

Public product endpoints calculate prices from the latest rate and active rule on every request. Prices are not cached in catalog rows, which avoids stale prices after a rate change. Public responses expose only currency, amount and price state. Staff calculation responses expose the full breakdown, rate metadata and rule metadata for diagnostics.

Consequence: list requests can perform multiple rate and rule queries. Accept this until profiling justifies a batched or cached read layer.

## ADR-015: Margin is markup

Status: accepted (Phase 3)

`marginPercentage` multiplies cost: `price = cost * (1 + margin)`. It is not a gross-margin divisor. Keeping markup avoids a divide-by-zero boundary and matches shop pricing practice.

## ADR-016: Pricing rule precedence and scope uniqueness

Status: accepted (Phase 3)

Resolve rules in this order: variant rule, product rule, category rule, global rule. Partial unique indexes allow at most one active rule per global, product or category scope. Inactive rules remain for history and can be reactivated only when the scope is free.

## ADR-017: Product deletion is soft archive

Status: accepted (Phase 3)

`DELETE /products/:id` sets `isArchived=true` and `isPublished=false`. Historical orders and quotations must retain product references. Archived products are hidden from public queries and remain available to staff with `includeArchived=true`.

## ADR-018: Catalog writes replace images and variants

Status: accepted (Phase 3)

A product `PATCH` that includes `images` or `variants` replaces that entire collection in one transaction. This keeps the client contract simple and avoids per-child diff endpoints. Child identifiers change on replacement; orders must snapshot the details they need.

## ADR-019: Dedicated PostgreSQL integration test database

Status: accepted (Phase 3)

Database integration tests run through `npm run test:integration` against a disposable `jew_test` database, configured by `TEST_DATABASE_URL`. Unit and route tests continue to use in-memory repositories and need no database. Separating the suites keeps `npm test` fast and prevents destructive test setup from touching development data.

## ADR-020: Customer profile auto-provisioning

Status: accepted (Phase 4)

Registration creates a `Customer` linked to the new user. If a manager previously created a customer with the same email, registration links that existing profile instead of creating a duplicate. This keeps one customer identity across walk-in and online channels. A linked customer email cannot be changed through the self endpoint.

## ADR-021: Storage adapter with local development backend

Status: accepted (Phase 4)

Reference images are stored through a small `StorageAdapter` (`put`, `get`, `delete`). The only implementation is local filesystem storage for development. The service layer never touches paths directly, so an S3-compatible adapter can be added without changing domain code. Binaries are excluded from PostgreSQL and from public static serving. Downloads stream through an authenticated route.

## ADR-022: Quotation spec is flat, not item-based

Status: accepted (Phase 4)

A quotation stores jewelry type, description, customization requirements, material, purity, weight and cost inputs directly on the quotation row. This phase quotes custom commissions, not multi-line carts. A future order or multi-item quotation can introduce line tables without migrating a premature abstraction.

## ADR-023: Quotation final price is server-computed

Status: accepted (Phase 4)

Clients submit cost inputs only. The server computes `subtotal - discount + manualAdjustment`, rounds by currency, and rejects non-positive final prices. Request bodies can never set authoritative prices, mirroring the product pricing rule.

## ADR-024: Lazy quotation expiry

Status: accepted (Phase 4), amended by ADR-034 (Phase 7)

No scheduler is required. List, detail, accept and reject operations mark overdue `SENT` quotations as `EXPIRED` before reading or changing them. The linked custom request becomes `EXPIRED` only when no other `DRAFT` or `SENT` quotation remains. This accepts a stale status in the database until the next quotation read.

## ADR-025: Price sorting computed in the service with a cap

Status: accepted (Phase 4)

Storefront prices come from live rate and rule calculation, not a stored column, so `price_asc` and `price_desc` cannot use a plain SQL order. The service loads up to 1000 matching products, prices them, sorts by the lowest active variant price and paginates. More than 1000 matches returns a validation error. The cap bounds memory and query work; clients must narrow filters instead of requesting an unbounded catalog sort.

## ADR-026: Orders use immutable pricing snapshots

Status: accepted (Phase 5)

Every order line stores the complete price calculation that was accepted: material, purity, weight, reference rate ID and timestamp, pricing rule ID/name/version, intermediate costs and final line values. Later rate, rule, product or variant changes must not rewrite an existing order. Product and variant names, customization text and delivery data are also copied into the order. Catalog foreign keys remain nullable references for analytics, not sources of historical truth.

## ADR-027: Checkout commits before provider initialization

Status: accepted (Phase 5)

The order, lines, snapshot, pending payment and creation history are written in one database transaction. The payment provider is called only after commit, so a slow or failed provider cannot roll back a valid order. Provider failure marks the payment and order payment status `FAILED`; a future retry flow can create a new attempt without losing the order.

## ADR-028: Provider payment state is event-driven and idempotent

Status: accepted (Phase 5)

Payment status changes come from verified provider events or an explicit staff confirmation, never from client-supplied prices or statuses. `PaymentEvent.providerEventId` is unique. On webhook receipt, the service first checks for an existing event, then applies the status transition and order history in one transaction. Duplicate events return success without reprocessing, including when the payment has since moved to a later state.

The provider contract (`createPayment`, `verifyWebhook`) lives in `src/integrations/payments`. The mock implementation signs raw bodies with HMAC-SHA256 and supplies PIX/card instructions for local development. Real providers can be added behind the same contract and factory.

## ADR-029: Pickup payments use manual confirmation

Status: accepted (Phase 5)

`PAYMENT_ON_PICKUP` orders remain `PENDING_PAYMENT` until a manager confirms the payment from the dashboard. Manual confirmation records a `PAYMENT_CONFIRMED_MANUALLY` event, the acting user, an optional reason and a status history row. PIX and card payments cannot be confirmed manually; they require a verified provider event.

## ADR-030: Dashboard and customer order shapes are separate

Status: accepted (Phase 5)

Customer order responses expose only order state, safe line data, delivery, payment instructions and timestamps. Manager responses add customer identity, quotation linkage, full pricing snapshots, all payment attempts with provider metadata, and full status history. Separation prevents internal costs, margins, rate/rule metadata and provider internals from leaking through customer endpoints by accident.

## ADR-031: One production task per order item

Status: accepted (Phase 6)

Confirmed orders generate exactly one `ProductionTask` per `OrderItem`, enforced by a unique `orderItemId`. The generator copies material, purity, estimated weight, customization notes and instructions at generation time; pricing and payment data are not copied. Generation is idempotent and runs after payment webhooks, manual payment confirmation and manager order confirmation. Duplicate webhook handling calls the generator again, so a task-generation failure after the payment commit can self-heal on provider retry.

`CONFIRMED -> IN_PRODUCTION` follows the first started task. `IN_PRODUCTION -> READY` follows the last completed task, and the manager order-status endpoint enforces the same rule. Production never sets `DELIVERED`. The order service receives only a small `ProductionTaskGenerator` interface, avoiding a circular service dependency.

Production history is an append-only activity log separate from order status history. Order progress writes use the `PRODUCTION` event source. Customer-facing task DTOs omit all financial fields to prevent internal cost leakage.

## ADR-032: Redis and BullMQ for durable background work

Status: accepted (Phase 7)

Phase 7 introduces external notification delivery and periodic maintenance, so in-process timers are insufficient. BullMQ queues run with Redis 7 and the `jew` prefix. Notification deliveries use deterministic `delivery-<id>` job IDs, five attempts and exponential backoff. A recurring sweep re-enqueues stale `PENDING` or `FAILED` rows below the attempt limit, covering enqueue failures and process restarts. Jobs start after PostgreSQL connects and before HTTP serving; startup fails when Redis is unreachable while `JOBS_ENABLED=true`.

The project passes native ioredis clients to BullMQ instead of connection option objects. BullMQ v6 cannot lazily load optional ioredis through `require` in this native ESM runtime, so explicit clients also make lifecycle and shutdown deterministic. Each queue and worker owns a client, and shutdown closes all clients after the workers stop.

## ADR-033: Notification persistence is synchronous, delivery is asynchronous

Status: accepted (Phase 7)

Domain operations persist in-app notifications and delivery rows synchronously, then return. External providers run through BullMQ, so a slow provider cannot fail an order, payment or production update. The production publisher wrapper logs notification failures instead of propagating them into the business transaction. Dedupe keys make repeated domain events idempotent. Disabled providers create `SKIPPED` delivery rows and never call `send`.

Unit and route tests inject an in-memory notification repository and a no-op delivery queue, preserving fast tests without Redis. One integration test exercises the real PostgreSQL tables and BullMQ worker against live Redis.

## ADR-034: Schedulers complement lazy quotation expiry

Status: accepted (Phase 7)

Quotation reads still expire overdue quotes lazily, so correctness does not depend on a scheduler. A BullMQ scheduler also calls `QuotationService.expireOverdue` every 10 minutes so statuses and notifications converge without traffic. The sweep and metal-rate schedulers use `upsertJobScheduler` with stable IDs, preventing duplicate schedules across restarts. Intervals are environment-configurable, and `JOBS_ENABLED=false` disables workers and schedulers for environments without Redis.

## ADR-035: Provider adapters with disabled and production guards

Status: accepted (Phase 7)

Email, WhatsApp and metal-price integrations use small provider interfaces. Development defaults to a logging mock email provider and a mock metal-price provider with fixed XAU/GOLD and XAG/SILVER quotes. WhatsApp and disabled email modes never send. The mock metal-price provider is rejected in production, so production requires an explicit real adapter before scheduled sync is enabled. Metal sync validates price, currency, source reference, timestamp and active material before appending a rate. Manual rates remain `isManual=true`; provider rates use `isManual=false` and a unique source reference to prevent duplicate appends.

## ADR-036: Docker Compose runs PostgreSQL and Redis

Status: accepted (Phase 7)

`docker-compose.yml` now starts PostgreSQL 17 on host port `5433` and Redis 7 on host port `6380`. Redis uses `maxmemory-policy noeviction` because BullMQ queues must not lose jobs under memory pressure, and a named volume keeps local queue state across restarts. The API image remains separate; Redis is an external dependency configured by `REDIS_URL`.

## ADR-037: Browser origin guard, request IDs and in-memory rate limits

Status: accepted (Phase 8)

Mutating browser requests must carry an `Origin` matching `FRONTEND_URL` or the API origin. This complements SameSite cookies and blocks cross-site form posts without requiring a per-session CSRF token. The payment webhook is exempt because it is server-to-server and already authenticated by HMAC. Requests without an `Origin` are accepted for CLI and service clients.

Every response receives `X-Request-Id` and non-test requests emit structured JSON logs. Login/register and webhook endpoints use fixed-window counters keyed by the socket client IP. `TRUST_PROXY=true` enables forwarded IP headers and must only be used when a trusted proxy overwrites them. The limiter is in-memory and per process; a multi-instance deployment must replace it with a shared Redis-backed limiter. Non-multipart bodies are limited globally, while multipart uploads retain their route-specific file limits.

## ADR-038: Readiness checks and end-to-end integration coverage

Status: accepted (Phase 8)

`GET /health` remains a liveness probe. `GET /health/ready` checks PostgreSQL always and Redis only when `JOBS_ENABLED=true`, so API-only deployments do not require Redis for readiness. Probes have short timeouts and return per-check status in a `503` envelope when a required dependency fails.

Phase 8 adds one cross-module integration test against PostgreSQL that drives the owner, customer, manager and employee journey through HTTP: catalog setup, storefront pricing, checkout, signed webhook, production, delivery, custom request to quotation to order, isolation checks and security middleware. Existing per-module integration tests remain. Batched pricing was reviewed and deferred; ADR-014 remains the governing decision until profiling justifies a cache or batch read layer.
