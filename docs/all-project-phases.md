# JEWELRY MANAGEMENT PLATFORM — BACKEND DEVELOPMENT PROMPTS

## GLOBAL INSTRUCTIONS — APPLY TO EVERY PHASE

You are developing the backend of a single-shop jewelry e-commerce and production management platform.

### Business context

The application manages a jewelry shop that sells gold and silver jewelry.

It must support:

- Public e-commerce storefront.
- Products with configurable materials, purity and sizes.
- Dynamic jewelry pricing based on precious-metal reference prices.
- Manual pricing adjustments.
- Customer accounts and custom jewelry requests.
- Quotations.
- Orders and payments.
- Employee management.
- Production task assignments and tracking.

This is a single-shop application. Do not implement multi-tenancy or tenant isolation.

### Technology stack

- Node.js
- TypeScript (strict mode)
- Hono
- @hono/node-server
- PostgreSQL
- Prisma ORM
- Zod
- Argon2id for password hashing
- Vitest for testing
- Docker and Docker Compose

Use Redis and BullMQ only when required in later phases.

### Architectural requirements

Use a modular monolith architecture.

Organize the backend by business domain.

Suggested structure:

src/
├── modules/
│ ├── auth/
│ ├── users/
│ ├── catalog/
│ ├── materials/
│ ├── pricing/
│ ├── customers/
│ ├── quotations/
│ ├── orders/
│ ├── payments/
│ ├── production/
│ ├── notifications/
│ └── settings/
│
├── shared/
│ ├── database/
│ ├── errors/
│ ├── middleware/
│ ├── validation/
│ ├── storage/
│ └── utils/
│
├── integrations/
│ ├── metal-prices/
│ ├── payments/
│ └── messaging/
│
├── jobs/
├── config/
└── server.ts

You may adjust the structure when technically justified.

Follow these rules:

1. Keep route handlers/controllers thin.
2. Business logic belongs in services.
3. Use repositories when they provide meaningful separation.
4. Validate request bodies, query parameters and route parameters using Zod.
5. Use centralized error handling.
6. Use consistent API response structures.
7. Use dependency injection where appropriate.
8. Avoid unnecessary abstractions.
9. Never use JavaScript floating-point arithmetic for financial calculations.
10. Use Prisma Decimal or an appropriate decimal arithmetic library.
11. Never expose internal costs, margins or sensitive business information through public endpoints.
12. Never trust frontend-provided prices or permissions.
13. Write tests for important business logic.
14. Do not introduce microservices.

### API conventions

All endpoints must use:

/api/v1

Use REST conventions.

Suggested response structure:

Success:

{
"success": true,
"data": {},
"message": "Operation completed successfully"
}

Error:

{
"success": false,
"error": {
"code": "VALIDATION_ERROR",
"message": "Invalid request",
"details": []
}
}

Use appropriate HTTP status codes.

### Documentation and continuity

Create and maintain:

- docs/architecture.md
- docs/api-contract.md
- docs/decisions.md
- docs/progress.md

Update these documents at the end of each phase.

Before implementing any phase:

1. Inspect the existing repository.
2. Read the documentation.
3. Understand what previous phases implemented.
4. Identify existing code that can be reused.

Do not rewrite working functionality unnecessarily.

Do not implement features belonging to future phases.

At the end of each phase:

- Run TypeScript checks.
- Run relevant tests.
- Run Prisma validation where applicable.
- Fix errors introduced by the implementation.
- Document completed work.
- List remaining limitations.
- Provide the commands needed to run the application.

---

# PHASE 1 — PROJECT FOUNDATION AND INFRASTRUCTURE

## Objective

Establish the backend foundation, development environment and application architecture.

Do not implement business features yet.

## Tasks

### 1. Project initialization

Create a Node.js + TypeScript project using Hono.

Install and configure:

- hono
- @hono/node-server
- typescript
- tsx
- zod
- dotenv
- prisma
- @prisma/client
- vitest

Configure TypeScript with strict mode.

Create scripts for:

- Development server.
- Production build.
- Production start.
- Type checking.
- Tests.
- Prisma generation.
- Prisma migrations.

### 2. Hono application

Create the Hono application.

Requirements:

- Initialize the Node.js HTTP server.
- Create `/api/v1` route grouping.
- Implement a health endpoint.
- Implement centralized error handling.
- Implement a not-found handler.
- Configure CORS using environment variables.
- Add appropriate security headers.
- Configure request logging.

Health endpoint:

GET /api/v1/health

Return application status.

### 3. Environment configuration

Create a centralized environment validation module using Zod.

Required environment variables:

DATABASE_URL
PORT
NODE_ENV
FRONTEND_URL
SESSION_SECRET

Add `.env.example`.

Never access environment variables directly throughout business modules.

### 4. PostgreSQL and Prisma

Configure Prisma with PostgreSQL.

Create the initial database connection layer.

Create a reusable Prisma client instance.

Implement graceful application shutdown.

### 5. Docker

Create:

- Dockerfile for the backend.
- docker-compose.yml.
- PostgreSQL development service.
- Persistent PostgreSQL volume.

Do not introduce Redis yet.

### 6. Shared infrastructure

Create:

- Application error classes.
- Error response formatter.
- Request validation helpers.
- Common TypeScript types.
- Database utilities.
- Basic test configuration.

### 7. Documentation

Create the architecture and development documentation.

## Acceptance criteria

- The application starts successfully.
- PostgreSQL connects successfully.
- Prisma can generate its client.
- Database migrations work.
- Health endpoint responds.
- Environment validation works.
- Docker Compose starts PostgreSQL.
- A basic automated test runs successfully.

Do not implement authentication, products, pricing or orders in this phase.

---

# PHASE 2 — AUTHENTICATION AND AUTHORIZATION

## Objective

Implement user management, authentication, sessions and role-based permissions.

## User roles

Create these roles:

OWNER
MANAGER
EMPLOYEE
CUSTOMER

### Permissions

OWNER:

- Full application access.

MANAGER:

- Manage products.
- Manage materials and pricing.
- Manage customers.
- Manage orders.
- Manage quotations.
- Manage production.
- Manage employees where authorized.

EMPLOYEE:

- View assigned production tasks.
- Update assigned production tasks.
- Add production notes.

CUSTOMER:

- Access their own account.
- View their own orders.
- Create orders.
- Submit custom jewelry requests.
- View their own quotations.

## Database models

Implement:

User
Session
EmployeeProfile (if needed)

The User model should support:

- UUID identifier.
- Name.
- Email.
- Password hash.
- Role.
- Active/inactive status.
- Created and updated timestamps.

Use database constraints and indexes appropriately.

## Authentication

Implement session-based authentication.

Requirements:

- Password hashing with Argon2id.
- Login.
- Logout.
- Session creation.
- Session expiration.
- Session validation.
- Session revocation.
- Secure HttpOnly cookies.
- SameSite cookie configuration.
- Secure cookies in production.
- Configurable cookie settings.

Store a cryptographic hash of the session token in the database rather than the raw token.

Configure CORS and credential handling correctly for the frontend.

Do not implement JWT unless a specific technical requirement justifies it.

## API endpoints

POST /api/v1/auth/login
POST /api/v1/auth/logout
GET /api/v1/auth/me

POST /api/v1/auth/register

Registration must only allow customer registration.

Do not allow public OWNER, MANAGER or EMPLOYEE registration.

Create an initial owner through a secure CLI/bootstrap script that reads credentials from environment variables.

## Authorization middleware

Implement:

- Authentication middleware.
- Role authorization middleware.
- Permission-based authorization helpers.
- Resource ownership checks where applicable.

Do not rely only on frontend role restrictions.

An employee must never be able to access another employee's assigned production tasks.

Customers must never access another customer's data.

## Employee management foundation

Allow OWNER/MANAGER to invite or create employee accounts.

Employee accounts should receive the EMPLOYEE role.

## Acceptance criteria

- Login and logout work.
- Sessions persist correctly.
- Passwords are never stored in plaintext.
- Public registration creates customers only.
- Owner bootstrap works.
- Role restrictions are enforced on the backend.
- Protected routes reject unauthenticated requests.
- Tests cover authentication and authorization.

Do not implement catalog, pricing or orders yet.

---

# PHASE 3 — MATERIALS, PRODUCT CATALOG AND PRICING ENGINE

## Objective

Implement the complete product catalog, precious-metal configuration and backend pricing engine.

This is one of the most important phases of the project.

## 1. Materials

Support:

- Gold.
- Silver.

Create models for:

Material
MaterialPurity
MetalRate

Each material purity must have a configurable purity factor.

Examples:

Gold:

- 24K = 1.0000
- 18K = 0.7500
- 14K = approximately 0.5833

Silver:

- 999 = 0.9990
- 925 = 0.9250

Do not hardcode these values throughout the application.

Store them in the database.

## 2. Metal reference prices

Create a MetalRate model.

Fields should include:

- Material.
- Price per gram.
- Currency.
- Source.
- Recorded timestamp.
- Whether the rate was manually entered.

For now, implement manual reference-price updates.

Create endpoints:

GET /api/v1/materials
GET /api/v1/materials/:id
GET /api/v1/pricing/rates
POST /api/v1/pricing/rates

Only authorized managers and owners can update rates.

Customers must only receive information necessary to display selling prices.

## 3. Product catalog

Create:

Product
ProductVariant
ProductCategory
ProductImage

Product types:

FIXED_PRICE
MATERIAL_BASED
CUSTOM_ORDER

Products should support:

- Name.
- Description.
- Category.
- Images.
- Published/unpublished status.
- Product type.
- Variants.
- Estimated production time.
- Creation and update timestamps.

Product variants should support:

- Material.
- Purity.
- Available sizes.
- Estimated weight.
- Optional fixed price.
- Pricing configuration.

Support products with multiple variants.

Implement CRUD endpoints.

## 4. Pricing configuration

Create a PricingRule model.

It should support:

- Material loss allowance.
- Labor cost.
- Additional costs.
- Margin percentage.
- Manual adjustment.
- Active/inactive status.
- Optional product/category association.

Allow different rules for different products.

Define margin as markup on total cost for the initial implementation.

## 5. Pricing engine

Implement a dedicated pricing service.

Formula:

MetalCost =
Weight × ReferencePrice × PurityFactor × (1 + MaterialLoss)

BaseCost =
MetalCost + LaborCost + AdditionalCosts

FinalPrice =
BaseCost × (1 + MarginPercentage) + ManualAdjustment

Use decimal arithmetic throughout.

The pricing engine must:

- Validate material and purity.
- Validate positive weight.
- Retrieve the appropriate reference rate.
- Apply the appropriate pricing rule.
- Calculate the selling price.
- Round according to currency rules.
- Return a detailed internal calculation breakdown.

Create separate output DTOs for public and administrative pricing.

Public responses must not expose:

- Labor cost.
- Supplier costs.
- Profit margin.
- Internal pricing rules.

## 6. Pricing endpoints

POST /api/v1/pricing/calculate

This endpoint should calculate a price based on a product configuration.

GET /api/v1/products
GET /api/v1/products/:id

POST /api/v1/products
PATCH /api/v1/products/:id
DELETE /api/v1/products/:id

Public catalog endpoints must only return published products.

Administrative endpoints must require appropriate permissions.

## 7. Pricing history

Preserve historical reference rates.

Do not overwrite previous rate records.

Allow administrators to retrieve historical metal prices.

## Acceptance criteria

- Product CRUD works.
- Material and purity management works.
- Manual metal rate updates work.
- Pricing calculations are accurate.
- Different products can have different pricing rules.
- Public APIs never expose internal costs.
- Decimal arithmetic is used.
- Pricing calculations have automated tests covering different materials, purities, weights and adjustments.

Do not implement order creation or payment processing in this phase.

---

# PHASE 4 — CUSTOMERS, QUOTATIONS AND STOREFRONT API

## Objective

Implement customer management, public storefront APIs and custom jewelry quotation workflows.

## 1. Customer management

Create a Customer model.

Support:

- Customer profile.
- Name.
- Email.
- Phone.
- Address information.
- Account association when registered.
- Creation and update timestamps.

Customers should be associated with their orders and quotations.

Allow OWNER/MANAGER to manage customer information.

## 2. Public storefront API

Implement endpoints for:

GET /api/v1/store/products
GET /api/v1/store/products/:id
GET /api/v1/store/categories

Requirements:

- Only published products.
- Product images.
- Product variants.
- Available materials and purities.
- Available sizes.
- Public selling prices.
- Product descriptions.

Support:

- Pagination.
- Search.
- Category filters.
- Material filters.
- Sorting.

The public API should never expose administrative information.

## 3. Custom jewelry requests

Customers must be able to submit custom jewelry requests.

Create:

CustomOrderRequest

Fields:

- Customer.
- Jewelry type.
- Desired material.
- Desired purity.
- Approximate weight.
- Size.
- Description.
- Customization requirements.
- Reference image attachments.
- Status.
- Creation timestamp.

Possible statuses:

PENDING
UNDER_REVIEW
QUOTED
ACCEPTED
REJECTED
EXPIRED

Implement attachment metadata and a storage abstraction.

Do not store image binary data in PostgreSQL.

Use a local development storage adapter initially if file upload is implemented in this phase. Keep the interface replaceable with S3-compatible storage later.

## 4. Quotations

Create:

Quotation
QuotationItem (if required)

A quotation should support:

- Customer.
- Associated custom request.
- Product specifications.
- Material.
- Purity.
- Weight.
- Price breakdown.
- Final price.
- Estimated delivery time.
- Expiration date.
- Notes.
- Status.

Quotation statuses:

DRAFT
SENT
ACCEPTED
REJECTED
EXPIRED

Managers can create and update quotations.

Customers can view and accept/reject their own quotations.

Acceptance must be validated on the backend.

Do not create an order yet. That will be handled in Phase 5.

## API endpoints

GET /api/v1/dashboard/customers
GET /api/v1/dashboard/customers/:id

GET /api/v1/quotations
GET /api/v1/quotations/:id

POST /api/v1/quotations
PATCH /api/v1/quotations/:id

POST /api/v1/quotations/:id/send
POST /api/v1/quotations/:id/accept
POST /api/v1/quotations/:id/reject

POST /api/v1/custom-requests
GET /api/v1/custom-requests/:id

Implement appropriate customer and manager authorization.

## Acceptance criteria

- Public storefront can retrieve published products.
- Customers can submit custom requests.
- Customers can upload or attach reference images through the storage abstraction.
- Managers can create quotations.
- Customers can view their own quotations.
- Quotation acceptance/rejection works.
- Expired quotations cannot be accepted.
- Customer data is properly protected.

---

# PHASE 5 — ORDERS AND PAYMENTS

## Objective

Implement the complete commerce lifecycle.

This phase connects the storefront to the management system.

## 1. Order database models

Create:

Order
OrderItem
OrderCustomization
Payment
OrderStatusHistory
PricingSnapshot

An order should contain:

- Customer.
- Order number.
- Status.
- Payment status.
- Subtotal.
- Total.
- Delivery information.
- Pickup/delivery method.
- Notes.
- Creation timestamp.

Order items must preserve the product specifications at the time of purchase.

Do not depend on current product configurations after order creation.

## 2. Order lifecycle

Implement:

PENDING_PAYMENT
CONFIRMED
IN_PRODUCTION
READY
DELIVERED
CANCELLED

Payment statuses:

PENDING
PAID
FAILED
REFUNDED
PARTIALLY_REFUNDED

Enforce valid state transitions.

Do not allow arbitrary status changes.

## 3. Order creation

Implement:

POST /api/v1/orders

The backend must:

1. Receive selected products and configurations.
2. Validate products and variants.
3. Verify product availability.
4. Recalculate prices using the pricing engine.
5. Never trust prices submitted by the frontend.
6. Create the order.
7. Create order items.
8. Create immutable pricing snapshots.
9. Create initial order history.
10. Create the payment request.

Use a Prisma transaction for database operations that must succeed or fail together.

Never keep a database transaction open while waiting for an external payment provider.

## 4. Pricing snapshots

Every order item must preserve:

- Material.
- Purity.
- Weight.
- Reference price.
- Reference price timestamp.
- Labor cost.
- Additional costs.
- Margin.
- Manual adjustment.
- Final price.
- Currency.
- Pricing rule version.

Snapshots must never be silently modified when catalog prices change.

## 5. Quotation conversion

Allow accepted quotations to be converted into orders.

Validate that:

- The quotation belongs to the customer.
- It has been accepted.
- It has not expired.
- It has not already been converted.

Preserve the agreed quotation price.

## 6. Payment architecture

Create a payment provider abstraction.

Do not couple order management directly to a particular payment provider.

Support future integration with Brazilian payment providers.

Payment methods should initially support:

- PIX.
- Credit card.
- Payment on pickup.

Implement a development/mock payment provider for testing.

Do not claim that a real payment was received without provider confirmation.

## 7. Webhooks

Create a payment webhook architecture.

Requirements:

- Verify provider signatures when a real provider is configured.
- Implement idempotency.
- Prevent duplicate payment processing.
- Handle successful and failed payments.
- Record payment events.
- Never trust frontend payment confirmation.

Use a provider interface so a real payment provider can be added later.

## 8. Order API

GET /api/v1/orders
GET /api/v1/orders/:id
POST /api/v1/orders

GET /api/v1/dashboard/orders
GET /api/v1/dashboard/orders/:id

PATCH /api/v1/dashboard/orders/:id/status

POST /api/v1/payments/webhook

Customers must only access their own orders.

Managers can access all orders.

## Acceptance criteria

- Orders can be created.
- Prices are recalculated on the backend.
- Pricing snapshots are immutable.
- Accepted quotations can become orders.
- Payment records are created.
- Payment webhooks are idempotent.
- Unauthorized order access is prevented.
- Order state transitions are validated.
- Integration tests cover the complete order creation flow.

Do not implement production task management yet.

---

# PHASE 6 — PRODUCTION MANAGEMENT

## Objective

Implement the production workflow connecting confirmed customer orders to employees.

This is one of the platform's main differentiators.

## 1. Production task model

Create:

ProductionTask
ProductionActivity
ProductionAttachment

Each order item should generate its own production task.

A single order may contain multiple items assigned to different employees.

Each task should contain:

- Associated order item.
- Assigned employee.
- Task status.
- Priority.
- Due date.
- Production instructions.
- Estimated weight.
- Material specifications.
- Creation timestamp.
- Updated timestamp.

## 2. Production statuses

WAITING
ASSIGNED
IN_PROGRESS
QUALITY_CHECK
COMPLETED
BLOCKED

Implement valid status transitions.

## 3. Task assignment

Allow OWNER/MANAGER to:

- View all production tasks.
- Assign tasks to employees.
- Reassign tasks.
- Change priorities.
- Set deadlines.
- Review task history.

Employees must only be able to access their own assigned tasks.

## 4. Employee operations

Implement endpoints allowing employees to:

- List assigned tasks.
- View task details.
- Start a task.
- Update task status.
- Add production notes.
- Upload production images.
- Report problems.
- Mark tasks as blocked.
- Submit tasks for quality inspection.

Employees must not be allowed to modify:

- Order prices.
- Payment information.
- Product catalog.
- Pricing rules.
- Customer financial information.

## 5. Production history

Every important action must create a ProductionActivity record.

Record:

- Employee.
- Task.
- Previous status.
- New status.
- Description.
- Timestamp.

Production history should be append-only through the application.

## 6. Order integration

When an order is confirmed, generate production tasks for its items.

When production tasks change status, update the order's overall production progress.

Important:

Order status and production task status are separate concepts.

Do not mark an order as completed merely because one production task is completed.

An order should become READY only when all required production tasks have passed quality control and are completed.

Do not automatically mark an order as DELIVERED.

That requires a separate manager action.

## 7. API endpoints

GET /api/v1/production/tasks
GET /api/v1/production/tasks/:id

GET /api/v1/employee/tasks
GET /api/v1/employee/tasks/:id

POST /api/v1/production/tasks/:id/assign
PATCH /api/v1/production/tasks/:id/status

POST /api/v1/production/tasks/:id/activities

GET /api/v1/production/tasks/:id/history

Implement the appropriate role and resource authorization.

## Acceptance criteria

- Confirmed orders generate production tasks.
- Tasks can be assigned to employees.
- Employees only see their own assigned tasks.
- Employees can update permitted statuses.
- Production history is recorded.
- Multiple products in an order can have different production progress.
- Order readiness is calculated correctly.
- Managers can monitor production.

---

# PHASE 7 — NOTIFICATIONS AND EXTERNAL INTEGRATIONS

## Objective

Implement background processing, notifications and external service integration.

Do not tightly couple external providers to business modules.

## 1. Background jobs

Introduce:

- Redis.
- BullMQ.

Create a background job infrastructure.

Use it for:

- Notifications.
- Automatic metal reference price updates.
- Expired quotation processing.
- Other asynchronous operations.

Jobs should be retryable and idempotent where appropriate.

## 2. Notification system

Create:

Notification
NotificationPreference

Support events such as:

- New order.
- Payment confirmed.
- Production started.
- Production completed.
- Order ready.
- New quotation.
- Quotation accepted.

Implement a notification service abstraction.

## 3. Email integration

Create an email provider interface.

Support:

- Order confirmation.
- Payment confirmation.
- Quotation notification.
- Order status updates.

Use a development/mock adapter if no credentials are configured.

## 4. WhatsApp-ready architecture

Create a WhatsApp messaging integration interface.

Do not assume a provider is configured.

Prepare the application for future Meta WhatsApp Cloud API integration.

Support the necessary event hooks for:

- Order updates.
- Production updates.
- Delivery notifications.

Do not send messages without valid configuration and authorization.

## 5. Metal reference price integration

Create a MetalPriceProvider interface.

Support:

- Fetching gold reference prices.
- Fetching silver reference prices.
- Recording historical rates.
- Handling provider failures.
- Manual fallback.

Do not hardcode external API credentials.

Never invent prices when the provider is unavailable.

The shop must be able to continue using manually configured rates.

## 6. Scheduled jobs

Implement:

- Periodic metal-rate updates.
- Quotation expiration.
- Notification processing.

Ensure scheduled jobs cannot accidentally create duplicate records or duplicate notifications.

## Acceptance criteria

- Redis and BullMQ work.
- Jobs can be processed asynchronously.
- Failed jobs are handled correctly.
- Notifications are persisted.
- External integrations are isolated behind interfaces.
- Metal prices can be manually maintained if external services fail.
- No integration requires hardcoded credentials.

---

# PHASE 8 — INTEGRATION, TESTING AND PRODUCTION HARDENING

## Objective

Review the entire backend and ensure all implemented modules work together correctly.

Do not introduce major new features.

Focus on correctness, security, reliability and frontend compatibility.

## 1. Complete integration testing

Test the complete business workflow:

1. Owner logs in.
2. Owner creates materials and pricing rules.
3. Owner creates a jewelry product.
4. Customer browses the storefront.
5. Customer configures a product.
6. Customer receives a calculated selling price.
7. Customer creates an order.
8. Payment is confirmed through the provider or development adapter.
9. Order becomes confirmed.
10. Production tasks are generated.
11. Manager assigns tasks to employees.
12. Employee updates production progress.
13. Tasks pass quality control.
14. Order becomes ready.
15. Manager marks order as delivered.
16. Customer can retrieve their order history.

Also test custom jewelry requests and quotations.

## 2. Security audit

Review:

- Authentication.
- Session management.
- Authorization.
- Resource ownership.
- Input validation.
- SQL injection exposure.
- File upload validation.
- CORS.
- CSRF protection for cookie-authenticated requests.
- Rate limiting.
- Password security.
- Sensitive data exposure.
- Webhook verification.
- Payment idempotency.

Ensure employees cannot access administrative endpoints.

Ensure customers cannot access other customers' records.

## 3. API compatibility

Review all endpoints against the frontend requirements.

Ensure:

- Consistent response formats.
- Correct HTTP status codes.
- Proper pagination.
- Predictable validation errors.
- Correct date formats.
- Consistent Decimal serialization.
- Appropriate loading and error scenarios can be handled by the frontend.

Update docs/api-contract.md.

## 4. Performance

Review:

- Database indexes.
- N+1 queries.
- Unnecessary database requests.
- Pagination.
- Large image handling.
- Expensive pricing calculations.
- Background job processing.

Do not introduce premature optimization.

## 5. Testing

Implement or complete:

- Unit tests.
- Service tests.
- Integration tests.
- Authorization tests.
- Pricing calculation tests.
- Order lifecycle tests.
- Production workflow tests.

## 6. Deployment readiness

Prepare:

- Production Dockerfile.
- Environment configuration.
- Database migration commands.
- Health checks.
- Graceful shutdown.
- Logging.
- Production startup scripts.

Document deployment requirements.

## Final deliverables

Provide:

- Complete backend architecture documentation.
- Complete API endpoint documentation.
- Environment variable documentation.
- Database schema overview.
- Test execution instructions.
- Deployment instructions.
- Known limitations.

The backend should be ready for integration with the React/Vite frontend generated by Lovable.

Do not claim that external services are operational unless they have been configured and tested.
