# OpenMed CMS handover

## Resume here

Stop before Phase 04. The feature baseline is 5197354. See the latest
Git history for the separate style and refactor commits.
Steps 3.6–3.8 are committed and pushed. The lead digest index is partial
and non-unique. Review [Coding standards](CODING_STANDARDS.md) on every task.
The approved formatter and standards are in 5e9e894. The follow-up
refactor preserves the offline contracts and all existing test scenarios.
All 358 tests, static checks, formatting, build and regression suites passed.
See PROJECT_PROGRESS.md for coverage and DATABASE_OPERATIONS.md for the
41 models, 82 declared indexes and proposed isolated testing environment.
There is no execution path in either planner. Obtain separate authorization
before provisioning or connecting any test infrastructure.

### Disposable MongoDB proposal (2026-12-13, no installation authorized)

The read-only Windows inspection found Windows 11 Pro x64, about 16 GiB
of RAM with 3.85 GiB available and 40.25 GiB free on the project drive.
WSL optional features and Virtual Machine Platform were disabled. No
registered distro, local Docker engine pipe, CLI, Compose or mongod was
found. Compass is a client. A hypervisor was reported, but the CPU
virtualization flags were inconclusive. Do not change firmware settings
on that evidence. TCP ports 27017–27019, 37017 and 47017 had no listener
at inspection. Recheck availability before each run.

Prefer a pinned MongoDB Community 8.0 Linux container on an approved
isolated Linux runner if available. Docker Desktop is not ready here.
For this Windows host, propose a verified native Windows x64 Community
binary in a disposable directory without installing a persistent service.
Recheck the [8.0 release notes](https://www.mongodb.com/docs/v8.0/release-notes/8.0/)
and artifact checksum before selecting the exact patch. The reviewed
candidate is 8.0.40. [Mongoose compatibility](https://mongoosejs.com/docs/compatibility.html)
covers 9.13.4 with MongoDB 8.x. Verify AVX and platform support in the
actual runner. [MongoDB Windows requirements](https://www.mongodb.com/docs/v8.0/tutorial/install-mongodb-on-windows/)
exclude direct installation within WSL. If revisiting Docker Desktop,
verify [system requirements](https://docs.docker.com/desktop/setup/install/windows-install/)
and [license eligibility](https://docs.docker.com/subscription/desktop-license/).
Review [Community Server licensing](https://www.mongodb.com/legal/licensing/server-side-public-license/faq).
Allow roughly 2 GiB for a small test server and 5–10 GiB of scratch disk
as planning allowances. Check memory headroom before parallel builds.

1. Keep the default Vitest port-1 fixture and connection block intact.
   Use a separate opt-in runner and isolated process with an allowlisted
   environment, no dotenv loading, inherited URIs or Atlas credentials.
   Deny external network egress and reject remote, SRV or fallback targets.
2. Generate a UUID, private temporary storage and per-run credentials.
   Use a new single-member replica set and one test database per disposable
   instance named openmed_isolated. Tie process, replica-set name, storage
   and fixture ownership to the UUID. Bind native access only to loopback.
   For containers, share a private network namespace for database and
   runner with no published ports or external routes. Keep TLS validation
   intact. Separate setup permissions from the test application identity.
3. Check test mode, exact loopback endpoint, expected process or container
   identity, empty run storage and unique replica-set identity. Wait for
   writable primary with a deadline, check ping, member list, driver database
   name and run ownership before DDL or fixtures. Refuse unexpected state.
   A name match alone never authorizes access. Disable automatic DDL.
4. Only after approval, explicitly provision the reviewed test manifest
   and synthetic fixtures. Capture sanitized outcomes with server build,
   driver version, run ID and test counts. See the matrix in PROJECT_PROGRESS.md.
5. In finally, end sessions and disconnect. Stop only the owned process or
   container. Dispose only of verified run-owned temporary resources.
   On ambiguity stop cleanup and report the orphan. Never drop an existing
   database or collection. A single member cannot demonstrate failover.

Next approval covers the persistence boundary, runner selection and
separately scoped software and test operations. Do not start services,
install packages, access Atlas or begin Phase 04 on this proposal alone.

Steps 3.3–3.5 passed final offline review including 276 Vitest tests,
API typecheck, lint, build and all regression groups. There are 31 declared
collections through Step 3.5. No live database work is authorized.

Open `C:\Projects\openmed-cms` on Windows. Repository
[atikurr/openmed-cms](https://github.com/atikurr/openmed-cms.git).
Read [AGENTS.md](../AGENTS.md) and [progress](PROJECT_PROGRESS.md).
Check Git status and history before proceeding.
Phase 02 is accepted (10/10). Phase 03 has eight offline steps reviewed and isolated testing pending.
Step 3.2 is complete. Query updates and bulk writes are blocked.
Review apps/api/src/modules/auth and tests/unit/auth.test.ts in the API
workspace against [the database contract](DATABASE_ARCHITECTURE.md).
At Step 3.2 all 165 Vitest tests, three regression suites and static/build checks
passed. See PROJECT_PROGRESS.md for coverage and offline limits.
The eight models include embedded recovery codes. No live connection,
index deployment, seed, API, cryptographic service or account creation
was performed. Reserve runtime enforcement for Phase 04. Continue only within authorized scope. Preserve the 21 approved block labels.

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
In Phase 02 the 55 Vitest tests, all three regression suites, Newman run and static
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
