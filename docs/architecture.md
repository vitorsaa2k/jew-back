# Architecture

## Overview

Backend for a single-shop jewelry e-commerce and production management platform. The application is a modular monolith built with Node.js, TypeScript, Hono, PostgreSQL and Prisma.

Current status: Phase 3 (materials, catalog and pricing). Authentication, employee management, product catalog and live pricing are implemented. Orders, quotations, payments and production are not.

## Stack

| Concern | Choice |
| --- | --- |
| Runtime | Node.js 24 |
| Language | TypeScript 7, strict mode |
| HTTP | Hono 4 + `@hono/node-server` |
| Database | PostgreSQL 17 |
| ORM | Prisma 7.10.1 + `@prisma/adapter-pg` |
| Validation | Zod 4 |
| Testing | Vitest 5 |
| Containers | Docker + Docker Compose |
| Password hashing | Argon2id |

Redis and BullMQ are intentionally absent until a later phase requires background jobs.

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
│   └── health/
├── shared/
│   ├── auth/           # roles and permissions
│   ├── database/       # Prisma client lifecycle and error mapping
│   ├── errors/         # AppError hierarchy + handlers
│   ├── http/           # response envelope helpers
│   ├── middleware/     # authentication middleware
│   ├── money/          # Decimal and currency helpers
│   ├── types/          # shared API types
│   └── validation/     # Zod request parsing helpers
├── test-utils/         # in-memory repositories and test app factory
├── config/             # validated environment
├── generated/prisma/   # generated Prisma client (gitignored)
├── app.ts              # Hono app factory
├── container.ts        # dependency wiring
└── server.ts           # process entry point
```

Planned domains: `customers`, `quotations`, `orders`, `payments`, `production`, `notifications`, `settings`. Integrations belong in `src/integrations/`, background jobs in `src/jobs/`.

## Layering rules

- Route handlers stay thin: parse/validate input, call a service, return the envelope.
- Business logic lives in services inside each module.
- Repositories isolate query logic. Each repository has a Prisma implementation and an in-memory test implementation.
- `container.ts` constructs repositories and services; `app.ts` receives dependencies through its factory argument.
- Shared infrastructure is generic. Domain code does not import from another domain's internals, except the catalog service which composes pricing services.
- No microservices. No multi-tenancy. No tenant identifiers.

## Request lifecycle

1. `server.ts` validates environment, connects to PostgreSQL, starts Hono.
2. Global middleware: request logger (skipped in tests), security headers, CORS from `FRONTEND_URL`.
3. Routes are mounted under `/api/v1`.
4. Handlers validate input with Zod helpers and call services.
5. Success responses use `{ success: true, data, message }`.
6. Errors throw `AppError` subclasses and are converted by the centralized `onError` handler.
7. Unknown routes return the structured `NOT_FOUND` envelope.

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

Invalid configuration aborts startup with a readable issue list. `prisma.config.ts` also loads `.env` because Prisma CLI does not load it automatically in v7.

## Database

- `prisma/schema.prisma` uses the `prisma-client` generator. Output is `src/generated/prisma` and is gitignored.
- Generated imports use `.ts` extensions. Source imports use `.ts` extensions too; `tsc` rewrites them to `.js` on build.
- `src/shared/database/prisma.ts` creates one `PrismaClient` with the `PrismaPg` adapter.
- Startup runs `SELECT 1`; failure exits the process.
- `SIGINT`/`SIGTERM` close the HTTP server, disconnect Prisma and force exit after 10 seconds.
- Prisma error helpers translate unique (`P2002`), not-found (`P2025`) and foreign-key (`P2003`) failures.

Catalog tables:

| Table | Purpose |
| --- | --- |
| `materials`, `material_purities` | Precious metals and purity factors |
| `metal_rates` | Append-only reference price per gram, material and currency |
| `product_categories` | Catalog categories |
| `products`, `product_images`, `product_variants` | Catalog records and sellable variants |
| `pricing_rules` | Global, category or product cost and margin rules |

Database-level invariants:

- Purity factors are greater than zero and at most one.
- Metal rates are positive and currencies are three uppercase letters.
- Product weights are positive when present; fixed prices are non-negative.
- A pricing rule cannot target a product and a category at the same time.
- Partial unique indexes enforce one active rule per global, product or category scope.
- Migration `20261127132745_phase3_catalog_pricing` seeds Gold, Silver and five purities.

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

## Testing

- Unit and route tests use Vitest with colocated `*.test.ts` files and in-memory repositories. No database is required.
- Database integration tests use `*.integration.test.ts` files, a separate `vitest.integration.config.ts` and a disposable PostgreSQL database.
- Default integration database: `jew_test` on port `5433`. Override it with `TEST_DATABASE_URL`.
- Run `npm run test:integration` after applying migrations to the test database.

## Security baseline

- CORS restricted to `FRONTEND_URL` with credentials enabled.
- Hono `secureHeaders` applied globally.
- Passwords use Argon2id; sessions use HMAC-hashed random tokens in HttpOnly cookies.
- Role permissions are enforced server-side by middleware.
- Public catalog endpoints hide inactive, unpublished and archived records by default.
- Frontend-provided prices and permissions are never trusted.
- Internal errors are hidden in production responses.

## Docker

- `docker-compose.yml` runs PostgreSQL only (`postgres:17-alpine`) on host port `5433`, with a named volume and healthcheck.
- `Dockerfile` builds the API in three stages: dependencies, build (`prisma generate` + `tsc`), production runtime.
- The runtime image contains compiled JavaScript and production dependencies only.
- Migrations are applied from the host or CI with `npm run prisma:migrate:deploy`; the runtime image does not ship the Prisma CLI.
