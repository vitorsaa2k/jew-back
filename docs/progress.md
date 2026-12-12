# Progress

## Phase 1 — Project foundation and infrastructure

Status: complete (2026-11-24)

### Completed

- npm project scripts for dev, build, start, typecheck, tests and Prisma workflows.
- TypeScript strict mode with ESM/NodeNext and `.ts` import rewriting.
- Hono application factory with `/api/v1` grouping.
- `GET /api/v1/health` liveness endpoint.
- Centralized error handling, structured error envelope and not-found handler.
- CORS from `FRONTEND_URL`, security headers and request logging.
- Zod environment validation with fail-fast startup.
- Prisma 7.10.1 configuration, PostgreSQL datasource and generated client.
- Prisma client singleton with `PrismaPg` adapter, startup connectivity check and graceful shutdown.
- Dockerfile (multi-stage) and Docker Compose PostgreSQL service on host port `5433`.
- `.env.example`, Docker ignore rules and updated git ignore rules.
- Vitest configuration and 22 tests covering env validation, health, 404, error mapping and validation helpers.
- Documentation: architecture, API contract, decisions, progress.

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run prisma:generate` | Client generated to `src/generated/prisma` |
| `npm run typecheck` | Passed |
| `npm test` | 4 files, 22 tests passed |
| `npm run build` | Passed, emitted `dist/server.js` |
| `docker compose up -d db` | PostgreSQL healthy |
| `npm run prisma:migrate:deploy` | Baseline migration applied |
| `node dist/server.js` + health request | `200`, success envelope |
| Unknown route request | `404`, `NOT_FOUND` envelope |
| `docker build -t jew-back:phase1 .` | Image built |

### Current endpoints

- `GET /api/v1/health`

### Known limitations

- No business tables, authentication, catalog, pricing, orders or production features.
- Baseline migration is intentionally empty; first real migration arrives in Phase 2.
- No readiness endpoint that checks database health.
- No request IDs, structured JSON logging, rate limiting or API documentation UI.
- Docker Compose runs PostgreSQL only; the API runs locally or as the standalone Docker image.
- `npm audit` reports a high-severity ReDoS advisory in `effect`, a Prisma CLI (development) transitive dependency. No Prisma 7 fix exists; production image excludes dev dependencies. See ADR-011.
- Tests are unit/integration tests without a live database. Database integration tests start in Phase 2.
- Graceful shutdown handlers are implemented but not automated in tests.

### Commands

```bash
npm install
docker compose up -d db
npm run prisma:generate
npm run prisma:migrate:deploy
npm run dev
curl http://localhost:3000/api/v1/health
```

Production build:

```bash
npm run build
npm start
```

Docker image:

```bash
docker build -t jew-back:phase1 .
docker run --rm -p 3000:3000 --env-file .env jew-back:phase1
```

### Phase 1 handoff

- Add the first business models and migration (users, roles, customers or catalog baseline).
- Introduce Argon2id password hashing and authentication/session handling.
- Add database integration tests.
- Add request IDs and structured logging if observability work begins.
- Keep Decimal-only arithmetic and server-side authorization rules.

## Phase 2 — Authentication and authorization

Status: complete (2026-11-27)

### Completed

- Added `User` and `Session` Prisma models with UUID identifiers, `Role` enum (`OWNER`, `MANAGER`, `EMPLOYEE`, `CUSTOMER`), active status, timestamps, indexes and constraints.
- Enforced database invariants: unique normalized email, lowercase email check, single-owner partial unique index and cascading session deletion when a user is removed.
- Added migration `20261124193737_auth_users_sessions`.
- Implemented Argon2id password hashing (19 MiB memory, 2 iterations, parallelism 1) with constant-work login for unknown emails.
- Implemented session-based authentication: 256-bit random tokens, HMAC-SHA256 token hashes stored in the database, configurable TTL, expiration validation, revocation on logout and session invalidation when an account is deactivated.
- Added HttpOnly session cookies with configurable name, SameSite, domain and TTL. Cookies are Secure by default in production, and `SameSite=None` requires Secure.
- Added role and permission catalog plus `createRequireAuth`, `createRequireRole`, `createRequirePermission` and `assertOwnership` helpers.
- Added `POST /api/v1/auth/register` (customers only; role escalation rejected), `POST /api/v1/auth/login`, `POST /api/v1/auth/logout` and `GET /api/v1/auth/me`.
- Added employee management foundation: `POST /api/v1/employees`, `GET /api/v1/employees` and `PATCH /api/v1/employees/:id`. Managers can create and manage employees only; owners can also create and manage managers. Self-deactivation is blocked and deactivation revokes all sessions.
- Added `npm run bootstrap:owner`, a CLI that reads `OWNER_NAME`, `OWNER_EMAIL` and `OWNER_PASSWORD` from the environment and refuses a second owner.
- Configured CORS with `credentials: true` restricted to `FRONTEND_URL`; global security headers remain enabled.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Login and logout work | Met | Auth route tests cover login, logout, cookie clearing and session revocation. |
| Sessions persist correctly | Met | Sessions are stored in PostgreSQL; validation resolves the user and rejects expired or inactive sessions. |
| Passwords are never stored in plaintext | Met | Argon2id hashes only; password hashes are excluded from API responses. |
| Public registration creates customers only | Met | Registration service hardcodes `CUSTOMER`; route test rejects a supplied `OWNER` role. |
| Owner bootstrap works | Met | Owner service tests cover creation, duplicate-owner refusal and duplicate-email refusal. |
| Role restrictions are enforced on the backend | Met | Permission middleware and employee service tests cover OWNER, MANAGER, EMPLOYEE and CUSTOMER behavior. |
| Protected routes reject unauthenticated requests | Met | `/auth/me` and `/employees` tests return `401` without a session. |
| Tests cover authentication and authorization | Met | 116 tests across 18 files. |

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run typecheck` | Passed |
| `npm test` | 18 files, 116 tests passed |
| `npm run build` | Passed, emitted `dist/server.js` |

### Current endpoints

- `GET /api/v1/health`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`
- `POST /api/v1/employees`
- `GET /api/v1/employees`
- `PATCH /api/v1/employees/:id`

### Known limitations

- Docker was unavailable during verification, so the Phase 2 migration was not applied and no live PostgreSQL smoke test ran. Route and service tests use in-memory repositories.
- Employee onboarding creates accounts with a password directly; there is no email invitation flow.
- No rate limiting, MFA, email verification, password reset, account lockout, CSRF token or audit log yet. Cookie security relies on HttpOnly and SameSite.
- Production task and customer/order ownership checks are not wired to endpoints because those domains are out of Phase 2 scope. `assertOwnership` is available for those modules.
- `docs/architecture.md`, `docs/api-contract.md` and `README.md` described the Phase 1 surface during Phase 2; Phase 3 updated them.

### Commands

```bash
docker compose up -d db
npm run prisma:generate
npm run prisma:migrate:deploy
```

Owner bootstrap (environment variables must be set first):

```bash
npm run bootstrap:owner
```

Development server:

```bash
npm run dev
```

### Next phase handoff

- Implement catalog, materials and pricing, then orders and quotations.
- Add live PostgreSQL integration tests and exercise migrations against a disposable database.
- Apply ownership checks to customer orders, quotations and employee production tasks as those domains arrive.
- Add rate limiting, password reset, email verification, audit logging and invitation-based employee onboarding.
- Keep Decimal-only arithmetic and server-side authorization rules.

## Phase 3 — Materials, catalog and pricing

Status: complete (2026-11-27)

### Completed

- Added `ProductType` enum and `Material`, `MaterialPurity`, `MetalRate`, `ProductCategory`, `Product`, `ProductImage`, `ProductVariant` and `PricingRule` models with UUID identifiers, indexes and relations.
- Added migration `20261127132745_phase3_catalog_pricing` with domain checks, one-active-rule-per-scope partial unique indexes and seeded Gold, Silver and five purity factors.
- Added `DEFAULT_CURRENCY` configuration, defaulting to `BRL`.
- Added Decimal money helpers: decimal-string schemas, API serialization, currency minor-unit lookup and `ROUND_HALF_UP` rounding.
- Added material and purity management: public reads, staff inactive reads, manager writes and uniqueness checks.
- Added category management: public reads, staff inactive reads, manager CRUD and delete protection while products reference the category.
- Added append-only metal-rate history: manager record and paginated list with material, currency and date filters.
- Added pricing rules: global, category or product scope; one active rule per scope; manager CRUD with constraint translation.
- Added a pure pricing engine and orchestration service with fixed-price, material-based and price-on-request outcomes.
- Added product catalog with images, variants, publication and soft archive; public responses calculate live prices and hide internal cost data.
- Added `POST /api/v1/pricing/calculate` with optional authentication, public output and staff breakdown.
- Added in-memory repositories for all new modules plus route tests.
- Added a PostgreSQL integration suite, `vitest.integration.config.ts` and `npm run test:integration`.
- Updated architecture, API contract, decisions, README and environment example.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Materials and purities are manageable | Met | Route tests cover create, update, inactive filtering and validation. |
| Categories support safe CRUD | Met | Route tests cover duplicate rejection, inactive filtering and deletion. |
| Metal rates keep history | Met | Rate tests and database integration verify latest-rate selection. |
| Pricing rules resolve by precedence | Met | Pricing service unit coverage and calculation route tests cover global and fixed-price paths. |
| Decimal arithmetic only | Met | Engine tests cover factors, markup, adjustment, quantity and currency rounding. |
| Public products return live prices | Met | Route and database tests verify calculated amounts and no internal leakage. |
| Public responses hide costs and margins | Met | Public DTO tests assert absent internal fields and breakdowns. |
| Staff receive calculation detail | Met | Manager calculation test asserts breakdown, rate and rule metadata. |
| Product deletion preserves history | Met | Archive tests verify public `404`, staff access and database state. |
| Database constraints hold | Met | Integration tests exercise migrations, rate lookup, rule conflicts and category references. |

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run prisma:migrate:deploy` | 3 migrations applied to development database and `jew_test` |
| `npm run typecheck` | Passed |
| `npm test` | 24 files, 178 tests passed |
| `npm run test:integration` | 1 file, 8 tests passed against PostgreSQL |
| `npm run build` | Passed, emitted `dist/server.js` |
| Live smoke: health, materials, categories, products | `200` responses; seeded materials `GOLD`, `SILVER` |

### Current endpoints

- `GET /api/v1/health`
- Auth and employee endpoints from Phase 2
- `GET /api/v1/materials`, `GET /api/v1/materials/:id`
- `POST /api/v1/materials`, `PATCH /api/v1/materials/:id`
- `POST /api/v1/materials/:id/purities`, `PATCH /api/v1/materials/:id/purities/:purityId`
- `GET /api/v1/categories`, `GET /api/v1/categories/:id`
- `POST /api/v1/categories`, `PATCH /api/v1/categories/:id`, `DELETE /api/v1/categories/:id`
- `GET /api/v1/products`, `GET /api/v1/products/:id`
- `POST /api/v1/products`, `PATCH /api/v1/products/:id`, `DELETE /api/v1/products/:id`
- `GET /api/v1/pricing/rates`, `POST /api/v1/pricing/rates`
- `GET /api/v1/pricing/rules`, `GET /api/v1/pricing/rules/:id`
- `POST /api/v1/pricing/rules`, `PATCH /api/v1/pricing/rules/:id`
- `POST /api/v1/pricing/calculate`

### Known limitations

- Public product lists resolve rates and rules per variant; no batched pricing or cache yet.
- Metal rates are append-only. There is no correction, update or delete endpoint.
- Product images are URL records; there is no upload or object-storage integration.
- Product filters support category ID and product type, not category slug, price range, search or sorting.
- Pricing is single-currency at the storefront level; `DEFAULT_CURRENCY` selects it.
- No rate importer, scheduled rate feed or price-history report yet.
- Integration tests require the Docker PostgreSQL instance and an initialized `jew_test` database.
- No audit log for pricing changes or product edits.
- `npm audit` still reports the Prisma CLI `effect` advisory described in ADR-011.

### Commands

```bash
docker compose up -d db
npm run prisma:migrate:deploy
npm run test:integration
npm run dev
```

### Next phase handoff

- Implement customers, quotations and orders, snapshotting product and price details on quotation and order lines.
- Batch public product pricing to avoid per-variant rate and rule queries.
- Add product search, sorting and category-slug filters.
- Add image upload and object-storage integration.
- Add audit logging for catalog and pricing changes.
- Keep Decimal-only arithmetic, live price calculation and server-side authorization rules.

## Phase 4 - Customers, quotations, custom requests and storefront

Status: complete (2026-11-30)

### Completed

- Added `Customer`, `CustomOrderRequest`, `CustomRequestAttachment` and `Quotation` models with UUID identifiers, indexes, relations and status enums.
- Added migration `20261201005929_phase4_customers_quotations_storefront` with lowercase-email, positive-weight, non-negative-cost, positive-final-price, attachment-MIME and currency checks.
- Added automatic customer creation and linking on registration. Existing manager-created customers are linked by email.
- Added `GET/PATCH /customers/me` for customer profiles and dashboard customer CRUD for managers.
- Added public storefront routes for products and categories.
- Added product search, category-slug, material and sort filters. Price sorting uses live prices with a 1000-product cap.
- Added custom jewelry request submission, own-request listing and detail, manager review status changes, and protected reference-image upload/download.
- Added a `StorageAdapter` and local filesystem implementation. Uploads are validated by type, magic bytes, size and count.
- Added quotations with flat spec fields, server-computed final price, draft editing, send, customer accept/reject, manager-only creation, and lazy expiry.
- Added custom-request and quotation permissions for customers and managers.
- Added in-memory repositories for customers, requests, quotations and storage, plus route tests.
- Added a PostgreSQL integration suite for phase 4 flows and database price constraints.
- Updated API contract, architecture, decisions and environment example.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Registration creates a customer profile | Met | Route test asserts customer row with `userId`; integration test asserts linked database record. |
| Customers manage only their own profile | Met | Role guard rejects staff; self update test covers phone and address. |
| Storefront exposes only public records | Met | Store tests hide unpublished products and return safe category fields. |
| Storefront supports search, filter and sort | Met | Store tests cover search, category slug, material and price sort. |
| Custom requests are owned and reviewable | Met | Customer creation, cross-customer `404`, manager list and status tests. |
| Attachments are protected images | Met | Upload, download, non-image rejection and closed-request conflict tests. |
| Quotation totals are server-side | Met | Route test asserts `1110.0000`; integration test asserts persisted final price. |
| Quotation lifecycle is enforced | Met | Send, accept, reject, manager-accept rejection, locked edits and lazy expiry tests. |
| Database constraints hold | Met | Integration test rejects a zero final price in PostgreSQL. |

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run prisma:migrate:deploy` | 4 migrations applied to development and `jew_test` databases |
| `npm run typecheck` | Passed |
| `npm test` | 28 files, 203 tests passed |
| `npm run test:integration` | 2 files, 10 tests passed against PostgreSQL |
| `npm run build` | Passed |

### Current endpoints

- Phase 1-3 endpoints remain.
- `GET/PATCH /api/v1/customers/me`
- `GET/POST /api/v1/dashboard/customers`, `GET/PATCH /api/v1/dashboard/customers/:id`
- `GET /api/v1/store/products`, `GET /api/v1/store/products/:id`, `GET /api/v1/store/categories`
- `POST/GET /api/v1/custom-requests`, `GET /api/v1/custom-requests/:id`
- `PATCH /api/v1/custom-requests/:id/status`
- `POST /api/v1/custom-requests/:id/attachments`
- `GET /api/v1/custom-requests/:id/attachments/:attachmentId`
- `POST/GET /api/v1/quotations`, `GET/PATCH /api/v1/quotations/:id`
- `POST /api/v1/quotations/:id/send`, `POST /api/v1/quotations/:id/accept`, `POST /api/v1/quotations/:id/reject`

### Known limitations

- Local filesystem storage only; no S3 adapter or image processing yet.
- Attachment downloads use application streaming; no signed URLs or CDN.
- Quotation status synchronization and request updates are separate writes, not one transaction.
- Price sorting loads up to 1000 products and prices them per request. Add a batched pricing layer or cached price projection for larger catalogs.
- Expiry is lazy; an unread expired quotation keeps its `SENT` status in the database.
- No order creation from an accepted quotation yet.
- No customer deletion endpoint; customer records are retained for history.
- No email notification on quotation send, acceptance or expiry.

### Commands

```bash
docker compose up -d db
npm run prisma:migrate:deploy
npm test
npm run test:integration
npm run dev
```

### Next phase handoff

- Create orders from accepted quotations, snapshotting spec and price details.
- Add order payments, fulfillment and production-task generation.
- Add S3-compatible storage, signed download URLs and image variants.
- Wrap quotation status and request status changes in a transaction.
- Add notification events for quotation lifecycle and customer request review.
- Add batched product pricing or a cached price projection for storefront lists.

## Phase 5 - Orders and payments

Status: complete (2026-12-03)

### Completed

- Added `Order`, `OrderItem`, `OrderCustomization`, `PricingSnapshot`, `Payment`, `PaymentEvent` and `OrderStatusHistory` models with lifecycle enums.
- Added migration `20261203230453_phase5_orders_payments` and follow-up constraint migration `20261203231500_phase5_order_constraints`.
- Added `PricingRule.version`; every rule update increments it and every material price snapshot stores it.
- Implemented customer catalog checkout with server-side price recalculation, immutable snapshots and copied product/customization data.
- Implemented accepted-quotation conversion with one order per quotation and a `QUOTATION` pricing snapshot.
- Implemented order status rules, append-only status history and manager dashboard endpoints.
- Implemented payment provider abstraction, mock provider, signed webhook, idempotent provider events and manual pickup confirmation.
- Added customer-safe and admin order DTOs. Internal costs, margins, rate/rule IDs and provider metadata stay manager-only.
- Added in-memory order/payment repositories, route tests and a PostgreSQL integration test for order, snapshot, webhook and status persistence.
- Updated API contract, architecture, decisions, README and `.env.example`.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Customers create orders without client prices | Met | Route tests assert server-computed `1700.00` totals and ignore snapshot data from customer responses. |
| Pricing history survives later changes | Met | Snapshots store material, rate, rule version and full breakdown; integration test asserts persisted `pricingRuleVersion`. |
| One order per accepted quotation | Met | Conversion route test and unique quotation constraint. |
| Order transitions are enforced | Met | Invalid skip and unpaid confirmation return `409`; paid transition succeeds. |
| Webhooks are authenticated and idempotent | Met | Signature, amount mismatch, success, replay and duplicate tests. |
| Pickup payments are confirmed manually | Met | Manager confirmation succeeds; customer attempt returns `403`; PIX attempt returns `409`. |
| Customer and manager views stay separated | Met | Cross-customer access returns `404`; managers receive customer and snapshot fields. |
| Database constraints hold | Met | Follow-up CHECK constraints applied to development and test databases. |

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run prisma:generate` | Client generated |
| `npm run prisma:migrate:deploy` | 6 migrations applied to development and `jew_test` databases |
| `npm run typecheck` | Passed |
| `npm test` | 29 files, 215 tests passed |
| `npm run test:integration` | 3 files, 12 tests passed against PostgreSQL |
| `npm run build` | Passed |

### Current endpoints

- Phase 1-4 endpoints remain.
- `POST/GET /api/v1/orders`, `GET /api/v1/orders/:id`
- `POST /api/v1/orders/from-quotation`
- `GET /api/v1/dashboard/orders`, `GET /api/v1/dashboard/orders/:id`
- `PATCH /api/v1/dashboard/orders/:id/status`
- `POST /api/v1/payments/webhook`
- `POST /api/v1/dashboard/payments/:id/confirm`

### Known limitations

- Mock payment provider only; no PIX/card gateway, redirect completion or retry endpoint.
- Refunds update payment and order payment status but do not reverse production or restock items.
- Provider transaction IDs and refund amounts are not fully modeled.
- No shipping fee, coupon, partial payment or installment model; `subtotal` equals `total`.
- No cancellation reason workflow beyond free-text status history.
- Provider initialization runs after the order commit without a durable background retry.
- Production tasks are not generated from orders yet.

### Commands

```bash
docker compose up -d db
npm run prisma:migrate:deploy
npm test
npm run test:integration
npm run dev
```

### Next phase handoff

- Add production tasks, assignment and progress transitions from confirmed orders.
- Add provider-grade payment integration with retry, refund amounts and reconciliation.
- Add notification events for order confirmation, payment and status changes.
- Add shipment tracking, delivery completion and cancellation policies.
- Add durable background processing for provider calls and webhook side effects.

## Phase 6 - Production management

Status: complete (2026-12-05)

### Completed

- Added `ProductionTask`, `ProductionActivity` and `ProductionAttachment` models plus task status, priority and activity enums.
- Added migrations `20261205005352_phase6_production` and `20261205010000_phase6_production_constraints`.
- Confirmed orders generate one idempotent production task per order item from copied material, purity, weight and instruction data.
- Webhook, manual payment confirmation and manager order confirmation all run the task generator; duplicate webhooks repair missing tasks.
- Implemented manager assignment/reassignment, priority, due date, instructions, status transitions and quality completion.
- Implemented employee task list/detail, status updates, notes, problem reports and image attachments scoped to assigned tasks.
- Implemented append-only production history and task attachments with the shared local storage adapter.
- Added order progress integration: first started task sets `IN_PRODUCTION`; all completed tasks set `READY`; manual `READY` requires complete tasks.
- Production DTOs omit prices, payment data, costs, margins and pricing snapshots.
- Added in-memory production repository, route tests and a PostgreSQL integration test.
- Updated API contract, architecture, decisions and README.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Confirmation creates one task per item | Met | Route and integration tests assert one task and copied 20g estimated weight for quantity 2. |
| Generation is idempotent and self-healing | Met | Duplicate webhook test repairs deleted tasks and keeps one task. |
| Employees see only assigned tasks | Met | Employee list and detail return `404` for another employee's task. |
| Employees follow limited transitions | Met | Employee start and QC submission succeed; employee QC completion returns `403`. |
| Managers control assignment and completion | Met | Assignment, detail edits and quality completion route tests. |
| Order progress follows production | Met | First start moves order to `IN_PRODUCTION`; last completion moves it to `READY`. |
| Manual READY is guarded | Met | Incomplete tasks return `409` on manager order status. |
| History and attachments are restricted | Met | History contains generation, assignment, edits and notes; upload/download works; non-images return `400`. |
| Cancelled orders are closed to production | Met | Task transition after cancellation returns `409`. |
| No financial leakage | Met | Task response test rejects price, snapshot and cost fields. |

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run prisma:generate` | Client generated |
| `npm run prisma:migrate:deploy` | 8 migrations applied to development and `jew_test` databases |
| `npm run typecheck` | Passed |
| `npm test` | 30 files, 225 tests passed |
| `npm run test:integration` | 4 files, 13 tests passed against PostgreSQL |
| `npm run build` | Passed |

### Current endpoints

- Phase 1-5 endpoints remain.
- `GET /api/v1/production/tasks`
- `GET /api/v1/production/tasks/:id`
- `POST /api/v1/production/tasks/:id/assign`
- `PATCH /api/v1/production/tasks/:id`
- `PATCH /api/v1/production/tasks/:id/status`
- `POST /api/v1/production/tasks/:id/activities`
- `GET /api/v1/production/tasks/:id/history`
- `POST /api/v1/production/tasks/:id/attachments`
- `GET /api/v1/production/tasks/:id/attachments/:attachmentId`
- `GET /api/v1/employee/tasks`
- `GET /api/v1/employee/tasks/:id`

### Known limitations

- No production scheduling, capacity, workstation or workload balancing.
- No notifications for assignment or status changes.
- No attachment deletion or replacement; attachments are append-only.
- No due-date reminders or overdue automation.
- No manager-facing employee workload summary endpoint.
- Production status changes and order progress are not one database transaction.

### Commands

```bash
docker compose up -d db
npm run prisma:migrate:deploy
npm test
npm run test:integration
npm run build
```

### Next phase handoff

- Add notification events for assignment, due dates, problems and order readiness.
- Add workload and capacity views for production planning.
- Add attachment lifecycle policies and optional object storage.
- Add durable background processing for task generation side effects.

## Phase 7 - Notifications and background processing

Status: complete (2026-12-06)

### Completed

- Added Redis 7 to Docker Compose on host port `6380` with `noeviction` and a named volume.
- Added BullMQ queues, workers and schedulers with the `jew` prefix and explicit ioredis clients for native ESM.
- Added notification, preference and delivery models plus migration `20261206120000_phase7_notifications`.
- Persisted in-app notifications for new orders, confirmed payments, order status changes, production start/completion/readiness/assignment/problems, sent quotations and accepted quotations.
- Routed staff, customer and employee events to the correct recipients with per-recipient deduplication.
- Added authenticated inbox, unread count, mark-one, mark-all and per-type email/WhatsApp preference endpoints.
- Added email mock/disabled providers and a disabled WhatsApp provider; unconfigured channels never send.
- Added asynchronous email delivery with five retry attempts, deterministic job IDs and a recurring sweep for stale deliveries.
- Added scheduled quotation expiry, metal rate sync and notification delivery sweep using `upsertJobScheduler`.
- Added a metal price provider contract, fixed mock provider and disabled provider; mock rates are rejected in production.
- Added manual `POST /api/v1/pricing/rates/sync` for managers and unique provider `sourceRef` handling.
- Wired job startup after PostgreSQL connects and shutdown before Prisma disconnects; startup fails when Redis is unreachable and jobs are enabled.
- Added in-memory notification and queue fakes, route tests, event-hook tests and a live PostgreSQL/Redis integration test.
- Updated README, architecture, API contract, decisions and environment examples.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Redis and BullMQ run and are retryable | Met | Dedicated compose service; delivery jobs use five attempts and exponential backoff; live Redis integration test processes a delivery. |
| Jobs are idempotent | Met | Unique dedupe keys, unique delivery pairs and deterministic `delivery-<id>` job IDs prevent duplicate rows and jobs. |
| Required domain events notify the right audience | Met | Unit and route tests cover staff, customer and employee events across orders, payments, quotations and production. |
| Duplicate events do not duplicate notifications | Met | Repeated payment event test keeps one notification, one delivery and one enqueue. |
| Preferences control external channels | Met | Preference defaults and updates tested in service and route tests; disabled email creates no delivery. |
| No WhatsApp sends without configuration | Met | WhatsApp provider is disabled and delivery rows become `SKIPPED` without `send`. |
| Metal sync has history, duplicate protection and failure handling | Met | Append-only rates, unique source reference, duplicate/invalid/unmatched tests and `503` on provider failure. |
| No invented production prices | Met | Mock provider is rejected in production; production requires a real adapter. |
| Manual metal-price fallback remains available | Met | Existing manager rate endpoint continues to store `isManual=true`. |
| Migration applies cleanly | Met | `20261206120000_phase7_notifications` applied to development and `jew_test` databases. |
| API and jobs start together | Met | Built server connected to PostgreSQL and Redis, started workers and schedulers, and served a healthy response. |

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run prisma:generate` | Client generated |
| `npm run prisma:migrate:deploy` | 9 migrations applied to development and `jew_test` databases |
| `npm run typecheck` | Passed |
| `npm test` | 35 files, 252 tests passed |
| `npm run test:integration` | 5 files, 15 tests passed against PostgreSQL and live Redis |
| `npm run build` | Passed |
| Built server smoke test | Health `200`; logs show database, workers and schedulers started |

### Current endpoints

- Phase 1-6 endpoints remain.
- `POST /api/v1/pricing/rates/sync`
- `GET /api/v1/notifications`
- `POST /api/v1/notifications/read-all`
- `PATCH /api/v1/notifications/:id/read`
- `GET /api/v1/notifications/preferences`
- `PATCH /api/v1/notifications/preferences`

### Known limitations

- Email is a logging mock and WhatsApp is disabled; no real provider credentials or delivery webhook handling.
- Mock metal prices are fixed and must be replaced by a real provider before production sync.
- No push, SMS or digest delivery.
- Final failed deliveries remain `FAILED` until inspected; there is no dead-letter queue or admin resend endpoint.
- Notifications are persisted synchronously but external sends depend on Redis. With `JOBS_ENABLED=false`, deliveries remain pending.
- Deduplication is event-key based; a deliberate repeat of the same status or event for the same recipient is suppressed.
- No scheduled reminder for overdue production tasks.

### Commands

```bash
docker compose up -d db redis
npm run prisma:migrate:deploy
npm test
npm run test:integration
npm run build
npm run dev
```

### Next phase handoff

- Add settings and configurable shop-wide notification rules.
- Add real email/WhatsApp/metal-price adapters with retry and provider event reconciliation.
- Add notification administration, resend and dead-letter tooling.
- Add production due-date reminders and escalation policies.
- Add shipment tracking, delivery completion and cancellation policies.

## Phase 8 - Integration, security and production hardening

Status: complete (2026-12-09)

### Completed

- Added a cross-module end-to-end integration test covering catalog setup through HTTP, storefront pricing, checkout, signed webhook confirmation, production assignment/completion, delivery, custom request to accepted quotation to order, and ownership isolation.
- Added request IDs on every response with validated client correlation IDs and structured JSON request/error logging outside tests.
- Added an origin guard for unsafe browser requests using `FRONTEND_URL` plus same-origin, with an explicit payment-webhook exemption.
- Added in-memory fixed-window rate limits for login/register and the payment webhook with standard rate-limit headers, `Retry-After`, bounded counter storage and opt-in trusted-proxy IP handling.
- Added a global non-multipart request body limit while preserving route-specific multipart upload limits.
- Added `PAYLOAD_TOO_LARGE` and `RATE_LIMITED` error codes and updated upload failures to return `PAYLOAD_TOO_LARGE`.
- Added production environment guard against `SESSION_COOKIE_SECURE=false`.
- Added `GET /api/v1/health/ready` with PostgreSQL and optional Redis probes, two-second timeouts and per-check `503` details.
- Added BullMQ queue ping support for readiness and wired Redis readiness only when `JOBS_ENABLED=true`.
- Added a Docker runtime `HEALTHCHECK` against the liveness endpoint.
- Added security middleware tests, readiness tests, environment tests and an authorization/observability block in the E2E test.
- Performed a performance review: indexes and pagination caps checked; per-variant pricing remains deferred under ADR-014 with the N+1 tradeoff documented.
- Updated README, architecture, API contract, decisions and `.env.example`.

### Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| Full customer journey works | Met | Phase 8 E2E test drives catalog, checkout, webhook, production, delivery and custom quotation order. |
| Cross-customer and role isolation | Met | E2E test asserts other-customer `404` responses and employee dashboard `403`; existing route matrices remain. |
| Webhooks are verified and idempotent | Met | E2E uses HMAC-signed webhook and duplicate delivery; payment event uniqueness remains enforced. |
| Request hardening is enforced | Met | Origin guard, rate limiter, body limit and request ID tests pass. |
| Readiness reflects dependencies | Met | Health tests cover DB ready/down, skipped Redis, Redis down and probe timeout. |
| Deployment readiness | Met | Docker healthcheck, readiness endpoint and environment documentation added. |
| API behavior remains compatible | Met | Existing route tests and integration tests pass; new headers/codes are documented. |
| Performance review recorded | Met | N+1 pricing, indexes, pagination and upload caps documented in architecture. |
| Documentation is current | Met | README, architecture, API contract, decisions and progress updated. |

### Verification evidence

| Check | Result |
| --- | --- |
| `npm run prisma:validate` | Schema valid |
| `npm run prisma:generate` | Client generated |
| `npm run typecheck` | Passed |
| `npm test` | 37 files, 276 tests passed |
| `npm run test:integration` | 6 files, 18 tests passed against PostgreSQL (and live Redis suite) |
| `npm run build` | Passed |
| `docker build -t jew-back:phase8 .` | Passed; runtime install audits 0 vulnerabilities and excludes the Prisma CLI |
| Docker smoke test | Container reported `healthy`; `/health` and `/health/ready` returned `200`; structured request logs emitted |
| `npm audit` | Known Prisma CLI dev-only advisories remain (ADR-011); production runtime dependency tree is clean |

### Current endpoints

- Phase 1-7 endpoints remain.
- `GET /api/v1/health/ready`

### Known limitations

- Rate limits are in-memory and per process; multi-instance deployments need a Redis-backed limiter.
- Rate limiting trusts forwarded IP headers only when `TRUST_PROXY=true`; a misconfigured proxy can make all clients share one bucket.
- Origin guard accepts requests without an `Origin` for CLI/service clients; browser protection relies on Origin plus SameSite cookies rather than a per-session CSRF token.
- Per-variant pricing remains an N+1-style query pattern and is intentionally deferred under ADR-014.
- Email, WhatsApp and metal-price providers remain mock/disabled as documented in Phase 7.
- Docker image verification requires Docker; migrations are still applied externally.

### Commands

```bash
docker compose up -d db redis
npm run prisma:migrate:deploy
npm test
npm run test:integration
npm run build
```

### Next phase handoff

- Add a Redis-backed rate limiter before horizontal scaling.
- Add real email/WhatsApp/metal-price adapters and provider reconciliation.
- Add profiling-driven pricing cache/batching if catalog traffic grows.
- Add observability export (metrics/tracing) and alerting around readiness failures.
- Add shipment tracking, delivery completion and cancellation policies.
