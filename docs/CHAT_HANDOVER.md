# OpenMed CMS handover

## Resume here

Open `C:\Projects\openmed-cms` on Windows. Repository
[atikurr/openmed-cms](https://github.com/atikurr/openmed-cms.git).
Read [AGENTS.md](../AGENTS.md) and [progress](PROJECT_PROGRESS.md).
Check Git status and history. The Step 3.1 commit follows `8b3d5fa`
and is titled `feat(api): validate MongoDB configuration and database identity`.

Phase 02 is accepted (10/10). Read [the corrected Phase 03 plan](DATABASE_ARCHITECTURE.md).
Step 3.1 is complete (1/8). All 116 Vitest tests and three regression
suites passed on final review. Step 3.2 requires separate authorization.
The exact 21 approved block labels are in DATABASE_ARCHITECTURE.md.
No block or business model has been implemented.

The isolated Step 3.1 development preflight verified identity, TLS, ping,
readiness 200, disconnect and readiness 503. Both automatic creation flags
were forced off in that process. Normal development startup enables them.
No live approval carries forward. Follow the permanent rules in AGENTS.md
and DATABASE_ARCHITECTURE.md. Production infrastructure, application and
migration permissions, network controls and restore evidence remain pending.

## Architecture and current behavior

- Private pnpm 11.13.1 workspace with Turbo 2.11.14 and Node.js >=22.
  apps/web contains the Next.js App Router and Tailwind scaffold. The public
  healthcare website and custom CMS dashboard are planned. See
  [architecture](ARCHITECTURE.md) for the target design.
- apps/api uses Express 5, strict TypeScript ESM, Zod and Mongoose.
  src/server.ts manages startup and shutdown. src/config/database.ts
  handles MongoDB connectivity. GET /api/v1/health reports liveness and
  GET /api/v1/health/ready checks readiness.
- Preserve src/app.ts order. Server-generated request ID precedes Pino HTTP logging, Helmet,
  Vary Origin, strict CORS, global rate limiting, content-type checks,
  strict size-limited JSON parsing with inflation disabled, versioned routes,
  404 handling and centralized error handling. Reusable Zod validation and
  route-specific limiter policies are available.
- The regression script
  covers 14 cases but does not establish database permissions or full test
  coverage. Phase 01 core setup counts toward the owner’s milestone total
  while roadmap step 1.8 remains open.

## Logging maintenance

Use src/config/logger.ts with the message and route allowlists in
src/constants/logger.constants.ts. See architecture section 8.3 for LOG_LEVEL,
output formats and privacy rules. New routes default to unclassified.
Never log raw errors, URLs, headers, payloads or credentials.

## Documentation and regression checks

With the development API listening on its default port, open
http://127.0.0.1:5000/api/v1/docs or http://127.0.0.1:5000/api/v1/openapi.json.
See architecture section 9.6 for API_DOCS_ENABLED and CSP behavior. Update
src/config/openapi.ts alongside approved changes to published contracts.

From apps/api run the regression commands after relevant changes

```powershell
pnpm.cmd exec tsx scripts/security-regression.ts
pnpm.cmd exec tsx scripts/logging-regression.ts
pnpm.cmd exec tsx scripts/openapi-regression.ts
```

The logging script runs isolated subprocesses with synthetic input and mocks
database calls. See the progress record for results and verification limits.

## Historical Step 2.10 verification

See architecture sections 23.1 and 23.2 for commands and Postman setup.
The 55 Vitest tests, all three regression suites, Newman run and static
checks passed. See PROJECT_PROGRESS.md for exact coverage and security
findings. Keep the corrected readiness service field and maximum page
behavior. Test configuration includes the regression scripts. Production
builds still compile only src.

Windows shutdown was triggered with an in-process signal event in a real
child process. The automated connection was mocked. Separate live development
checks verified ping, readiness, single-record CRUD, cleanup and disconnection.
The test record is absent. The verification collection may remain. Do not
reuse that one-time write approval or include the collection in seed scripts.

## Deferred work and decisions

- Real deployment signal handling, active-request draining and shutdown
  with a live database. Keep production documentation off until protected.
- Production infrastructure isolation, production privileges, backup
  and restore drills, retention, distributed rate limiting, production
  reverse proxy, HTTPS and deployment security.
- Remaining documentation and audits in [the roadmap](MASTER_ROADMAP.md),
  reference rendering and official business content verification.
- Hosting, domain, AI provider and budget require decisions. Keep these
  outside the testing step.
