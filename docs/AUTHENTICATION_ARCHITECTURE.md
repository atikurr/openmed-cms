# Administrator authentication

## Pages access in the disposable application

Pages reuse the authenticated session validator and session-bound CSRF
state. The write transaction resolves the principal again and locks the
account. No new login mode, cookie, grant or production switch exists.
Read requires pages.read. Editing additionally requires pages.edit.
Publication and withdrawal additionally require pages.publish.
The isolated public read returns a validated live snapshot only.

## Batch C local security boundary

The default server has no authentication routes. The disposable factory
uses the actual Express pipeline and mounts the following paths under
/api/v1/auth before the fallback handlers. Operational OpenAPI stays unchanged.
The separate HTTPS router harness remains as a regression check.

Only the test runner passes a strict in-memory configuration with mode
disposable, exact origin http://localhost:3000, a fresh 32-byte key and
positive key version. No environment switch, real secrets or fallback key.
Before use require test mode, matching CORS, loopback peer, verified owned
process, direct client, port 37017, openmed_isolated and unique replica ID.
The development cookies openmed_dev_pre and openmed_dev_session are
HttpOnly, Lax and host-only at /. Only this localhost flow permits HTTP.
The default API at http://localhost:5000 does not enable these routes.
Supertest uses ephemeral ports. Do not run untrusted apps on the same host.

Use one process. An in-memory restart loses CSRF proof, so retrieve a
new token. For multiple workers use a shared atomic digest store with TTL,
rotation and revocation, plus distributed throttling. Fail closed on outage.
Before production rotate keys via managed version selection, authenticated
rewrapping and verification before retiring older versions. Require HTTPS
and Phase 20 browser and trusted proxy tests.

- GET /csrf issues a synchronizer token. Require the exact configured
  Origin even on bootstrap. Bind the SHA-256 digest to a random HttpOnly
  pre-session cookie or a validated session. Send X-CSRF-Token
  on mutations, never in URLs. Rotate on retrieval and bootstrap again after
  MFA. The bounded in-process store (4096 entries, ten minutes) requires shared
  state for multiple workers. Verify browser Origin behavior first.
- POST /login throttles and verifies credentials. Recheck status, version,
  password and permissions in a transaction. Bind a three-minute challenge
  to the browser, account and credential state. Limit attempts to five.
  Password success alone grants no resource access.
- POST /mfa/enroll confirms the initial secret. POST /mfa/totp and
  /mfa/recovery finish subsequent challenges. Protect enrollment material
  with no-store. Never send secrets to external QR services.
  OTPAuth 9.6.0 uses a random 20-byte secret, SHA-1 TOTP, six digits,
  30-second steps and one adjacent step either way. Reject reused steps.
  Inject a separate versioned 32-byte AES-256-GCM key with random 12-byte
  nonce, 16-byte tag and account/version binding. Only ephemeral keys are
  used here. Deployment needs managed keys, rotation and rewrapping.
- Consume the challenge, record audit and issue the session atomically.
  Display six high-entropy recovery codes once. Store Argon2id hashes.
  Recovery consumes one code and revokes prior sessions. It cannot prove
  recent TOTP. POST /mfa/regenerate requires recent authentication and fresh
  TOTP, replaces the set and revokes sessions. Replacement, removal and
  administrative recovery remain blocked pending approved recovery policy.
- GET /me and /sessions expose safe views. DELETE /sessions/:id enforces
  ownership. POST /logout and /logout-all revoke server state and clear
  cookies. Keep forgot/reset endpoints offline pending approved delivery.
- The disposable operator accepts synthetic identities only, checks the
  system role and explicit activation, preserves existing accounts and
  audits transactionally. Interactive password input uses a muted TTY
  with confirmation. Tests inject synthetic input. No real provisioning.

Resolve active roles and permissions on each request without caching.
Reject deleted, disabled, unknown or inconsistent roles. Custom roles may
only combine pages.read, pages.edit, media.manage and seo.manage.
Trusted repositories must supply object scope, approval and assignment.
Require note authorship and assigned leads for support. Never authorize
security changes via public settings. Serialize protected changes through
the system role version. Reject self-elevation and loss of the final active
Super Admin. Invalidate affected sessions and audit membership changes.
Future sensitive operations require recent TOTP, explicit resource approval
and mandatory audits. No general role-management API exists.

## Historical Batch A boundary

Steps 4.1 and 4.2 provide the module and Argon2id utilities. Step 4.3
provides disposable preparation only. Step 4.4 provides an internal
credential check and a closed HTTP contract. There is no public
registration, real provisioning command or working login endpoint.

The intended POST /api/v1/auth/login receives exactly email and password.
The application router and OpenAPI omit it. An ordinary valid request
currently reaches the application's 404 handler. Only a test harness
mounts createAuthRouter. It uses the existing IP limiter (10 requests
per 15 minutes), strict validation and centralized error envelopes.
Invalid structure produces 400. A dependency failure produces 503.
Both a denied attempt and a verified password end at the same 401.
There is no positive HTTP DTO, cookie, challenge, token or redirect.
The internal decision is a literal string and must never grant authority.

## Trust boundaries and lifecycle

- Keep the global middleware chain and server-generated request ID.
  Apply global and authentication limits before expensive work. Retain
  no-store, generic errors, header and body exclusion and safe route names.
  Do not enable Swagger in production by default.
- Normalize email as in User. The repository selects the account ID,
  status, email verification and password change timestamps, plus the
  hidden hash and credential version. Keep this read internal. The
  service requires active status, both timestamps and a positive safe
  credential version. Recheck state and version before future issuance.
- A missing or unsupported credential uses a process-local random dummy
  hash. Timing can still vary with database access, load and hash policy.
  Do not permanently lock accounts based on untrusted traffic. Review
  trusted proxies, distributed throttling and abuse monitoring before launch.
- Store a failed login attempt while completion is unavailable. A successful
  login_history.password_check audit event only records the password stage.
  Reference the attempt ID even for unknown accounts. Write both events in
  one transaction. Failure denies access. Never include input, hashes,
  headers, tokens or raw exceptions. Only validated checks enter this
  path. Edge rejections continue through the existing safe HTTP logger.
  Production append-only permissions and retention approval are pending.

## Password policy

Use @node-rs/argon2 2.2.2 (MIT), pinned with the matching Windows x64
MSVC prebuilt binary. npm metadata links the napi-rs/node-rs repository,
registry signatures and wrapper SLSA provenance. The npm advisory query
returned no entries for either exact package. This does not certify the
entire native supply chain. Node 22.23.3 and TypeScript 5.9.3 were tested
without installing compilers or changing allowed builds.

Use Argon2id v19, 32 MiB, three passes, one lane, automatic random
16-byte salts and a 32-byte output in PHC format. This exceeds the
[OWASP minimum](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
Accept 15–128 Unicode scalar values up to 512 UTF-8 bytes. Reject unpaired
surrogates. Preserve whitespace, case and normalization. Never truncate.
Only the reviewed PHC lengths and cost profiles may enter native verify.
A verified 19 MiB two-pass record needs upgrading. Preserve 64 MiB
three-pass records. Invalid records cannot authorize a rewrite. Perform
future upgrades only after full verification with concurrency control.

Cap native operations at two per process. Saturation fails closed. On the
Windows development machine three sequential synthetic hashes took
31/35/34 ms and verifies 36/38/31 ms. Process RSS started at 38 MiB and
peak process memory reported 171 MiB. Size production workers separately.

## Provisioning and proposed permissions

Only the owned test replica accepts disposable-only requests for synthetic
@example.test identities. Require an approved system role with zero grants.
Preserve existing identities. Create a disabled user and users.prepare
audit event atomically. Explicit activation is rejected. No real bootstrap
is authorized. Before real provisioning require independently approved
identity, verified infrastructure, a reviewed operator-only command with
no-echo interactive input, an approved matrix, MFA enrollment and
explicit activation. Never accept passwords via arguments, logs, chat or seeds.

## Approved permission matrix V2.0

Only disposable fixtures receive grants. The key prefix is the exact resource
and its suffix is the action. Enforce object scope in addition to the key.
Use the six existing slugs. SA = super-admin, AD = administrator,
CE = content-editor, SEO = seo-manager, SM = sales-manager and
SP = support-agent. An empty assignment denies everyone, including SA.
Custom roles also start with no grants. Require separate business approval
before granting them permissions.

| Permission | Roles | Scope and sensitive data | Required audit |
| --- | --- | --- | --- |
| users.read | SA, AD | Managed identities only, minimum profile, no credentials | Account view |
| users.manage | SA | Approved targets, no self-elevation or last SA removal | Account or role membership change |
| roles.manage | SA | Reviewed custom roles, protect system roles | Grant or denial diff |
| audit.read | SA | Restricted redacted event views | Audit access and filters by category |
| pages.read | SA, AD, CE, SEO | Assigned site, drafts only where assigned | Draft access |
| pages.edit | SA, AD, CE | Assigned drafts, no published mutation | Revision edit |
| pages.publish | SA, AD | Approved revisions only, check embargo | Publish or rollback |
| media.manage | SA, AD, CE | Authorized folders, respect private assets and usage | Upload, private access or deletion |
| themes.manage | SA, AD | Assigned site, validated tokens | Activation or rollback |
| menus.manage | SA, AD | Assigned site, approved links | Navigation revision |
| settings.manage | SA, AD | Public configuration only, exclude credentials | Setting keys changed |
| forms.manage | SA, AD | Definitions only, no submission data | Form version change |
| leads.read | SA, SM, SP | Team scope for SM, assigned only for SP, minimize PII | Record access |
| leads.assign | SA, SM | Team and permitted recipients only | Assignment change |
| leads.update | SA, SM | Team pipeline fields only, protect consent | Status or priority change |
| leads.export | SA | Blocked pending approved consent and export controls | Attempt and outcome |
| notes.manage | SA, SM, SP | Team or assigned lead, author edits only, no medical records | Note access or change without content |
| news.publish | SA, AD | Reviewed articles and ticker, protect embargo | Publication change |
| campaigns.manage | SA, AD | Assigned approved copy, no executable payloads | Campaign state change |
| seo.manage | SA, AD, SEO | Authorized resources only, approved canonical targets | Metadata change |
| knowledge.approve | SA | Blocked pending knowledge governance | Attempt and outcome |
| chatbot.manage | SA | Blocked pending budget and provider approval | Attempt and outcome |

Log request ID, actor where known, outcome and resource reference only
within the approved audit schema. No private values or raw diffs.

## Historical Batch B internal lifecycle

The factory checks the disposable runner flag, test mode, captured client,
loopback, port 37017, exact database, direct connection, UUID replica and
the runner's ownership callback. Only active, verified, password-initialized,
role-free synthetic accounts qualify. The optional immutable assurance
field accepts only synthetic-mfa. It simulates a completed gate exclusively
inside this harness. It cannot prove MFA. No production session issuer,
permission decision or administrator session exists.

- Use 32 random bytes, canonical base64url encoding and SHA-256 lookups
  for both types of bearer token. Never persist plaintext tokens. Only
  internal issuance and rotation pass the raw value to cookie transport.
  Never use web storage. Remember-me is disabled.
- Check revocation, user state, credential version, assurance and both
  deadlines per access. Idle is 30 minutes, absolute is 12 hours.
  Refresh at most once per minute, so idle expiry can precede a precise
  sliding deadline by up to one minute. Never extend absolute expiry.
  Rotation replaces a digest on the same record in a retryable transaction.
  At five active sessions reject additional issuance. Session views expose
  only ID and timestamps. Resolve ownership from the current token.
- The production cookie is __Host-openmed_session over HTTPS. Set Secure,
  HttpOnly, SameSite=Lax, Path=/, no Domain and the earliest applicable
  expiry. Clear with matching attributes. Only development HTTP loopback
  uses openmed_dev_session without Secure. Prefer one public origin with
  /api reverse proxied. Same-site HTTPS subdomains need exact credentialed
  CORS and browser testing. Unrelated hosting domains may block Lax cookies.
  Reject invalid production origins, constrain proxy hops and enforce TLS
  at trusted ingress. SameSite alone does not supply CSRF protection.
- Logout revokes current or all sessions before clearing. Missing and
  previously revoked tokens return the same success. Separate services
  handle owned IDs, other sessions and internal suspension or compromise.
  No cross-account administrative route exists. Later account changes
  must call invalidation and prevent stale credentials from returning.
- Use a 15-minute single-use reset. New issuance invalidates previous
  pending tokens. Only a synthetic ResetDelivery adapter receives a link,
  built from the fixed trusted test origin using a fragment. Never derive
  the origin from request headers. Compensate a delivery error by invalidating
  that digest. Unknown, ineligible and eligible requests share a receipt.
  Timing and transport failures may still differ. Before activation use a
  reviewed asynchronous delivery boundary, bounded retries, reconciliation
  of failed compensation, no-referrer policy, immediate fragment removal
  and no third-party scripts, analytics or URL logging on reset pages.
- Validate and hash the password outside transaction retries. Recheck
  eligibility and expiry, consume pending tokens, save the hash and change
  timestamp, increment credential version, revoke sessions and audit in one
  transaction. Preserve MFA state. Never log in automatically.

### Unmounted POST contracts under /api/v1/auth

| Path | Input | Harness result |
| --- | --- | --- |
| /logout | Current cookie | Generic 200 and clear |
| /logout-all | Current cookie | Generic 200 and clear |
| /forgot-password | Strict email | Generic 202 |
| /reset-password | Strict token and password | 200 and clear or generic 400 |

Reset routes share the existing five-per-hour IP policy. No route is
registered in the application or OpenAPI. Keep login and these contracts
closed pending RBAC, CSRF, MFA, deployment review and end-to-end security
tests. Real provisioning and delivery need separate approvals.

## Pre-integration requirements and threats

- 4.9–4.12 require default-deny granular RBAC, origin checks and
  session-bound CSRF tokens for state changes including login protections.
  Enforce MFA before sessions. Encrypt TOTP material with externally
  managed versioned keys, verify enrollment, prevent replay and atomically
  consume hashed recovery codes. Audit enrollment and recovery without
  secret values. Test races, outages, revocation, CSRF and permissions.
- Keep unfinished flows unmounted until security review and approval.
  Keep encryption keys, database credentials and real operator inputs out
  of the repository, frontend, API responses, logs and test reports.

## Phase 05 authorization and browser state

The frontend validates /me against a strict DTO. Unknown, missing, empty
or duplicate grants fail closed. The web contract test compares all keys
with the explicit server catalog. Only server-resolved effective grants
reach workspace navigation. There is no grant derived from a role label.
Permission checks support one, all or any known keys. Current navigation
uses one key per mapped item. Account routes require the authenticated
owner and remain independent of business grants. Disabled, deleted and
invalid roles fail server resolution. Role assignment transactions advance
credential version and revoke sessions.

Hiding a control provides no authorization. Future business pages must
check access before rendering and require a fresh backend object policy
for every request. Do not expose protected counts through page props.
No business routes were added. The only persistent frontend preference
is appearance. No account permissions are stored as browser authority.

## Phase 05 Batch B Next.js contract

The disposable runner starts Next development on localhost:3000 and
Express on localhost:5000, both bound to IPv4 loopback. Direct credentialed
browser requests preserve the browser's Origin on the cross-port CSRF GET.
Host-only cookies are shared across ports on localhost. Never run untrusted
services on the same host. A general BFF would require extra cookie and
Origin handling. No arbitrary proxy or Domain attribute is used.

The server-only entry requires development, the disposable child marker
and IPC. Every protected render checks one syntactically valid HttpOnly
session via a fixed loopback GET /api/v1/auth/me. Only the selected cookie
is forwarded. Redirects are rejected, cache is no-store and React request
memoization is per render. Express enforces MFA, expiry, account status,
version, roles and revocation. Do not deploy this test topology. Separate
API hosts cannot supply a host-only cookie to Next. Review a same-origin
gateway and trusted Origin checks before production.

The browser keeps challenge state only in memory and refreshes CSRF before
each authenticated mutation. Never retry a mutation automatically. Stale
sessions fail closed. An exact-origin rejected CSRF bootstrap clears a
confirmed inactive cookie. GET sessions adds current to each safe record.
Deleting the active session also clears its cookie. No persistence changes.
Cross-tab messages invalidate views without credentials. Visibility and
history restoration recheck the actor. This is not real-time revocation
delivery to idle tabs. The backend remains authoritative on every request.
No email transport or operational reset action is enabled.

Use fetch with credentials set to include, JSON bodies and no-store.
Store proofs and CSRF values in memory only. Never persist authentication
material in web storage, analytics, URLs or logs. Wait for GET /me before
showing protected navigation. Navigation visibility grants no authority.

1. Redirect /wp-admin to /admin/login. Get data.csrfToken from GET /csrf.
   Send it as X-CSRF-Token. POST /login accepts only email and password.
   A 202 returns data.id and data.proof. An initial data.secret requires
   /admin/mfa/enroll with local QR generation. Otherwise show /admin/mfa.
2. POST { id, proof, code } to /mfa/enroll, /mfa/totp or /mfa/recovery.
   Display returned data.recoveryCodes once when present. Discard proof
   and enrollment material. Bootstrap CSRF again with the new cookie.
3. GET /me returns data.id, roles, permissions and recent. Load
   /admin/dashboard and /admin/profile only after authentication.
   /admin/security uses GET /sessions for safe IDs and activity/expiry
   times. DELETE /sessions/:id revokes an owned session. POST /logout or
   /logout-all then clear client state. Regeneration requires fresh TOTP
   and signs out the user.
4. On 401 clear stale state and request authentication. For 403 distinguish
   forbidden access from invalid CSRF. Refresh proof without blindly
   replaying writes. Respect 429 cooldowns. Show generic 5xx errors with
   request ID. Keep /admin/forgot-password and /admin/reset-password
   inactive until provider approval. These two screens only explain unavailability.

## Operator and reset delivery readiness

Before any real provisioning require separate owner approval for identity,
target and activation. Independently attest infrastructure, review grants,
use a private TTY with hidden double entry, verify audit commit and require
MFA before privileges. Stop on conflicting records. No command-line secrets.
The present disposable operator cannot provision real accounts. Injected
password tests do not verify physical console echo.

Check existing business SMTP first for transactional use, TLS, quotas,
bounce handling and pricing. Availability is unknown. Published options
reviewed on 2026-12-14 include [Resend](https://resend.com/pricing)
(3,000 free per month, 100 per day) and
[Brevo](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans)
(300 free per day, Starter from USD 9/month). Verify domain authentication,
privacy and delivery before choosing. Disable tracking for reset messages.
Delivery failure invalidates only the failed pending digest and audits the
failure. No provider is configured.
