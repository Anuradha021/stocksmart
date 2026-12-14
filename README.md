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
npx prisma generate
```

### 4. Run

```bash
npm run dev                         # API with auto-reload on http://localhost:3000
curl http://localhost:3000/health   # → {"status":"ok","database":"up",...}
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the API with auto-reload |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled build |
| `npm test` | Run all tests (uses the `stocksmart_test` database) |
| `npm run test:coverage` | Run tests with a coverage report |
| `npm run lint` / `npm run format` | Lint / auto-format the code |
| `npm run typecheck` | Type-check without building |
| `npm run prisma:migrate` | Create and apply a migration to the dev database |
| `npm run prisma:migrate:test` | Apply migrations to the test database |
| `npm run prisma:studio` | Open a browser view of the database |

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

## Git workflow

Each phase is built on its own branch and merged through a pull request.
