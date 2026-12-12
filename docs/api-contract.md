# API Contract

Base path: `/api/v1`

All responses are JSON. Dates use ISO 8601 UTC strings. Monetary, metal-weight, purity-factor and margin values are serialized as decimal strings, never JSON numbers.

## Success envelope

```json
{
  "success": true,
  "data": {},
  "message": "Operation completed successfully"
}
```

## Error envelope

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": [
      {
        "path": "body.name",
        "message": "Required",
        "code": "invalid_type"
      }
    ]
  }
}
```

`details` is present for validation failures and for readiness failures; it is omitted otherwise.

## Error codes

| Code | HTTP status | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Invalid body, query, params or JSON |
| `UNAUTHORIZED` | 401 | Authentication required or invalid |
| `FORBIDDEN` | 403 | Authenticated but not allowed |
| `NOT_FOUND` | 404 | Resource or route does not exist |
| `CONFLICT` | 409 | State conflict, duplicate resource |
| `PAYLOAD_TOO_LARGE` | 413 | Request body or uploaded file exceeds the configured limit |
| `RATE_LIMITED` | 429 | Too many requests for the endpoint |
| `INTERNAL_ERROR` | 500 | Unexpected server failure |
| `DATABASE_ERROR` | 500 | Reserved for mapped database failures |
| `SERVICE_UNAVAILABLE` | 503 | Dependency unavailable, such as a missing metal rate or failed readiness probe |

Internal error messages are replaced with `Internal server error` when `NODE_ENV=production`.

## Request hardening

- Every response includes `X-Request-Id`. Clients may send `X-Request-Id` with 1-128 characters from `A-Z`, `a-z`, `0-9`, `.`, `_`, `:` or `-`; invalid values are replaced.
- Mutating browser requests (`POST`, `PUT`, `PATCH`, `DELETE`) must send an `Origin` matching `FRONTEND_URL` or the API origin. Unknown origins and `Origin: null` return `403 FORBIDDEN`. The payment webhook is exempt.
- Login and registration share an in-memory rate limit; the payment webhook has its own limit. Exceeded limits return `429 RATE_LIMITED` with `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` headers. Limits are per process and disabled at app level in the test environment. Client IPs come from the socket unless `TRUST_PROXY=true`; only enable it behind a proxy that overwrites forwarded IP headers.
- Non-multipart request bodies are limited to `REQUEST_BODY_LIMIT_BYTES` (1 MiB by default). Multipart uploads use the dedicated storage/file limits and return `413 PAYLOAD_TOO_LARGE` when exceeded.
- CORS allows the configured frontend origin with credentials and exposes the request ID, retry and rate-limit headers.

## Permissions

| Permission | Roles | Used by |
| --- | --- | --- |
| `materials:manage` | OWNER, MANAGER | Material and purity writes; inactive material reads |
| `products:manage` | OWNER, MANAGER | Category and product writes; unpublished/archived reads |
| `pricing:manage` | OWNER, MANAGER | Metal-rate and pricing-rule endpoints; staff calculation breakdown |
| `customers:manage` | OWNER, MANAGER | Dashboard customer list, create and update |
| `custom-requests:create-own` | CUSTOMER | Submit custom requests and upload reference images |
| `custom-requests:read-own` | CUSTOMER | Read own custom requests and attachments |
| `custom-requests:manage` | OWNER, MANAGER | List all custom requests and change review status |
| `quotations:read-own` | CUSTOMER | Read own quotations |
| `quotations:manage` | OWNER, MANAGER | Create, update and send quotations |
| `orders:create-own` | CUSTOMER | Direct catalog checkout |
| `orders:read-own` | CUSTOMER | Read own orders |
| `orders:manage` | OWNER, MANAGER | Dashboard order access, status updates and manual payment confirmation |
| `production-tasks:read-assigned` | EMPLOYEE | Read and list own assigned production tasks |
| `production-tasks:update-assigned` | EMPLOYEE | Change status and upload attachments on own assigned tasks |
| `production-notes:create-assigned` | EMPLOYEE | Add notes and problem reports to own assigned tasks |
| `production:manage` | OWNER, MANAGER | Full production task management, assignment and quality completion |

Public reads require no authentication. Optional authentication grants staff-only read options when the session is valid.

## Health

### GET /api/v1/health

Liveness check. Does not query the database.

Response `200`:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "uptime": 12.34,
    "timestamp": "2026-11-24T19:13:26.633Z"
  },
  "message": "Service is healthy"
}
```

### GET /api/v1/health/ready

Readiness check. Queries PostgreSQL with `SELECT 1`. When `JOBS_ENABLED=true`, also checks Redis through the BullMQ queue connection. Each probe has a two-second timeout.

Response `200` when ready:

```json
{
  "success": true,
  "data": {
    "ready": true,
    "checks": {
      "database": "ok",
      "redis": "ok"
    },
    "checkedAt": "2026-12-09T00:00:00.000Z"
  },
  "message": "Service is ready"
}
```

`redis` is `skipped` when jobs are disabled. A failed required dependency returns `503`:

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "Service is not ready",
    "details": [
      {
        "path": "database",
        "message": "Dependency is unavailable",
        "code": "SERVICE_UNAVAILABLE"
      }
    ]
  }
}
```

## Materials

Material object:

```json
{
  "id": "uuid",
  "code": "GOLD",
  "name": "Gold",
  "isActive": true,
  "purities": [
    {
      "id": "uuid",
      "code": "18K",
      "name": "18 Karat Gold",
      "factor": "0.7500",
      "isActive": true
    }
  ],
  "createdAt": "2026-11-27T00:00:00.000Z",
  "updatedAt": "2026-11-27T00:00:00.000Z"
}
```

### GET /api/v1/materials

Query: `includeInactive=true|false` (default `false`).

Public requests return active materials and active purities. `includeInactive=true` requires `materials:manage`.

### GET /api/v1/materials/:id

Returns one material. Supports `includeInactive`.

### POST /api/v1/materials

Requires `materials:manage`.

```json
{
  "code": "PLATINUM",
  "name": "Platinum"
}
```

Response `201` with `{ "material": ... }`.

### PATCH /api/v1/materials/:id

Requires `materials:manage`. Body accepts `name` and/or `isActive`.

### POST /api/v1/materials/:id/purities

Requires `materials:manage`.

```json
{
  "code": "950",
  "name": "Platinum 950",
  "factor": "0.9500"
}
```

The factor must be greater than zero and at most one. Purity codes are unique per material.

### PATCH /api/v1/materials/:id/purities/:purityId

Requires `materials:manage`. Body accepts `name`, `factor` and/or `isActive`.

## Categories

Category object: `id`, `name`, `slug`, `description`, `isActive`, `createdAt`, `updatedAt`.

### GET /api/v1/categories

Query: `includeInactive=true|false` (default `false`). `includeInactive=true` requires `products:manage`.

### GET /api/v1/categories/:id

Returns one category. Supports `includeInactive`.

### POST /api/v1/categories

Requires `products:manage`.

```json
{
  "name": "Rings",
  "slug": "rings",
  "description": "Optional text"
}
```

Slugs use lowercase letters, numbers and hyphens. Name and slug are unique.

### PATCH /api/v1/categories/:id

Requires `products:manage`. Body accepts `name`, `slug`, `description` (nullable) and/or `isActive`.

### DELETE /api/v1/categories/:id

Requires `products:manage`. Returns `409` while products reference the category.

## Products

Product list query:

| Parameter | Default | Rules |
| --- | --- | --- |
| `page` | `1` | Integer, minimum 1 |
| `pageSize` | `20` | Integer, 1-100 |
| `categoryId` | none | UUID |
| `productType` | none | `FIXED_PRICE`, `MATERIAL_BASED` or `CUSTOM_ORDER` |
| `includeUnpublished` | `false` | Requires `products:manage` |
| `includeArchived` | `false` | Requires `products:manage` |

Public list results contain published, non-archived products only. Staff list results include unpublished products by default and include archived products only with `includeArchived=true`.

Public product object:

```json
{
  "id": "uuid",
  "name": "Gold Ring",
  "description": null,
  "category": { "id": "uuid", "name": "Rings", "slug": "rings" },
  "productType": "MATERIAL_BASED",
  "estimatedProductionDays": 10,
  "images": [
    {
      "id": "uuid",
      "url": "https://example.com/ring.jpg",
      "altText": "Gold ring",
      "sortOrder": 0
    }
  ],
  "variants": [
    {
      "id": "uuid",
      "name": "18K Size 16",
      "material": { "id": "uuid", "code": "GOLD", "name": "Gold" },
      "purity": {
        "id": "uuid",
        "code": "18K",
        "name": "18 Karat Gold",
        "factor": "0.7500"
      },
      "availableSizes": ["16"],
      "estimatedWeightGrams": "10.0000",
      "price": { "currency": "BRL", "amount": "3857.00" },
      "priceOnRequest": false,
      "priceUnavailable": false
    }
  ],
  "createdAt": "2026-11-27T00:00:00.000Z",
  "updatedAt": "2026-11-27T00:00:00.000Z"
}
```

Public variant price states:

- `price` present: live calculated or fixed unit price.
- `priceOnRequest: true`: custom order without a fixed price.
- `priceUnavailable: true`: missing rate or invalid pricing configuration. The product remains visible.

Public products never expose internal costs, margins, rule identifiers, rate identifiers or calculation breakdowns.

Admin product objects add `categoryId`, `category.isActive`, `isPublished`, `isArchived`, image timestamps, variant `materialId`, `purityId`, `fixedPrice`, `pricingRuleId`, `isActive` and variant timestamps.

### GET /api/v1/products

Returns `{ items, pagination }`, where pagination is `page`, `pageSize`, `total`, `totalPages`.

### GET /api/v1/products/:id

Query: `includeArchived=true|false` (default `false`, requires `products:manage`).

Public requests return `404` for unpublished or archived products. Staff requests receive the admin object.

### POST /api/v1/products

Requires `products:manage`.

```json
{
  "name": "Gold Ring",
  "description": "Optional text",
  "categoryId": "uuid",
  "productType": "MATERIAL_BASED",
  "isPublished": true,
  "estimatedProductionDays": 10,
  "images": [
    { "url": "https://example.com/ring.jpg", "altText": "Gold ring", "sortOrder": 0 }
  ],
  "variants": [
    {
      "name": "18K Size 16",
      "materialId": "uuid",
      "purityId": "uuid",
      "availableSizes": ["16"],
      "estimatedWeightGrams": "10",
      "fixedPrice": null,
      "pricingRuleId": null,
      "isActive": true
    }
  ]
}
```

Defaults: `isPublished=false`, `images=[]`, `variants=[]`, `availableSizes=[]`, variant `isActive=true`, `sortOrder=0`.

Variant rules:

- `FIXED_PRICE` products require at least one active variant, and every active variant needs a positive `fixedPrice`.
- `MATERIAL_BASED` products require at least one active variant, and every active variant needs `materialId`, `purityId` and a positive `estimatedWeightGrams`.
- `CUSTOM_ORDER` products may have no priced variant. A variant without a fixed price is sold as price-on-request.
- A purity must belong to the selected material.
- A supplied `pricingRuleId` must exist.
- A variant `fixedPrice` takes precedence over rule-based calculation.

### PATCH /api/v1/products/:id

Requires `products:manage`. Accepts any create field. When `images` or `variants` is present, that collection is replaced atomically. `description` and `estimatedProductionDays` accept `null`.

### DELETE /api/v1/products/:id

Requires `products:manage`. Soft-archives the product and unpublishes it. The record remains for historical references.

## Pricing

### GET /api/v1/pricing/rates

Requires `pricing:manage`.

Query: `materialId`, `currency`, `from`, `to`, `page` (default `1`), `pageSize` (default `20`, maximum `100`).

Response:

```json
{
  "items": [
    {
      "id": "uuid",
      "materialId": "uuid",
      "material": { "id": "uuid", "code": "GOLD", "name": "Gold" },
      "pricePerGram": "400.0000",
      "currency": "BRL",
      "source": "manual",
      "recordedAt": "2026-11-27T00:00:00.000Z",
      "isManual": true,
      "createdAt": "2026-11-27T00:00:00.000Z"
    }
  ],
  "pagination": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
}
```

### POST /api/v1/pricing/rates

Requires `pricing:manage`.

```json
{
  "materialId": "uuid",
  "pricePerGram": "400.00",
  "currency": "BRL",
  "source": "manual",
  "recordedAt": "2026-11-27T00:00:00.000Z"
}
```

Defaults: `currency=DEFAULT_CURRENCY`, `source=manual`, `recordedAt=now`. Rates are append-only.

### POST /api/v1/pricing/rates/sync

Requires `pricing:manage`. Fetches quotes from the configured metal price provider and appends one rate per valid active material. Provider rates use the provider name as `source` and `isManual=false`. Returns:

```json
{
  "success": true,
  "data": {
    "provider": "mock",
    "configured": true,
    "currency": "BRL",
    "requestedMaterials": 2,
    "quotesReceived": 2,
    "saved": 2,
    "skippedDuplicates": 0,
    "unmatchedQuotes": 0,
    "invalidQuotes": 0
  },
  "message": "Metal rate synchronization completed"
}
```

A disabled provider returns zero counts without fetching. Repeating the same provider quotes increments `skippedDuplicates` instead of writing duplicate rates. Provider request failures return `503 SERVICE_UNAVAILABLE`; invalid quotes are skipped and counted. The same sync runs on the configured schedule when jobs are enabled.

### GET /api/v1/pricing/rules

Requires `pricing:manage`. Query: `includeInactive=true|false` (default `false`).

### GET /api/v1/pricing/rules/:id

Requires `pricing:manage`.

Pricing rule object:

```json
{
  "id": "uuid",
  "name": "Global Pricing",
  "materialLossAllowance": "0.0500",
  "laborCost": "50.0000",
  "additionalCosts": "10.0000",
  "marginPercentage": "0.2000",
  "manualAdjustment": "5.0000",
  "isActive": true,
  "productId": null,
  "categoryId": null,
  "scope": "GLOBAL",
  "createdAt": "2026-11-27T00:00:00.000Z",
  "updatedAt": "2026-11-27T00:00:00.000Z"
}
```

### POST /api/v1/pricing/rules

Requires `pricing:manage`.

```json
{
  "name": "Rings Pricing",
  "materialLossAllowance": "0.05",
  "laborCost": "50",
  "additionalCosts": "10",
  "marginPercentage": "0.2",
  "manualAdjustment": "5",
  "isActive": true,
  "productId": null,
  "categoryId": "uuid"
}
```

Defaults are zero for all money and percentage fields and `isActive=true`. A rule targets a product, a category or the global scope, never both a product and a category. Only one active rule may exist per scope.

### PATCH /api/v1/pricing/rules/:id

Requires `pricing:manage`. Accepts rule fields. `productId` and `categoryId` accept `null`.

### POST /api/v1/pricing/calculate

Optional authentication. Body:

```json
{
  "productVariantId": "uuid",
  "quantity": 1
}
```

`quantity` is an integer from 1 to 100 and defaults to 1. Public callers can calculate published, non-archived variants only. Staff with `pricing:manage` or `products:manage` can calculate unpublished and archived variants and receive internal details.

Public response `200`:

```json
{
  "calculation": {
    "productId": "uuid",
    "variantId": "uuid",
    "quantity": 1,
    "currency": "BRL",
    "priceSource": "MATERIAL_BASED",
    "unitPrice": "3857.00",
    "totalPrice": "3857.00",
    "priceOnRequest": false,
    "calculatedAt": "2026-11-27T00:00:00.000Z"
  }
}
```

`priceSource` is `FIXED_PRICE`, `MATERIAL_BASED` or `null` for price-on-request.

Staff response adds `breakdown`, `rateId`, `rateRecordedAt`, `rateSource`, `pricingRuleId` and `pricingRuleName`. Material breakdowns expose weight, reference rate, purity factor, loss, metal cost, labor, additional costs, base cost, margin, adjustment, unrounded price, rounded price, total, currency fraction digits and rounding mode.

`404` is returned for unknown variants or public requests for hidden variants. `503 SERVICE_UNAVAILABLE` is returned when the latest metal rate is missing.

## Pricing formula

```text
metalCost = weightGrams * referencePricePerGram * purityFactor * (1 + materialLossAllowance)
baseCost = metalCost + laborCost + additionalCosts
unroundedUnitPrice = baseCost * (1 + marginPercentage) + manualAdjustment
unitPrice = round(unroundedUnitPrice, currencyFractionDigits, HALF_UP)
totalPrice = unitPrice * quantity
```

The margin is a markup on cost, not a gross-margin percentage. Fixed-price variants bypass the formula.

Rule resolution order: variant rule, product rule, category rule, global rule. The latest rate uses `recordedAt <= now` for the variant material and default currency.

## Customers

A customer profile is created automatically when a user registers. The profile links to the user account by `userId`; if a manager previously created a customer with the same email, registration links that existing profile instead.

### `GET /customers/me`

Requires an authenticated `CUSTOMER` account. Returns the linked profile.

### `PATCH /customers/me`

Requires an authenticated `CUSTOMER` account. Accepts `phone` and flat address fields: `street`, `number`, `complement`, `neighborhood`, `city`, `state`, `postalCode`, `country`. Name and email are immutable here.

### Dashboard customer management

Requires `customers:manage`.

- `GET /dashboard/customers?page=&pageSize=&search=`
- `GET /dashboard/customers/:id`
- `POST /dashboard/customers` with `name`, `email`, optional `phone` and address fields
- `PATCH /dashboard/customers/:id`

## Storefront

Public read-only endpoints. They never expose unpublished, archived or inactive records.

### `GET /store/products`

Query parameters:

| Parameter | Values |
| --- | --- |
| `page`, `pageSize` | Pagination; `pageSize` maximum `100` |
| `search` | Case-insensitive match on product name and description |
| `categoryId`, `categorySlug` | Category filter |
| `productType` | `FIXED_PRICE`, `MATERIAL_BASED`, `CUSTOM_ORDER` |
| `materialId`, `materialCode` | Products with an active variant in the material |
| `sort` | `newest`, `oldest`, `name_asc`, `name_desc`, `price_asc`, `price_desc` |

Price sorting loads at most 1000 matching products and sorts by the lowest active variant price. Larger result sets return `400 VALIDATION_ERROR`; narrow the filters.

### `GET /store/products/:id`

Returns a published, non-archived product with live prices. Hidden products return `404`.

### `GET /store/categories`

Returns active categories as `{ id, name, slug, description }` only.

## Custom requests

Requires `CUSTOMER` for creation and own-request access. Managers use `custom-requests:manage`.

### `POST /custom-requests`

```json
{
  "jewelryType": "Engagement ring",
  "materialId": "uuid",
  "purityId": "uuid",
  "approximateWeightGrams": "8.5000",
  "size": "16",
  "description": "Custom gold ring with an oval sapphire.",
  "customizationRequirements": "Matte finish"
}
```

`materialId`, `purityId`, `approximateWeightGrams`, `size` and `customizationRequirements` are optional. `description` requires at least 10 characters. A purity requires its material. New requests start as `PENDING`.

### `GET /custom-requests`

Query: `page`, `pageSize`, `status`, `customerId` (manager only). Customers always receive only their own requests.

### `GET /custom-requests/:id`

Customers receive `404` for another customer's request.

### `PATCH /custom-requests/:id/status`

Manager only. Body `{ "status": "UNDER_REVIEW" }` or `{ "status": "REJECTED" }`. Allowed from `PENDING` and `UNDER_REVIEW` only.

### `POST /custom-requests/:id/attachments`

Multipart form field `file`. JPEG, PNG and WebP only, checked by magic bytes, maximum 5 MiB and 10 attachments per request. Allowed while the request is `PENDING` or `UNDER_REVIEW`. Returns an attachment record with `downloadUrl`.

### `GET /custom-requests/:id/attachments/:attachmentId`

Streams the image with `Content-Type`, `Content-Length` and `Content-Disposition: inline`. Requires the owner customer or a manager. Files are never public static assets.

### Request statuses

`PENDING` -> `UNDER_REVIEW` or `REJECTED` (manager). Creating a quotation moves `PENDING` to `UNDER_REVIEW`. Sending a quotation moves the request to `QUOTED`. Acceptance, rejection and lazy expiry move it to `ACCEPTED`, `REJECTED` or `EXPIRED`.

## Quotations

Managers create and send. Customers accept or reject their own sent quotations. All amounts are decimal strings.

### `POST /quotations`

```json
{
  "customRequestId": "uuid",
  "materialCost": "1000",
  "laborCost": "100",
  "additionalCosts": "50",
  "discount": "50",
  "manualAdjustment": "10",
  "estimatedDeliveryDays": 15,
  "expiresAt": "2026-12-31T23:59:59.000Z",
  "notes": "Includes engraving"
}
```

Provide `customRequestId` or `customerId`. When linked to a custom request, jewelry type, description, customization and material defaults come from the request unless overridden. `customerId` must match the request customer. `expiresAt` must be in the future. Optional `currency` defaults to `DEFAULT_CURRENCY`.

Server-computed price:

```text
subtotal = materialCost + laborCost + additionalCosts
finalPrice = round(subtotal - discount + manualAdjustment, currencyFractionDigits, HALF_UP)
```

`finalPrice` must be greater than zero. Clients cannot submit a final price. New quotations start as `DRAFT`.

### `PATCH /quotations/:id`

Manager only, `DRAFT` only. Accepts any spec or cost field plus `expiresAt`. The server recomputes `finalPrice`.

### `POST /quotations/:id/send`

Manager only, `DRAFT` only. Sets status `SENT`, `sentAt`, and the linked request to `QUOTED`.

### `POST /quotations/:id/accept`

Customer only, own `SENT` quotation. Sets `ACCEPTED`, `acceptedAt`, and the linked request to `ACCEPTED`.

### `POST /quotations/:id/reject`

Customer only, own `SENT` quotation. Sets `REJECTED`, `rejectedAt`, and the linked request to `REJECTED`.

### `GET /quotations`, `GET /quotations/:id`

Customers receive only their own quotations. Managers can filter by `status`, `customerId` and `customRequestId`.

Expiry is lazy: list, detail, accept and reject mark overdue `SENT` quotations as `EXPIRED`. If no other draft or sent quotation remains for the linked request, the request also becomes `EXPIRED`. Expired quotations cannot be accepted.

Statuses: `DRAFT`, `SENT`, `ACCEPTED`, `REJECTED`, `EXPIRED`.

## Orders

Customers create catalog orders and read their own orders. Managers read all orders and change status. All money fields are server-computed decimal strings.

### `POST /orders`

Requires `orders:create-own`.

```json
{
  "items": [
    {
      "variantId": "uuid",
      "quantity": 2,
      "size": "16",
      "notes": "Gift wrap"
    }
  ],
  "delivery": {
    "method": "DELIVERY",
    "address": {
      "recipientName": "Alice",
      "phone": "+5511999999999",
      "street": "Main Street",
      "number": "100",
      "complement": "Apt 2",
      "neighborhood": "Center",
      "city": "Sao Paulo",
      "state": "SP",
      "postalCode": "01000-000",
      "country": "BR"
    }
  },
  "paymentMethod": "PIX",
  "notes": "Deliver after 5 pm"
}
```

`delivery` is either `{ "method": "PICKUP" }` or `{ "method": "DELIVERY", "address": {...} }`. `paymentMethod` is `PIX`, `CREDIT_CARD` or `PAYMENT_ON_PICKUP`. Pickup payment requires the `PICKUP` delivery method. Up to 50 lines per order.

The server recalculates each line from the latest rate, active rule and variant data. It stores an immutable pricing snapshot and copies product, variant and customization details into the order. The client cannot set prices or totals. Response `201`:

```json
{
  "success": true,
  "data": {
    "order": {
      "id": "uuid",
      "orderNumber": "ORD-20261203-1A2B3C4D",
      "status": "PENDING_PAYMENT",
      "paymentStatus": "PENDING",
      "currency": "BRL",
      "subtotal": "1700.00",
      "total": "1700.00",
      "deliveryMethod": "DELIVERY",
      "delivery": {},
      "notes": "Deliver after 5 pm",
      "items": [],
      "payment": {
        "id": "uuid",
        "method": "PIX",
        "status": "PENDING",
        "amount": "1700.00",
        "currency": "BRL",
        "instructions": {}
      },
      "statusHistory": []
    }
  },
  "message": "Order created successfully"
}
```

Customer order items omit internal snapshots. Payment initialization happens after the order commit; instructions contain provider-specific data.

### `POST /orders/from-quotation`

Requires an authenticated user. Managers can convert any accepted quotation. Customers can convert only their own quotation. Body:

```json
{
  "quotationId": "uuid",
  "delivery": { "method": "PICKUP" },
  "paymentMethod": "PAYMENT_ON_PICKUP",
  "notes": "Call before pickup"
}
```

The quotation must be `ACCEPTED`, unexpired and have a positive final price. Each quotation converts at most once. The order line snapshots the agreed quotation breakdown with source `QUOTATION`; no live rate or rule is recalculated.

### `GET /orders`

Requires authentication. Customers receive only their own orders (`orders:read-own` behavior). Managers receive the admin shape. Query: `page`, `pageSize`, `status`, `paymentStatus`, `customerId` (manager only), `search`, `from`, `to`.

### `GET /orders/:id`

Customers receive `404` for another customer's order. Managers receive full detail.

### Dashboard orders

Requires `orders:manage`.

- `GET /dashboard/orders` with the same query parameters as `GET /orders`
- `GET /dashboard/orders/:id`
- `PATCH /dashboard/orders/:id/status` with `{ "status": "...", "reason": "..." }`

Allowed order transitions:

```text
PENDING_PAYMENT -> CONFIRMED | CANCELLED
CONFIRMED       -> IN_PRODUCTION | CANCELLED
IN_PRODUCTION   -> READY | CANCELLED
READY           -> DELIVERED | CANCELLED
DELIVERED       -> terminal
CANCELLED       -> terminal
```

`CONFIRMED` requires `paymentStatus=PAID`, except for a `PAYMENT_ON_PICKUP` payment that staff may confirm manually. Every transition appends an order status history row.

Admin order responses add customer data, quotation ID, full pricing snapshots, all payments with provider data and status history. Internal costs, margins, rate metadata, rule metadata and provider event payloads are never included in customer responses.

## Payments

### `POST /payments/webhook`

Public endpoint with mandatory signature. The raw request body is signed with HMAC-SHA256 using `PAYMENT_WEBHOOK_SECRET`. The mock provider expects the lowercase hex digest in `x-mock-signature`.

```json
{
  "id": "evt_123",
  "type": "PAYMENT_SUCCEEDED",
  "data": {
    "paymentId": "mock_provider_payment_id",
    "amount": "1700.0000",
    "currency": "BRL"
  }
}
```

Types: `PAYMENT_SUCCEEDED`, `PAYMENT_FAILED`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`. `amount` and `currency` are optional; when supplied they must match the stored payment.

The payment is resolved by provider payment ID. Invalid signatures return `401`. Unknown payments return `404`. Invalid transition or mismatched amount returns `400`/`409`. A successful `PAYMENT_SUCCEEDED` moves a `PENDING_PAYMENT` order to `CONFIRMED` and the payment to `PAID`.

Duplicate `id` values are idempotent. They return `200` with:

```json
{
  "success": true,
  "data": {
    "result": {
      "processed": false,
      "duplicate": true,
      "orderId": "uuid"
    }
  },
  "message": "Payment webhook processed successfully"
}
```

### `POST /dashboard/payments/:id/confirm`

Requires `orders:manage`. Body optionally `{ "reason": "Paid at counter" }`. Only `PAYMENT_ON_PICKUP` payments can be confirmed manually. The payment becomes `PAID`; a `PENDING_PAYMENT` order becomes `CONFIRMED`. Confirming an already-paid payment is idempotent.

### Payment statuses

```text
PENDING -> PAID | FAILED
PAID    -> REFUNDED | PARTIALLY_REFUNDED
PARTIALLY_REFUNDED -> REFUNDED
FAILED  -> terminal
REFUNDED -> terminal
```

Same-status updates are treated as idempotent.

## Notifications

All notification routes require authentication. Users only see notifications addressed to their own user ID.

Events generated by the domain:

- Staff: new order, quotation accepted, production problem.
- Owning customer: payment confirmed, order status changed, production started/completed, order ready, new quotation.
- Assigned employee: production task assigned.

Each event is deduplicated per recipient. In-app notifications are always persisted. Email is enabled by default; WhatsApp is disabled by default and has no configured provider in this phase. Disabled or missing contact data creates no send, and provider delivery is asynchronous.

### `GET /notifications`

Query: `page` (default `1`), `pageSize` (default `20`, maximum `100`), `unreadOnly=true|false`.

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "uuid",
        "type": "PAYMENT_CONFIRMED",
        "title": "Payment confirmed",
        "message": "Payment of 1700.00 BRL confirmed for order ORD-20261206-AB12CD34.",
        "data": { "orderId": "uuid", "orderNumber": "ORD-20261206-AB12CD34", "amount": "1700.00", "currency": "BRL" },
        "readAt": null,
        "isRead": false,
        "createdAt": "2026-12-06T12:00:00.000Z"
      }
    ],
    "unreadCount": 1,
    "pagination": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
  },
  "message": "Notifications retrieved successfully"
}
```

### `POST /notifications/read-all`

Marks every unread notification for the signed-in user as read. Returns `{ "updated": 3 }`.

### `PATCH /notifications/:id/read`

Marks one owned notification as read. Unknown or other-user IDs return `404`. Response data: `{ "notification": { ...notification } }`.

### `GET /notifications/preferences`

Returns every notification type with `emailEnabled` and `whatsappEnabled`. Missing rows use email `true` and WhatsApp `false`.

### `PATCH /notifications/preferences`

Body:

```json
{
  "preferences": [
    { "type": "PAYMENT_CONFIRMED", "emailEnabled": false, "whatsappEnabled": true }
  ]
}
```

Accepts 1-10 entries. Each entry requires `type` and at least one boolean flag. Changes affect future events only and do not delete existing notifications.

## Production

Confirmed orders generate one production task per order item. Generation is idempotent and runs after payment webhooks, manual payment confirmation and manual order confirmation. `CONFIRMED` and `IN_PRODUCTION` orders may be repaired by the same generator.

Task statuses:

```text
WAITING -> ASSIGNED (via assignment)
ASSIGNED -> IN_PROGRESS | BLOCKED
IN_PROGRESS -> QUALITY_CHECK | BLOCKED
QUALITY_CHECK -> COMPLETED | IN_PROGRESS | BLOCKED
BLOCKED -> IN_PROGRESS
COMPLETED -> terminal
```

Employees may start, block, resume and submit assigned tasks for quality check. Only managers and owners may assign, reassign, edit task details or complete quality check. The first `IN_PROGRESS` task moves a `CONFIRMED` order to `IN_PRODUCTION`. When every task is `COMPLETED`, an `IN_PRODUCTION` order moves to `READY`. Order `READY` also requires completed tasks through the manager order-status endpoint. Production never marks an order `DELIVERED`.

Task responses never include prices, payment data, costs, margins or pricing snapshots.

### `GET /production/tasks`

Requires `production:manage`. Query: `page`, `pageSize`, `status`, `priority`, `assignedToUserId`, `orderId`, `search`, `dueFrom`, `dueTo`. Returns tasks ordered by due date then creation time.

### `GET /production/tasks/:id`

Requires `production:manage`, or an assigned employee with `production-tasks:read-assigned`. Other employees receive `404`.

### `POST /production/tasks/:id/assign`

Requires `production:manage`. Body: `{ "employeeId": "uuid" }`. The target user must be an active `EMPLOYEE`. A `WAITING` task becomes `ASSIGNED`; other open statuses keep their status. Assignment and reassignment are recorded in history.

### `PATCH /production/tasks/:id`

Requires `production:manage`. Body accepts one or more of:

```json
{
  "priority": "HIGH",
  "dueDate": "2026-12-10T12:00:00.000Z",
  "productionInstructions": "Polish twice"
}
```

`dueDate` and `productionInstructions` accept `null`. Each changed field appends a history activity. Completed tasks cannot be edited.

### `PATCH /production/tasks/:id/status`

Requires `production:manage`, or an assigned employee with `production-tasks:update-assigned`. Body: `{ "status": "...", "note": "..." }`. The note is optional; without it the transition is described from and to statuses. Invalid transitions return `409`; employee-forbidden manager transitions return `403`. Tasks on cancelled or delivered orders cannot change.

### `POST /production/tasks/:id/activities`

Requires `production:manage`, or an assigned employee with `production-notes:create-assigned`. Body:

```json
{ "type": "NOTE", "description": "Stone setting started" }
```

`type` is `NOTE` or `PROBLEM`; they are stored as `NOTE_ADDED` and `PROBLEM_REPORTED`.

### `GET /production/tasks/:id/history`

Requires task read access. Query: `page`, `pageSize` (default `100`). Returns append-only activities in creation order.

### `POST /production/tasks/:id/attachments`

Requires task update access. Multipart field `file`. JPEG, PNG and WebP only, at most 10 attachments per task and `STORAGE_MAX_FILE_BYTES` per file. Completed tasks and closed orders reject uploads.

### `GET /production/tasks/:id/attachments/:attachmentId`

Requires task read access. Streams the image with its stored content type.

### `GET /employee/tasks`

Requires `production-tasks:read-assigned`. Query: `page`, `pageSize`, `status`, `priority`. Returns only tasks assigned to the signed-in employee.

### `GET /employee/tasks/:id`

Requires `production-tasks:read-assigned`. Returns only an assigned task; any other employee receives `404`.

## Conventions

- Use plural nouns and standard REST methods.
- Pagination uses `page` and `pageSize` query parameters with a documented maximum.
- Prices, weights, purity and totals are decimal strings. Clients must not compute authoritative totals.
- Public endpoints expose only customer-safe product fields. Costs and margins remain internal.
- Authorization and ownership checks are enforced server-side; request bodies never grant permissions or prices.
- Breaking changes require a new API version prefix.

## Unknown routes

Any unmatched path returns `404`:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Route GET /api/v1/unknown not found"
  }
}
```
