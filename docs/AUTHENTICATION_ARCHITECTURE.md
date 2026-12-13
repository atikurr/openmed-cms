# Administrator authentication

## Batch A boundary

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

## Proposed permission review for Batch C

No assignments have been applied. The key prefix is the exact resource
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
| pages.read | AD, CE, SEO | Assigned site, drafts only where assigned | Draft access |
| pages.edit | AD, CE | Assigned drafts, no published mutation | Revision edit |
| pages.publish | AD | Approved revisions only, check embargo | Publish or rollback |
| media.manage | AD, CE | Authorized folders, respect private assets and usage | Upload, private access or deletion |
| themes.manage | AD | Assigned site, validated tokens | Activation or rollback |
| menus.manage | AD | Assigned site, approved links | Navigation revision |
| settings.manage | AD | Public configuration only, exclude credentials | Setting keys changed |
| forms.manage | AD | Definitions only, no submission data | Form version change |
| leads.read | SM, SP | Team scope for SM, assigned only for SP, minimize PII | Record access |
| leads.assign | SM | Team and permitted recipients only | Assignment change |
| leads.update | SM | Team pipeline fields only, protect consent | Status or priority change |
| leads.export | None | Blocked pending approved consent and export controls | Denied export |
| notes.manage | SM, SP | Team or assigned lead, author edits only, no medical records | Note access or change without content |
| news.publish | AD | Reviewed articles and ticker, protect embargo | Publication change |
| campaigns.manage | AD | Assigned approved copy, no executable payloads | Campaign state change |
| seo.manage | AD, SEO | Authorized resources only, approved canonical targets | Metadata change |
| knowledge.approve | None | Blocked pending knowledge governance | Denied approval |
| chatbot.manage | None | Blocked pending budget and provider approval | Denied change |

Log request ID, actor where known, outcome and resource reference only
within the approved audit schema. No private values or raw diffs.

## Batch B internal lifecycle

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

## Later steps and threats

- 4.9–4.12 require default-deny granular RBAC, origin checks and
  session-bound CSRF tokens for state changes including login protections.
  Enforce MFA before sessions. Encrypt TOTP material with externally
  managed versioned keys, verify enrollment, prevent replay and atomically
  consume hashed recovery codes. Audit enrollment and recovery without
  secret values. Test races, outages, revocation, CSRF and permissions.
- Keep unfinished flows unmounted until security review and approval.
  Keep encryption keys, database credentials and real operator inputs out
  of the repository, frontend, API responses, logs and test reports.
