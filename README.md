# City Blood Management System (CBMS)

Multi-inventory blood unit management system built with Node.js, Express, Prisma 7, PostgreSQL, and React (Vite + TypeScript).

## Workspace Layout

- `server/` — Express REST API, Zod request validation, Prisma 7 PostgreSQL client, summary aggregation (`/api/blood-units/summary`), and `node:test` integration tests.
- `client/` — React + TypeScript UI for inventory management, blood unit registration and transfer, status transitions, expiry/low-stock alerts, search, and CSV export.
- `.github/workflows/ci.yml` — GitHub Actions pipeline running typecheck, build, Prisma migrations, and API integration tests against PostgreSQL 16.

## Common Commands

From `/home/ab/projects/cbms`:

```bash
npm run typecheck
npm run build
npm test
npm start
```

### Database Migrations

```bash
npm --prefix server run db:deploy
```
