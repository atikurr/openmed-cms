# OpenMed CMS database architecture

Phase 03 is approved in principle with the owner's corrections. Step 3.1
is complete. Step 3.2 has completed offline authentication schemas.
Sections 3.3–3.8 remain plans. No database objects have been provisioned
by the model work.

## Permanent database safety policy

These requirements apply in every future phase, including maintenance.

1. Isolate development, automated testing, staging and production databases.
2. Use separate production Atlas infrastructure and credentials, restricted network access and least privilege.
3. A matching database name cannot prove infrastructure isolation. Verify the authorized deployment before live access. Stop on ambiguity.
4. Automated tests must never connect to production, even in production-mode simulations.
5. Use only synthetic, non-sensitive test fixtures.
6. Live CRUD verification requires explicit, scope-specific approval and is permitted only on authorized development infrastructure. Never reuse past approval.
7. Limit production database testing to explicitly approved, non-destructive health and monitoring operations.
8. Never run test seeds, temporary CRUD checks, destructive commands or test cleanup against production.
9. Disable automatic collection creation and automatic index creation in production.
10. Require reviewed changes, verified backups, a recovery plan and explicit approval before production migrations.
11. Keep database credentials out of frontend code, Git history, logs, API responses and test reports.
12. Never weaken TLS certificate or hostname validation.
13. Use separate production application and migration identities with distinct permissions.
14. Verify production backups and a successful restore into an isolated environment before launch.
15. Preserve these rules in future phases, handovers, automation and deployment procedures.

### Current enforcement and deployment evidence

| Boundary | Enforced by the current repository | Still requires operational controls |
|---|---|---|
| Target and tests | Configuration rejects conflicting names. Startup and readiness check both handles. Tests use synthetic loopback settings and mock Mongoose. | Provision separate environments. Staging has no dedicated runtime mode. Deny test jobs production credentials and network routes. Verify deployment identity outside the application. |
| Production connection | Explicit name, TLS, certificate checks and disabled autoCreate and autoIndex on the default connection. | Verify Atlas network rules and separate runtime and migration roles. Mongoose settings do not prohibit explicit writes or DDL. |
| Credentials | API-only Turbo dev forwarding, ignored environment files, safe startup errors and allowlisted logging. | Enforce secret handling in CI and deployment, scan history and reports, and rotate exposed secrets. Git ignore rules cannot prevent intentional disclosure. |
| Operations | No migration or seed runner exists in Step 3.1. | Approval gates, production testing limits, destructive operation bans, migration review, backup evidence and isolated restore drills are mandatory policy. They are not automated here. |

## Design boundaries

Keep the existing versioned Express API, strict TypeScript, Zod and Mongoose
modules. Use ObjectId references, UTC dates, bounded strings and arrays,
explicit status enums and timestamps. Audit privileged changes with actor,
resource, request ID and outcome. Never store raw secrets in audit events.
Use optimistic concurrency for mutable drafts and concurrent workflow changes.

| Enforcement point | Responsibility | Evidence before release |
|---|---|---|
| Zod and Mongoose | Reject unknown keys, invalid types, enum values, dates, unsafe URLs, invalid block payloads and oversized input. Apply validators to update paths. | Negative input and update tests |
| MongoDB | Explicit unique and compound indexes, scoped partial indexes, approved collection validators and expiry indexes. A schema declaration alone does not prove an index exists. | Inspect installed definitions and test concurrent conflicts on an isolated target |
| Service layer | Authorize operations, check referenced objects and ownership, prevent cycles and dangling references, enforce transitions, retention and publication rules. Use conditional writes or transactions when operations must be atomic. | Cross-resource, race, rollback and permission tests |

## 3.1 Atlas and configuration (P0)

Use the default Mongoose connection and the owner-confirmed development
database `openmed_cms`. Before connecting, validate the configuration and
reject conflicting URI paths. Verify the selected name on both the Mongoose
connection and driver database handle before reporting readiness. This
checks name selection only. A cluster with the same database name could
still be the wrong infrastructure.

Production requires separate Atlas infrastructure, separate least-privilege
application credentials, restricted network access, verified TLS, reviewed
backups and restore drills. Keep migration privileges separate from runtime
privileges. Never copy production credentials into development or tests.
The previous single-record write approval expired after Phase 02. The
verification collection is outside all application, migration and seed scopes.

### Configuration contract

| Setting | Default | Rules |
|---|---|---|
| MONGODB_URI | Required | Standard or SRV MongoDB URI, parsed offline by the driver. A supplied path must match the selected name exactly. |
| MONGODB_DB_NAME | openmed_cms in development, openmed_isolated in tests | Required explicitly in production. Use 1–63 ASCII letters, digits, underscores or hyphens, starting with a letter or digit. |
| MONGODB_MAX_POOL_SIZE | 10 | Integer from 1 through 100 |
| MONGODB_MIN_POOL_SIZE | 0 | Integer from 0 through the configured maximum |
| MONGODB_SERVER_SELECTION_TIMEOUT_MS | 10000 | Integer from 1000 through 120000 |
| MONGODB_CONNECT_TIMEOUT_MS | 10000 | Integer from 1000 through 120000 |

Use the dedicated settings for tuning. Keep credentials server-side. The
API-specific Turbo dev task passes these six keys via passThroughEnv. The web
task, build, lint and test tasks do not need them. Direct production startup
uses the server environment. Set NODE_ENV explicitly to production there.

Reject system database names and known incompatible environment tags
separated by hyphens or underscores, case-insensitively. Production rejects
the development default even when provided explicitly. Test mode accepts
only the fixed synthetic IPv4 loopback fixture on port 1. The test harness
blocks the normal Mongoose connection or substitutes simulated handles.

Production forces TLS and SRV cannot opt out of TLS. Reject certificate
and hostname bypass options, insecure overrides and global Node certificate
validation bypass. Enable automatic collections and indexes only in
development. Any future live preflight must obtain fresh permission and
override both options to false. Never run the development startup path as
a read-only preflight.

Reject an identity mismatch at startup and attempt disconnection. Readiness
requires state 1 and both matching names. It returns 503 when the handle
is missing or mismatched. Liveness remains independent. This is a state
check, not a database ping. Connection errors use a fixed safe message.

## 3.2 Authentication and authorization (P0)

### Local persistence contract

The models in apps/api/src/modules/auth use ObjectId primary keys and
explicit collections. Mutable records have createdAt and updatedAt.
Events have createdAt only. All index entries below are declarations.
Automatic creation, indexing and command buffering are disabled on these
schemas. Importing them does not open a connection.

| Collection | Fields and relationships | Declared indexes |
|---|---|---|
| users | Trimmed displayName (1–100), lowercase trimmed email (max 254), Argon2id passwordHash, up to 32 distinct roleIds → roles, status (disabled by default, active or suspended), emailVerifiedAt, passwordChangedAt, lastLoginAt, credentialVersion starting at 1 | unique email, (roleIds, status) |
| roles | name, immutable kebab-case slug and isSystem flag, up to 512 distinct permissionIds → permissions | unique slug |
| permissions | Immutable key and isSystem flag, optional description up to 240 characters | unique key |
| sessions | userId → users, tokenHash, credentialVersion, lastActivityAt, idleExpiresAt, immutable absoluteExpiresAt, optional revokedAt and deviceClass | unique tokenHash, (userId, revokedAt, idleExpiresAt), absoluteExpiresAt TTL 0 |
| passwordResets | userId → users, tokenHash, immutable expiresAt, optional consumedAt | unique tokenHash, (userId, consumedAt), expiresAt TTL 0 |
| mfaCredentials | userId → users, pending or verified state, verifiedAt, encryptedTotp, recoveryCodes | unique userId |
| loginHistory | Optional userId → users (required on success), success or failure, failureCategory on failure only, optional deviceClass, UUIDv4 requestId | (userId, createdAt descending), requestId |
| auditLogs | Optional actorId → users, action, resourceType, resourceId (ObjectId), UUIDv4 requestId, success/denied/failure, optional metadata | (actorId, createdAt descending), (resourceType, resourceId, createdAt descending), requestId |

Roles and permissions are shared independently of accounts. The six reserved
definitions are Super Admin, Administrator, Content Editor, SEO Manager,
Sales Manager and Support Agent. Custom roles use other slugs. Permission
keys and audit actions use resource.action with two lowercase snake_case
segments of at most 48 characters each. The audit resource must match.
No roles, permissions or users are provisioned.

Separate session and reset records allow multiple issuances and independent
expiry. Activity cannot precede creation or follow revocation. Idle expiry
must follow activity and cannot exceed the absolute deadline. Reset
consumption must fall within the lifetime, excluding expiry.

MFA material has a narrower read boundary than the user profile. One
enrollment embeds an AES-256-GCM envelope (base64url ciphertext, 12-byte
nonce, 16-byte tag and positive keyVersion) and up to 20 recovery entries
(Argon2id codeHash and optional consumedAt). Embedding supports atomic
single-document consumption and set replacement. Only verified enrollment
can carry codes. Optimistic concurrency is enabled on this document.

Events have separate query and retention needs. Device metadata is limited
to desktop, mobile, tablet or unknown. Failure categories are credentials,
account, mfa, rate_limit or other. Audit metadata allows only channel
(admin or system) and reason (policy, user_request, security or maintenance).
No raw IPs, headers, error text or arbitrary payloads. Approve retention,
reader permissions and controlled disposal separately for each stream.
No retention duration is assumed.

### Enforcement boundaries and Phase 04 obligations

- The strict Zod profile input accepts displayName only. The output parser
  emits only string id and displayName. Use explicit mapping from _id.
  Never bind client payloads to models or accept query operators from clients.
  No public administrator registration. Internal Mongoose types and document
  validation govern storage. Hash and encryption format checks cannot prove
  cryptographic strength or provenance.
- Default selection and normal JSON/object transforms exclude hashes,
  credential versions and MFA material. Lean find operations force positive
  projections and reject protected paths and expressions. Aggregations
  originating on these models are blocked. Repositories must prohibit raw
  driver access, projection overrides, distinct on secrets, unreviewed
  populate or cross-collection lookups, disabled transforms and raw error
  logging. Require explicit safe output mapping even for lean results and
  reviewed allowlisted projections before enabling any aggregation.
- MongoDB enforces uniqueness only after controlled index installation.
  MongoDB does not enforce foreign keys. Services must check references,
  update invariants and concurrent changes. Authentication query updates,
  replacements, bulk writes, insertMany and distinct are blocked. Use validated
  document saves only. Phase 04 must introduce separately reviewed atomic
  operations without reopening generic updates. Never bypass middleware,
  validation or transforms (including transform:false). Test duplicate keys, TTL and integrity later
  on a separately approved disposable isolated database with synthetic data.
- Phase 04 must deny by default, check resource scope server-side, protect
  system roles and prevent concurrent loss of the last active Super Admin.
  Require active status and current permissions. Hash passwords with
  reviewed Argon2id parameters. Never persist plaintext credentials.
- Generate high-entropy opaque tokens and store only 256-bit digests as
  lowercase hex. Check revocation, idle and absolute expiry and credential
  version on access. [TTL deletion is asynchronous](https://www.mongodb.com/docs/manual/core/index-ttl/).
  Rotate on sign-in and privilege changes. Revoke on logout, password reset,
  suspension or disabling. Use Secure HttpOnly cookies, SameSite and CSRF
  controls. Rate-limit login and reset. Atomically consume unexpired unused
  reset tokens and coordinate password change with session invalidation.
- Reauthenticate before MFA changes. Manage versioned encryption keys
  outside MongoDB, rotate and rewrap under access controls, never reuse a
  nonce with a key, bind ciphertext to the account and verify the tag.
  Verify recovery hashes, atomically mark a matching unused entry consumed,
  invalidate replaced sets and audit recovery. Test replay, stale sessions,
  throttling, privilege escalation and secret exclusion in Phase 04.
- History hooks reject ordinary edits, deletes and bulk writes. They cannot
  guarantee tamper resistance. Grant production audit writers insert only,
  separate readers and retention operators, and monitor privileged changes.

## 3.3 Content, page builder and media (P1)

- `pages` holds title, normalized canonical path, parent ID, template,
  editable draft version, published revision ID, schedule, actor IDs and
  soft-deletion metadata. Reserve API, admin, wp-admin, framework, asset
  and system routes before publication. Normalize case, encoding and
  trailing slashes consistently. Enforce unique canonical paths across
  routable content via a shared route registry or a single page owner.
  Reserve soft-deleted paths until explicitly released. Check restore
  conflicts, redirect collisions and parent cycles.
- `pageSections` contains page ID, stable block ID, registered type, schema
  version, ordering, content, validated appearance and responsive visibility.
  Preserve **all 21 approved block types** and their behavior. Use the
  catalog below for a registry parity test for the full set, including
  schema versions, examples and renderer mappings. Example lists do not
  define a replacement catalog. Support reorder, duplicate, disable, preview
  and approved templates. Reject executable scripts and unsanitized markup.
- `pageRevisions` stores immutable snapshots of ordered content, media
  references, revision number, author, time and change summary. Unique
  (pageId, revisionNumber). Publish a specific revision atomically. Editing
  a draft cannot mutate a published or scheduled snapshot. Restore into a
  new draft. Support draft, review, scheduling, publish, unpublish and archive.
  Index due publications by status and time. Test concurrent edits, repeated
  scheduling, soft deletion and restoration.
- `services`, `technologies`, `programs`, `packages`, `posts`, `faqs`,
  `caseStudies` and `trainingPrograms` share validated titles, summaries,
  resource-specific content, publication metadata and media references.
  Preserve Market Access, Academy and medical device registration content.
- `media` stores Cloudinary asset identity, MIME type, dimensions, size,
  alt text, captions, owner and public/private visibility. Unique provider
  and asset ID. Track usage by resource, block and revision, including
  drafts. Check references on attach and before deletion. Prevent public
  exposure of private originals and derivatives. Authorize signed access.
  Test referenced asset deletion and private access boundaries.

### Approved page builder catalog

Preserve these exact labels and order. Implementation is deferred.

1. Hero
2. Heading
3. Rich Text
4. Image
5. Video
6. Button
7. World Map
8. Service Grid
9. Pricing
10. FAQ
11. Forms
12. Blog Grid
13. CTA
14. Accordion
15. Testimonials
16. Gallery
17. Statistics
18. Divider
19. Spacer
20. Columns
21. News

## 3.4 Appearance (P1)

Preserve OpenMed Solutions brand identity, approved logos and favicon,
palette and typography. Do not invent brand defaults. Version `themes`
by slug and revision. Validate design tokens for colors, fonts, spacing,
buttons, layout, header, footer, approved animation and responsive rules.
Preview drafts independently before controlled publication. Reject arbitrary
CSS and scripts. `menus` stores location, version and bounded nested links.
Check cycles, targets and safe destinations. `siteSettings` references the
active theme and media with a unique settings key. `whatsappSettings`
retains a configurable business number, prefilled message and bottom-left
direct link. No intermediate popup or automatic sending. Test menu depth,
token rejection, reference integrity and preview isolation.

## 3.5 Leads and forms (P1)

- Version `forms` by unique (slug, version). Define approved field types,
  required fields and consent text for general contact, medical device
  registration, market assessment, project partner, service and Academy
  inquiries. Validate submissions against the exact published version.
- `leads` links form/version, service, contact details, organization, source,
  validated answers, consent purpose/version/time, assignee, priority,
  next follow-up and status history. Preserve the exact pipeline
  **New → Contacted → Qualified → Proposal → Negotiation → Won → Lost → Archived**.
  These labels define the available states. Won and Lost are alternative
  outcomes. Approve a transition matrix before enforcement.
- Record author and time for restricted lead notes. Track follow-up owners,
  due dates and completion. Index (assignee, status, nextFollowUpAt) and
  (formId, createdAt). Allow multiple legitimate inquiries per email.
  Save leads before authenticated, idempotent automation or `notifications`.
- Collect minimal business information and no clinical patient records.
  Restrict search, notes and exports by permission and record scope. Apply
  export field allowlists, spreadsheet formula protection, audit and retention.
  Test consent, duplicate delivery, transitions, follow-ups and export denial.

## 3.6 News and promotions (P1)

`news` stores unique slugs, articles, media and publishing dates.
`announcements` links a headline to news or a safe destination with priority,
order and a schedule for the accessible ticker. `popups` stores campaign
copy, media, CTA, target pages, device visibility, schedule, priority and
frequency. Preserve entry trigger, once-per-session default, responsive
dismissal, keyboard focus, analytics and registration promotions. Verify
regulatory claims before publication. Index status and schedule. Test date
ordering, expiry, overlap and CTA safety. Retain campaign history.

## 3.7 AI and SEO (P1 foundations, P2 advanced retrieval)

- `chatbotSettings` contains approved provider/model IDs, supported English
  and Bangla languages, handoff, rate, token and spending limits. Keep keys
  external. Proposed `aiUsage` records an idempotent request ID, period,
  model, token counts and cost in integer minor units with currency and
  pricing version. Reserve budget atomically before work and reconcile
  actual usage. Test concurrent limits, retries and over-budget refusal.
- `knowledgeDocuments` versions approved sources by logical ID, version,
  language, content hash, reviewer, status and approval time. Only approved
  versions are retrievable. Future RAG chunks reference exact versions,
  chunk positions and embedding model versions. Invalidate withdrawn content.
  Defer provider and vector index selection. `chatSessions` stores minimal
  session metadata, consent, handoff and expiry. No unrestricted database
  access, clinical advice or unapproved transcript retention.
- `seoSettings` supports global defaults and unique resource overrides for
  titles, descriptions, canonical URLs, social images, robots, sitemap and
  allowlisted structured data. `redirects` has unique normalized source,
  approved destination, status code and enabled state. Check reserved paths,
  loops and unsafe destinations. Test inheritance and canonical collisions.

## 3.8 Indexes, migration history and seeds (P0)

Maintain an explicit index manifest with names, keys, uniqueness, partial
filters and TTL settings. Compare planned and installed definitions before
changes. Review duplicates, query plans and rollout risk. Never automatically
drop indexes. Record migration ID, immutable checksum, target, actor,
timestamps, outcome and recovery notes in a restricted migration history.
Use a single-run lock, dry runs, checkpoints, failure recovery and rehearsed
restores. Reject checksum drift or an unexpected target.

Seed only approved roles, permissions, site defaults, brand tokens, menu
locations, SEO defaults and disabled integrations. Use stable keys and
idempotent insert-only defaults. Preserve customizations. No passwords or
automatic admin creation. Test repeated runs, interrupted migrations and
index conflicts on disposable infrastructure. Require separate approval
for live changes. No migration, index or seed execution in Step 3.1.
