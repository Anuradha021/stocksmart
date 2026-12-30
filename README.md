# StockSmart – Inventory Management System

StockSmart helps small shopkeepers manage products, suppliers, purchases, batch-wise stock (FEFO),
sales, alerts and reports. It is a REST API (Express + TypeScript + PostgreSQL) with a console client.

## Tech stack

TypeScript (Node.js 20+), Express 5, PostgreSQL 16, Prisma, zod, JWT + bcrypt, node-cron,
Jest + Supertest.

## Getting started

### 1. Prerequisites

- Node.js 20 or newer
- PostgreSQL 16 running locally (macOS: `brew install postgresql@16 && brew services start postgresql@16`)

### 2. Create the databases

```bash
createdb stocksmart        # development
createdb stocksmart_test   # automated tests
```

### 3. Install and configure

```bash
npm install
cp .env.example .env        # then edit DATABASE_URL and JWT_SECRET
cp .env.example .env.test   # set NODE_ENV=test and DATABASE_URL=.../stocksmart_test
npm run prisma:migrate       # create the tables
npm run prisma:migrate:test  # same for the test database
npm run db:seed              # categories, default settings and the first Owner
```

The seed creates the Owner from `SEED_OWNER_*` in `.env`. That Owner must change the password at first login.

### 4. Run

```bash
npm run dev                         # API with auto-reload on http://localhost:3000
curl http://localhost:3000/health   # → {"status":"ok","database":"up",...}
```

### 5. Use the console client

Keep the server running, and in a second terminal:

```bash
npm run cli                                      # talks to http://localhost:3000/api
npm run cli -- --api http://other-host:3000/api  # or to another server
```

Log in with your username and password; the menu depends on your role. Use the arrow keys and Enter
to choose, `[B] Back` (or type `b`) to go back, and `[L] Logout` to log out. Type `b` at the login
screen to quit.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the API with auto-reload |
| `npm run cli` | Start the console client (the API must be running) |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled build |
| `npm test` | Run all tests (uses the `stocksmart_test` database) |
| `npm run test:coverage` | Run tests with a coverage report |
| `npm run lint` / `npm run format` | Lint / auto-format the code |
| `npm run typecheck` | Type-check without building |
| `npm run prisma:migrate` | Create and apply a migration to the dev database |
| `npm run prisma:migrate:test` | Apply migrations to the test database |
| `npm run prisma:studio` | Open a browser view of the database |
| `npm run db:seed` | Create categories, default settings and the first Owner (safe to re-run) |

## API (so far)

| Method & path | Who | Purpose |
| --- | --- | --- |
| `POST /api/auth/login` | anyone | Returns `{ token, mustChangePassword, user }`; 5 wrong passwords lock the account for 15 minutes (423) |
| `POST /api/auth/logout` | all roles | Invalidates the current token |
| `PUT /api/auth/change-password` | all roles | Returns a new token |
| `GET /api/auth/me` | all roles | Current user profile (extra endpoint for the console dashboard) |
| `POST /api/users` | Owner | Create a Manager, Staff or Auditor account with a temporary password |
| `GET /api/users` | Owner | List accounts |
| `PUT /api/users/:id` | Owner | Update a user's name or role |
| `PATCH /api/users/:id/deactivate` | Owner | Deactivate a user; existing tokens stop working |
| `POST /api/users/:id/reset-password` | Owner | New temporary password; also unlocks the account |
| `GET /api/categories` | all roles | List categories |
| `POST /api/categories` | Owner, Manager | Add a category with its default tax rate and expiry tracking |
| `PUT /api/categories/:id` | Owner, Manager | Update a category; existing products keep their own values |
| `GET /api/products` | all roles | List products; filters: `search` (name or code), `category`, `status` |
| `GET /api/products/:id` | all roles | One product |
| `POST /api/products` | Owner, Manager | Add a product; `taxRate`, `tracksExpiry` and `lowStockLimit` are optional |
| `PUT /api/products/:id` | Owner, Manager | Update any product fields; the audit log keeps old and new values |
| `PATCH /api/products/:id/deactivate` | Owner, Manager | Deactivate a product; it stays visible |
| `GET /api/suppliers` | Owner, Manager, Auditor | List suppliers |
| `POST /api/suppliers` | Owner, Manager | Add a supplier |
| `PUT /api/suppliers/:id` | Owner, Manager | Update a supplier |
| `PATCH /api/suppliers/:id/deactivate` | Owner, Manager | Deactivate a supplier |
| `GET /api/suppliers/:id/history` | Owner, Manager, Auditor | Purchases, returns and cost-price history |
| `POST /api/purchases` | Owner, Manager | Record a purchase; each item becomes a stock batch. A likely duplicate answers 409 until `confirmDuplicate: true` is sent |
| `GET /api/purchases` | Owner, Manager, Auditor | List purchases, newest first (`page`, `pageSize`) |
| `GET /api/purchases/:id` | Owner, Manager, Auditor | One purchase with its items and batch ids |
| `POST /api/purchase-returns` | Owner, Manager | Return stock of one batch to its supplier |
| `GET /api/purchase-returns` | Owner, Manager, Auditor | List purchase returns (`page`, `pageSize`) |
| `GET /api/stock` | all roles | Total, sellable and expired quantity of every product |
| `GET /api/stock/:productId/batches` | Owner, Manager, Auditor | Batches of a product, in selling order |
| `POST /api/stock/adjustments` | Owner, Manager | Write off (negative) or correct stock of a batch, with a reason |
| `GET /api/stock/adjustments` | Owner, Manager, Auditor | Adjustment history (`page`, `pageSize`) |
| `POST /api/sales` | Owner, Manager, Staff | Create a bill; `discount` is optional (`PERCENT`, `FLAT`, `EXPIRY_CLEARANCE`) and limited by role |
| `GET /api/sales` | all roles | List bills, newest first (`page`, `pageSize`); Staff sees only own bills |
| `GET /api/sales/:id` | all roles | One bill with GST breakup |
| `POST /api/sales/:id/returns` | Owner, Manager, Staff (same-day bills) | Return items; sellable items go back to their batch, others are written off |
| `GET /api/sales/:id/returns` | all roles | Returns of one bill |
| `POST /api/sales/:id/cancel` | Owner, Manager | Cancel a bill without returns; stock goes back to the same batches |
| `GET /api/alerts` | all roles | Unresolved alerts (OPEN and ACKNOWLEDGED), newest first |
| `PATCH /api/alerts/:id/acknowledge` | Owner, Manager | Mark an open alert as seen; it stays until its cause is gone |
| `POST /api/alerts/run-checks` | Owner, Manager | Run the daily checks now (stock level, expiry, dead stock, reorder); safe to repeat |
| `GET /api/reports/sales` | Owner, Manager, Auditor | Bills and sales per product; filters: `from`, `to`, `productId`, `staffId` |
| `GET /api/reports/profit` | Owner, Manager, Auditor | Revenue without GST, cost of the batches sold, profit and margin (`from`, `to`) |
| `GET /api/reports/gst-summary` | Owner, Manager, Auditor | Taxable value, CGST and SGST per GST rate (`from`, `to`) |
| `GET /api/reports/reorder` | Owner, Manager | Reorder suggestions from the last 30 days of sales |
| `GET /api/reports/dead-stock` | Owner, Manager, Auditor | Products with stock but no sales for the dead-stock period |
| `GET /api/reports/top-products` | Owner, Manager, Auditor | Fast and slow moving items (`from`, `to`, `limit`) |
| `GET /api/settings` | Owner | All settings |
| `PUT /api/settings` | Owner | Change one or more settings |
| `GET /api/audit-logs` | Owner, Auditor | Search; filters: `userId`, `entity`, `entityId`, `from`, `to` (YYYY-MM-DD), `page`, `pageSize` |

Send the token as `Authorization: Bearer <token>`.

## Project structure

Planned layout. Each folder is created when its first file is written, so some do not exist yet.

```
src/
├── app.ts              Express app setup (imported by tests)
├── server.ts           Starts the server, graceful shutdown
├── backend/
│   ├── config/         Environment validation (zod), Prisma client
│   ├── controllers/    HTTP layer: read the request, call a service, send the response
│   ├── services/       Business rules
│   ├── repositories/   Database access
│   ├── dto/            Request/response shapes and zod schemas
│   ├── middleware/     Validation, error handling, auth
│   ├── errors/         AppError and its subclasses
│   └── routes/         Route registration
├── inventory/          Products, batches, stock, FEFO selection
├── billing/            Sales, bills, discount strategies
├── rules/              Stock, expiry, reorder and dead-stock rules
├── alerts/             Alert engine, notification channels
├── reports/            Sales, profit and reorder reports
├── scheduler/          Daily background jobs
└── cli/                Console client
prisma/                 Database schema and migrations
tests/                  Unit and integration tests
```

## Error format

Every error response has the same shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed", "details": [] } }
```


