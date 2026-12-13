# OpenMed CMS handover

## Resume here

Open `C:\Projects\openmed-cms` on Windows. Repository
[atikurr/openmed-cms](https://github.com/atikurr/openmed-cms.git).
Read [AGENTS.md](../AGENTS.md) and [progress](PROJECT_PROGRESS.md).
Check current Git status and history against the last verified application
commit `c4a8ec3` on main. Preserve any uncommitted documentation work.

Phase 02 is complete through 2.7. Step 2.8 is approved for local
implementation only. Request separate approval for its commit and push.

## Architecture and current behavior

- Private pnpm 11.13.1 workspace with Turbo 2.11.14 and Node.js >=22.
  apps/web contains the Next.js App Router and Tailwind scaffold. The public
  healthcare website and custom CMS dashboard are planned. See
  [architecture](ARCHITECTURE.md) for the target design.
- apps/api uses Express 5, strict TypeScript ESM, Zod and Mongoose.
  src/server.ts manages startup and shutdown. src/config/database.ts
  handles MongoDB connectivity. GET /api/v1/health reports liveness and
  GET /api/v1/health/ready checks readiness.
- Preserve src/app.ts order. Server-generated request ID precedes Helmet,
  Vary Origin, strict CORS, global rate limiting, content-type checks,
  strict size-limited JSON parsing with inflation disabled, versioned routes,
  404 handling and centralized error handling. Reusable Zod validation and
  route-specific limiter policies are available.
- The regression script
  covers 14 cases but does not establish database permissions or full test
  coverage. Phase 01 core setup counts toward the owner’s milestone total
  while roadmap step 1.8 remains open.

## Next approved work

For 2.8, review console calls under apps/api/src in server.ts, config/env.ts,
config/database.ts and middlewares/error.middleware.ts. Pino is absent from
the API manifest at the baseline. Verify compatibility first. Plan structured
events with existing request IDs and safe fields. Keep request bodies,
credentials, cookies, tokens, connection strings and private data out of logs.
Verify redaction, correlation and unchanged API behavior. Follow the checks
in AGENTS.md including the standalone regression command. Record actual
results and update both progress and handover before requesting Git approval.

## Deferred work and decisions

- Dedicated typechecking and linting for regression scripts, comprehensive
  automated tests, full graceful shutdown verification and the pagination
  maximum-page edge case.
- Database CRUD permission verification and environment-specific database
  configuration. Redis-backed distributed rate limiting, production reverse
  proxy, HTTPS, deployment security and route-specific CSP for Swagger.
- Remaining documentation and audits in [the roadmap](MASTER_ROADMAP.md),
  reference rendering and official business content verification.
- Hosting, domain, AI provider and budget require decisions. Keep these
  outside the logging step.
