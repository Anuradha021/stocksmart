# StockSmart: Coding Guidelines

StockSmart is an inventory system for small shops, built from `StockSmart_Project_Description.pdf`.
It has two programs:

1. **Backend REST API** (`src/backend` + the domain folders): Express 5, TypeScript, Prisma 6, PostgreSQL 16.
   All business rules live here.
2. **Console client** (`src/cli`): menus built with inquirer. It holds no business logic and
   only calls the REST API over HTTP.

Follow the project doc for features, rules, status values and API paths. If the doc and this
file disagree, ask the developer.

## Commands

| Command | Use |
| --- | --- |
| `npm run dev` | Start the API with auto-reload (port from `.env`, default 3000) |
| `npm run typecheck` | TypeScript check, no build |
| `npm run lint` | ESLint (plus Prettier compatibility) |
| `npm test` | Jest + Supertest against the `stocksmart_test` database |
| `npm run prisma:migrate` | Create and apply a migration to the dev database |
| `npm run prisma:migrate:test` | Apply migrations to the test database |

**After every change, run `npm run typecheck`, `npm run lint` and `npm test`, and report the results.**

## Architecture: Controller → Service → Repository

```
HTTP request
  → route (src/backend/routes)         registers the path, auth and validate() middleware
  → controller (backend/controllers)   HTTP only: read the validated input, call a service, send a DTO
  → service (backend/services or a domain folder)   business rules only, throws AppError
  → repository (backend/repositories)  database only (Prisma), behind an interface
```

- **Controller:** no business rules and no Prisma. It never builds an error response itself.
- **Service:** no `req`/`res` and no Prisma calls. It depends on repository *interfaces* that are
  passed in through its constructor (dependency injection), so tests can pass in fakes.
- **Repository:** the only layer that imports `prisma`. It has no business decisions.
- **Domain folders** hold the logic the project doc names as separate modules:
  `inventory/` (FEFO, batches), `billing/` (discount strategies), `rules/`, `alerts/`
  (alert engine, notification channels), `reports/`, `scheduler/`.
- `src/app.ts` builds the Express app without starting it; tests import `createApp()`.
  `src/server.ts` only starts and stops the server.

### Patterns the project doc requires
- **Strategy:** `IDiscountStrategy` (none, percentage, flat, expiry clearance), and FEFO batch selection.
- **Adapter:** notification channels behind `INotificationService` (Console, Email, WhatsApp).
- **Observer / Factory:** alert triggers, and the factory that creates notification channels.
- **Repository:** all database access goes through repository interfaces.
- New behaviour is added as a **new class** that implements the interface. Don't grow if/else
  or switch chains (Open/Closed principle).

## Clean Code rules (strictly follow)

### Naming
- Use names that say what the thing is for (`daysUntilExpiry`, not `d`).
- No abbreviations, and no generic names like `data`, `temp`, `info` or `handle`.
- Classes and interfaces are nouns; interfaces get an `I` prefix (`IProductRepository`).
  Functions are verbs (`calculateReorderQuantity`).
- Booleans and functions that return booleans read like questions (`isExpired`, `hasStock`,
  `isDatabaseReachable`).
- File names: `product.service.ts`, `product.controller.ts`, `product.repository.ts`,
  `product.dto.ts`. Class files are PascalCase (`AppError.ts`).

### Functions
- Small, and doing ONE thing. Aim for fewer than about 20 lines.
- At most 3 parameters; use an object or DTO if you need more.
- No boolean flag arguments. Split the function into two instead.
- No hidden side effects: a function does what its name says.
- One level of abstraction per function.

### Comments
- The code should explain itself. Write a comment only for **why**, never for **what**.
- No commented-out code, and no TODOs left behind.

### Error handling
- Throw the classes in `src/backend/errors/AppError.ts`. Never return error codes or `null`
  to signal a failure.

  | Class | Status | Use for |
  | --- | --- | --- |
  | `ValidationError` | 400 | Bad input (thrown by `validate()`) |
  | `UnauthorizedError` | 401 | Missing or invalid JWT |
  | `ForbiddenError` | 403 | Wrong role (for example, Staff asking for a profit report) |
  | `NotFoundError` | 404 | The ID does not exist |
  | `ConflictError` | 409 | Duplicate (purchase, username, repeated submission) |
  | `BusinessRuleError` | 422 | A rule from the doc is broken (`INSUFFICIENT_STOCK`, `PRODUCT_INACTIVE`, ...) |

- Never swallow errors silently. Every error flows to `middleware/errorHandler.ts`, which
  sends `{ "error": { "code", "message", "details"? } }`. Express 5 forwards errors from
  async handlers on its own, so don't wrap handlers in try/catch just to call `next`.
- The only exception is a health or status check that *reports* a failure instead of
  throwing it, and it must say so in a comment.

### Validation
- Validate input at the edge with zod through `validate({ body, query, params })`.
  The zod schemas live in the module's `dto` file.
- Business rules (stock, expiry, FEFO, duplicate purchases) live in services or `rules/`,
  not in zod schemas.
- Environment variables are validated once, in `backend/config/env.ts`. Never read
  `process.env` anywhere else.

### DTOs
- Never return raw Prisma entities from the API. Map each entity to a response DTO
  (this hides fields like `passwordHash`).
- Request types come from zod: `type CreateProductDto = z.infer<typeof createProductSchema>`.

### DRY and no magic values
- No duplicated logic: extract shared code.
- No magic numbers or strings. Use named constants or configuration.
- Low-stock limit, expiry alert days, dead-stock days, lead days and the duplicate-purchase
  window are **settings** stored in the database. Use the doc's defaults (expiry 7 days,
  dead stock 30 days) only as named fallback constants.

### Data integrity (from the doc's non-functional requirements)
- Every sale, purchase, return and stock adjustment runs inside one `prisma.$transaction`.
- Stock can never go negative. Lock the batch rows you are changing inside the transaction.
- Money uses Prisma `Decimal`, never a JavaScript float.
- Write important actions (logins, stock changes, price changes, deactivations) to the audit log.
- Repeated submissions must not create duplicate sales or purchases.

### Security
- Passwords are stored as bcrypt hashes only. A JWT is required on every endpoint except login and health.
- Check roles in middleware (Owner or Staff). Secrets stay in `.env`, which is never committed.

## Tests
- `tests/unit/`: services, rules and strategies tested with fake repositories (no database).
- `tests/integration/`: APIs through Supertest with `createApp()` against `stocksmart_test`.
- Every new feature gets unit tests (services and rules) and integration tests (APIs).
- One concept per test, with a descriptive name (`it('sells from the earliest-expiring batch first')`).
- Integration tests clean up their own data and call `disconnectDatabase()` in `afterAll`.

## Formatting
- Follow the existing ESLint and Prettier config (single quotes, trailing commas, 110 columns).
- Keep files focused and small.
- Don't create empty folders or `.gitkeep` files. Create a folder only when its first real file is added.
- Unused parameters that a signature requires start with `_`.

## Working style
- **Before each phase or feature**, state the plan, list the files you will create or change,
  and wait if the developer has asked to review it first.
- Make small, focused changes, with no unrelated refactors.
- After changes, run typecheck, lint and tests, and report the real results.
- **Explain design decisions in simple terms.** The developer is learning and must be able to
  explain every part of this project to their mentor: say *why* a choice was made, not only what was done.
- Git: one branch per phase (`setup/...`, `feature/...`, `test/...`, `chore/...`). The developer
  commits, pushes and merges. Don't commit or push unless asked.
