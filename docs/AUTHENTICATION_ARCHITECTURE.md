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

The following catalog proposals are unapproved. No grants are written.
Default deny, including custom roles. Check object scope and permission
at the service boundary. Never bypass protected system roles, change
approval, least privilege or last-active-Super-Admin safeguards.

| Role | Candidate permission keys |
| --- | --- |
| Super Admin | users.read, users.manage, roles.manage, audit.read |
| Administrator | users.read, pages.read, pages.edit, pages.publish, media.manage, themes.manage, menus.manage, settings.manage, forms.manage, news.publish, campaigns.manage |
| Content Editor | pages.read, pages.edit, media.manage |
| SEO Manager | pages.read, seo.manage |
| Sales Manager | leads.read, leads.assign, leads.update, notes.manage |
| Support Agent | leads.read, notes.manage within assigned scope |

Keep leads.export, knowledge.approve and chatbot.manage unassigned pending
separate review. Super Admin is not an implicit grant of every capability.

## Later steps and threats

- 4.5–4.8 address fixation, theft and replay. Issue opaque random session
  credentials only after all gates. Persist digests, rotate on privilege
  changes, enforce idle and absolute expiry independent of TTL, compare
  credential versions and revoke on logout, reset and suspension. Use
  Secure, HttpOnly, host-only cookies with reviewed SameSite policy.
  Return generic reset responses, atomically consume expiring reset
  digests and invalidate old sessions. Record sanitized lifecycle events.
- 4.9–4.12 require default-deny granular RBAC, origin checks and
  session-bound CSRF tokens for state changes including login protections.
  Enforce MFA before sessions. Encrypt TOTP material with externally
  managed versioned keys, verify enrollment, prevent replay and atomically
  consume hashed recovery codes. Audit enrollment and recovery without
  secret values. Test races, outages, revocation, CSRF and permissions.
- Keep unfinished flows unmounted until security review and approval.
  Keep encryption keys, database credentials and real operator inputs out
  of the repository, frontend, API responses, logs and test reports.
