# OpenMed CMS handover

## Current checkpoint | Phase 06 Batch B

Phase 05 synchronized at 63ebccfcdd22d60b02b204f0e0449b7abd33f36a.
Batch A synchronized at 1d00fcb01caa300f2906a10fe6933bbaa0f58b9a.
Keep the local launcher and Batch B unstaged. Read [CMS content](CMS_CONTENT_ARCHITECTURE.md)
and the current verification record before continuing. Keep Step 6.9 and
all later work pending authorization. Preserve all operational restrictions
from the Phase 05 handover below.

Preserve the real GET readiness gate,
the independent Pages runner and existing authentication assertions.
Wait for owner review before staging work or starting the next batch.

Keep the 100-request limit unchanged. The full-stack command now runs
restricted Pages assertions alongside restricted catalog assertions in a
fresh fixture. The original mixed catalog run returned 429. See
DATABASE_OPERATIONS.md for review instructions. Keep the original SVG
pending asset delivery. Review the development /wp-admin diagnostic
before deployment. No real admin, Atlas access or live publication.

## Phase 05 checkpoint

Phase 05 is technically accepted in isolation. See PROJECT_PROGRESS.md for evidence and
ADMIN_DASHBOARD_ARCHITECTURE.md for the six-role matrix. No new packages
or business routes were needed. The full-stack suite requires exclusive
use of localhost ports 3000, 5000 and the isolated MongoDB port 37017.
Never reuse another server, stop unrelated processes or send test
credentials to an unverified API. Keep the owned runner separate from
builds. The Edge login screenshots contain empty disabled fields only.

Final checks passed after the screenshot and profile test corrections.
Keep operational activation separately blocked. Phase 06 steps 6.1–6.4
are authorized locally only after Git synchronization. Retain revision
integrity before enabling writes. Later steps are outside this approval.

## Phase 05 Batch B — historical checkpoint

Batch B was finalized as c72e25978fe231ceeda74318f21d96764501d174. See
ADMIN_DASHBOARD_ARCHITECTURE.md for the isolated browser procedure and
PROJECT_PROGRESS.md for current evidence. Use only the guarded runner.
Run test:database and test:full-stack separately. The full-stack suite
uses actual Express, Next.js and Edge. A previous cold startup exposed
a temporary directory lock. Cleanup now retries and final runs passed.

Ordinary sign-in and production authentication remain disabled. Preserve
the fixed login redirect, server guards, current-session cookie clearing
and rejection of stale cookies without replaying mutations. Profile edits,
real metrics, production security infrastructure, real provisioning and
email delivery remain pending. No changes to RBAC grants or indexes.
Steps 5.9 and 5.10 were subsequently authorized for local work. Phase 06 is outside this scope.

## Phase 05 Batch A — accepted

Phase 04 was accepted for isolated use and pushed as
98555fec2450357ca0762ee5bc7e7d60617b7327. Local and GitHub main matched
with a clean tree before Batch A. The final disposable run verified 41
collections, 82 explicit indexes, 41 automatic indexes, MFA, scoped RBAC,
session revocation, transactions and cleanup. Shutdown returned zero.
Production authentication and all external operational gates remain pending.

Steps 5.1–5.5 are accepted for design preview only. See
[Admin dashboard architecture](ADMIN_DASHBOARD_ARCHITECTURE.md).
Only /design-preview in development renders the shell. No user is signed in.
Fresh format, typecheck, lint, build, tests, coverage, test static checks,
23 regression checks and whitespace checks passed. API 486/486, web 4/4.
API coverage remains 91.25% statements, 86.69% branches, 93.27% functions,
93.40% lines. Edge passed nine widths and production route denial.
Batch B may begin after synchronization. Keep Batch B unstaged.

## Phase 04 local Express integration — technically accepted

Batch C was reviewed, committed and pushed as
a887e956338f2123247befedfebaf676e799f87a after 483 offline tests and a
successful disposable run. Remote and local main matched with a clean tree.
The owner accepted the disposable integration boundary on 2026-12-14.

Final fresh checks passed for format, typecheck, lint, build, 486 Vitest
cases (432 unit and 54 HTTP), coverage, 23 regression checks, test typecheck,
test lint and Git whitespace. Statements 91.25%, branches 86.69%, functions
93.27%, lines 93.40%. New local activation paths are exercised separately
in the real database runner, outside offline coverage. Physical TTY input,
real browser cookies and reverse proxy deployment remain unverified.

Technical acceptance covers only isolated application
integration, including mandatory MFA, server-side sessions, scoped V2.0
authorization, CSRF, synthetic provisioning and synthetic reset delivery.
Normal startup remains disabled. Require separate approvals for delivery,
provisioning, recovery, managed keys, shared state, distributed throttling,
deployment and production activation. Production HTTPS, trusted proxy and browser verification remain pending.
See AUTHENTICATION_ARCHITECTURE.md for the frontend contract and operator
procedure and DATABASE_OPERATIONS.md for integration evidence.

## Phase 04 Batch C — historical verification

Batch B was pushed to main as f56451761cd7bd4658c48939444bbba67f38b0af.
The tree was clean before Batch C. The following results precede final review.

- 4.9 implements V2.0 explicit grants, live resolution, scoped resource
  policies and transactional administrator changes in disposable fixtures.
- 4.10 protects pre-session and session mutations with synchronizer tokens.
- 4.11 implements TOTP enrollment, verification and one-use recovery.
  Removal and administrative recovery remain disabled.
- 4.12 local checks passed. See AUTHENTICATION_ARCHITECTURE.md for
  the exact matrix, routes and trust boundaries. The main application
  exposes no authentication endpoints. The isolated router is functional.

Fresh checks passed for formatting, typecheck, lint, build, tests, coverage,
23 regression checks, dedicated test typecheck and lint, and Git whitespace.
Vitest passed 481 (430 unit, 51 HTTP), including 71 new cases.
Disposable MongoDB assertions are separate. See DATABASE_OPERATIONS.md
for concurrency, TTL, manifest and cleanup evidence.

| Offline metric | Batch B | Batch C |
| --- | ---: | ---: |
| Statements | 80.73% | 91.99% |
| Branches | 79.60% | 87.38% |
| Functions | 82.26% | 94.00% |
| Lines | 82.22% | 94.30% |

Line coverage reached 100% for auth.audit, session.service and reset.service,
94.11% for session.repository and 95.23% for provisioning. Offline gaps
include invalid internal IDs, session capacity during MFA, some account
denials, conflicting preexisting grants and the interactive TTY prompt.

Proposed boundary for owner approval: accept local security integration
separately from activation. Require managed MFA keys, reviewed recovery,
approved provisioning targets, email delivery, shared limits and CSRF
state, browser HTTPS and proxy checks before operational rollout.
No real administrator, Atlas access or Phase 05 work is authorized.

## Phase 04 Batch B — finalized

Batch A was committed and pushed as b28d2d66c4ae8ef8ef0f3ac61898edc15b89f67b.
Local and remote main matched and the tree was clean before Batch B.
The following evidence records the pre-integration baseline.

- 4.5 has a disposable-only session service, five-session limit, rotation,
  ownership, 30-minute idle and 12-hour absolute expiry. Real MFA is absent.
- 4.6 cookie configuration passed local transport tests. Verify browser,
  origin and trusted proxy deployment before activation.
- 4.7 current, all, other and specific owned revocations passed. Logout
  remains unmounted pending CSRF. Account event integration is pending.
- 4.8 synthetic delivery, expiration and atomic reset passed. No real
  mail provider, public reset endpoint or automatic login exists.
- 4.3 and 4.4 remain partial. Review the exact 22-key proposal in
  [Authentication architecture](AUTHENTICATION_ARCHITECTURE.md) before
  authorizing 4.9–4.12. No permissions were granted.

Verification on 2026-12-14 used zero Turbo cache hits. Formatting,
typecheck, lint, build, dedicated script/test checks and whitespace passed.
Vitest passed 410/410 with all 381 prior tests plus 15 unit and 14 HTTP
cases. All 23 regression checks passed. The original server lifecycle test
matches HEAD. Authentication HTTP harnesses use mocks and no public router.

| Offline metric | Batch A | Batch B |
| --- | ---: | ---: |
| Statements | 90.86% | 80.73% |
| Branches | 86.87% | 79.60% |
| Functions | 90.86% | 82.26% |
| Lines | 91.98% | 82.22% |

Database operations run outside Vitest. Offline line coverage is low in
session.service (3.12%), session.repository (5.88%) and reset.service
(7.93%). No coverage exclusions or thresholds were changed. Separate
MongoDB 8.0.40 assertions passed for concurrency, revocation, audit rollback,
expiry and synthetic reset delivery. The deployment contained 41 model
collections, 82 explicit indexes and 41 automatic indexes. Seeds stayed
30 eligible and seven deferred. Shutdown exited zero and storage was
removed. See [Database operations](DATABASE_OPERATIONS.md) for boundaries.

## Earlier milestones

Phase 03 finalized in 8a9c43389448fbba6e363326862b31586afac0dd.
Remote main matched local HEAD and the tree was clean before Batch A.
Four of 23 phase milestones reached under the existing counting convention.

## Phase 04 Batch A — finalized

Read [Authentication architecture](AUTHENTICATION_ARCHITECTURE.md).
Steps 4.1 and 4.2 are implemented locally. Steps 4.3 and 4.4 are partial.
Only disposable disabled provisioning is available. The main app returns
404 for the proposed login path. No permission grants, sessions or cookies.
Final review verified both npm integrity pins and repeated the disposable
suite with invalid authorization and identity cases. Simulated audit failure
rolled back login history and account creation in separate transactions.
The runner exited zero and removed its storage. Steps 4.3 and 4.4 remain partial.

Fresh pnpm verification passed formatting, both apps' typecheck, lint
and build, Vitest 381/381 (358 retained, 18 new unit and five new HTTP
tests), coverage, all three regression scripts, dedicated test typecheck
and lint and whitespace checks. Turbo reported zero cache hits.
HTTP contract tests use mocked credential reads and audit writes.
Offline coverage includes the new service files but excludes the separate
database process. In particular auth.audit.ts had zero offline line
coverage and provisioning.ts had 42.3%. See disposable evidence below.

| Metric | Phase 03 | Batch A |
| --- | ---: | ---: |
| Statements | 92.45% | 90.86% |
| Branches | 88.35% | 86.87% |
| Functions | 92.34% | 90.86% |
| Lines | 93.40% | 91.98% |

The separate Windows database suite passed. It verified role and target
rejections, blocked activation, a hashed disabled account, repeat
preservation, actual password-only decisions and correlated history and
audit records. A simulated audit save failure triggered real transaction
rollback. The active fixture had no roles. The final run repeated the
manifest, seed, unique, partial, transaction, snapshot and projection
checks. TTL observations were 57,191 and 57,192 ms. Shutdown exited zero
and removed owned storage. No Atlas access or real provisioning occurred.

## Phase 03 evidence

Phase 03 is complete at the approved persistence boundary. The final
runner review strengthened spawn failure handling and storage cleanup.
The repeat suite passed with TTL observations of 57,182 and 57,184 ms,
exit zero, successful cleanup and all three regression scripts passing.
See Git history for the integration milestone following c02fd29. See [Database operations](DATABASE_OPERATIONS.md)
for setup, safety checks, artifact hashes and the separate test command.

MongoDB Community 8.0.40 passed the disposable suite on Windows x64.
Verified 41 collections, 82 explicit and 41 automatic indexes, duplicate
keys, partial filtering, TTL, transactions, sensitive projections and
immutable snapshots. Seeds inserted 30, preserved all 30 on repeat and
deferred seven. Initial bootstrap privileges required correction. The
final process exited zero, released port 37017 and removed its run data.
No Atlas, real business data, migrations or persistent services were used.

Fresh formatting, typecheck, lint, build, 358 offline tests, regression
scripts, dedicated test checks and whitespace checks passed. Coverage
remained 92.45% statements, 88.35% branches, 92.34% functions and 93.40%
lines. The separate database suite is excluded from these counts.

Phase 04 owns session rotation, revocation and atomic reset and MFA
recovery consumption. Phases 06–07 own publishing concurrency, Phase 08
theme activation, Phases 06–11 reference integrity and Phase 11 lead
idempotency. Verify audit grants in Phase 17, representative workloads
in Phases 18–19, migration locks, recovery, backup and restore in Phase 20.

## Previous checkpoints

Steps 3.3–3.5 passed final offline review including 276 Vitest tests,
API typecheck, lint, build and all regression groups. There are 31 declared
collections through Step 3.5. No live database work is authorized.

Open `C:\Projects\openmed-cms` on Windows. Repository
[atikurr/openmed-cms](https://github.com/atikurr/openmed-cms.git).
Read [AGENTS.md](../AGENTS.md) and [progress](PROJECT_PROGRESS.md).
Check Git status and history before proceeding.
Phase 02 is accepted (10/10). Phase 03 has eight offline steps reviewed and isolated persistence verified.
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
