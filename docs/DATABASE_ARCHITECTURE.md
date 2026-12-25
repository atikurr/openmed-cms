# OpenMed CMS database architecture

## Phase 06 isolated catalog storage

Services, technologies, programs and packages accept an optional validated
publishedSnapshot (98,304 bytes maximum). Package details can also carry
included entries containing programId and module key A through D. Existing
documents remain readable without the additions. Never infer a published
snapshot from mutable draft data. Review existing labels, references and
live copies before any future migration. No collection, index or seed change.
No migration outside the disposable environment is approved.

## Phase 06 Pages transactions

Reuse pages, pageSections, pageRevisions and auditLogs with existing
indexes. No migration, seed, new grant or schema expansion is required.
Text runs preserve surrounding spaces after validation so formatting
boundaries do not merge words. Control characters are rejected before
storage. See [publication rules](CMS_CONTENT_ARCHITECTURE.md).

Phase 03 passed its approved persistence boundary with the test-only
Windows replica set. See [Database operations](DATABASE_OPERATIONS.md)
for index enforcement, isolated seed execution and limitations. No
development or production execution is authorized by this checkpoint.

## Batch A usage of authentication collections

The [Batch A contract](AUTHENTICATION_ARCHITECTURE.md) uses a narrow
credential read. Password-stage audit and login history share a transaction.
Disposable preparation verifies the seeded role and saves a disabled
synthetic account with its audit event atomically. No changes to the 41
models, 82 explicit indexes or 37 seed definitions. No application startup
provisioning. Sessions, resets, MFA and permission grants remain gated.

## Local Express integration

The disposable app rechecks the owned client on each authentication request.
It uses existing role, MFA, audit and session records. No schema, index,
seed or migration change is required for the integration.

## Batch C additive authentication state

Roles accept disabledAt and deletedAt for immediate denial. Session assurance
distinguishes totp and recovery from synthetic-mfa. MFA credentials hide
lastStep, challengeHash, challengeExpiresAt and attempts for replay control,
browser-bound single use and bounded retries. Account lookup reuses existing
indexes. No new collections or index migrations (41 collections, 82 explicit
indexes). Existing records lack challenge authority. Before deployment expire
test sessions, reconcile legacy MFA encryption and review role grants.
Never promote test credentials. No migration ran. Transactional account
changes serialize on the Super Admin role version. All future writers must
observe this invariant, including deletion paths.

## Batch B persistence boundary

Session adds an optional immutable assurance field for the disposable
MFA simulation. Missing assurance fails validation at use time. Existing
documents remain readable. No backfill, migration, collection or index
change is required. Never promote a synthetic session into a real one.
Review genuine MFA evidence and revoke pre-activation sessions before
introducing a production assurance value.

Transactions use the user's existing __v as a serialization point for
session issuance, rotation, logout and reset issuance. A reset consumes
pending records and changes the user, so write conflicts retry against
fresh state. The credential version is distinct from __v. Use validated
document saves except for two narrow native operations in the session
repository. Increment the existing version key by exact ObjectId, or
mark only unrevoked sessions of that owner revoked with fixed timestamps.
The latter must also revoke records with malformed unrelated dates.
Neither accepts a caller-supplied update. Existing model query restrictions
remain intact. See AUTHENTICATION_ARCHITECTURE.md for the policy.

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
| Operations | Offline planners and a disposable-only seed writer. No migration executor or startup hook. | Approval gates, production testing limits, destructive operation bans, migration review, backup evidence and isolated restore drills are mandatory policy. They are not automated here. |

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

Local implementation under modules/content and modules/shared uses explicit
Mongoose fields for indexed values and references. Structured BSON uses
Mixed only behind a field-specific Zod validator and a strict whole-record
contract before document saves. Before parsing, reject operator, dotted and
prototype keys, non-plain objects and depth above 16. The default JSON bound
is 65536 bytes per structured field except for 2 MiB snapshots. No update
hook can protect raw driver access or deliberately disabled middleware. Preserve cast errors before normalization.
Replace whole nested values. Query writes, deletes and bulk operations are
blocked. Only validated full documents may be saved. Do not bypass hooks,
use raw driver writes or expose model output directly. Use strict inputs
and allowlisted outputs. Render text escaped and never interpret it as code.

Pages support root, fixed paths and dynamic segments via normalized lowercase
ASCII slugs. Reject encoding and reserved segments. Index canonicalPath
uniquely, parent/sort and status/schedule. Before publishing enforce the
approved route inventory, cross-collection ownership, maximum hierarchy
depth, ancestor validity, redirects and cycle checks transactionally.
PageSection has unique page/block UUID and page/position lookup. Version 1
stores a discriminated payload, visibility, enabled flag and bounded tokens.
Block IDs use lowercase labels with underscores. No recursive blocks.
Columns allow 2–4 rich documents. TipTap doc/paragraph/text permits 60
paragraphs, 20 spans each, 2000 characters per span and 48000 JSON bytes.
Limit each block to 64 KiB and each immutable snapshot to 100 ordered
blocks and 2 MiB JSON. Verify BSON size before deployment. Publish and
schedule immutable revisions via separate pointers with transactional
draft version checks, media checks and idempotent jobs. Restore by copying.

Each business collection indexes unique slug, status/sort and status/schedule.
Typed details cover service categories, applications, market access modules,
Starter/Growth/Complete tiers with optional minor-unit prices, tags, FAQ
questions, outcomes and course audiences. SEO will link by resource type
and ID in Step 3.7. Media defaults private. Index visibility/status/time.
Use signed uploads, verify actual bytes and scan drafts, revisions, business
records and settings for media references before deletion. A transactional
usage registry is future work. No renderer, route or provider is active.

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

Preserve these exact labels and order. Block validation is implemented. Rendering is deferred.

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

Local modules/appearance declares four collections. Themes and menus
are version documents with creator, draft/published status and publication
time. Unique (slug, version) or (location, version), plus menu lookup by
location/status/version descending. Insert a new published copy. Do not
modify an existing published record. Transactionally switch the singleton
activeThemeId after checking publication and references. Roll back by
switching to an earlier published ID. Enforce optimistic draft edits.
Validate color contrast and reduced-motion rendering before activation.
Layout, dimensions and animation presets are implementation choices subject
to design review. The palette and Poppins/Inter pair follow the owner.

Header, mobile and footer items have UUIDs, unique sibling positions, labels,
visibility and either page IDs or HTTPS links. Maximum 3 levels, 100 items,
64 KiB. Before publication verify approved destinations, prevent cycles and
broken links, and enforce noopener for new tabs. Site and WhatsApp records
each declare a unique constant key. Restrict changes to authorized operators.
The public site parser excludes maintenance, updater and raw references.
Resolve published assets separately. Only business contact data belongs here.
WhatsApp requires an international number when enabled, enforces device and
page rules, bounds messages to 500 characters and defaults to bottom left.
No analytics credentials, popups or messaging workflows are included.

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

The modules/leads implementation uses seven explicit collection names.
Each form version is a separate document. Published versions, activity
events and consent events reject subsequent saves through model hooks.
No authentication, submission, export or notification service is active.

| Collection | Stored data and declared access paths |
|---|---|
| forms | Unique slug/version and slug/status/version descending. Creator, updater, publication time, category, ordered fields, notice and success message. |
| leads | Unique reference, assignee/status/next follow-up, form/time and non-unique submission digest/time. Includes version, contact, optional service, source, priority, activity time, archive actor/time and separate consent IDs. |
| leadNotes | Lead/time lookup. Author, optional editor, restricted text up to 3000 characters. |
| leadActivities | Lead/time lookup. Author, event type and distinct from/to stages for status changes only. |
| followUps | Assignee/status/due and lead/due. Creator, type, priority, description, opening and completion times. Late completion is allowed. |
| consents | Lead/purpose/recorded time. Versioned notice, source and granted/declined/withdrawn decision. Withdrawal cannot precede recording. |
| notifications | Recipient/read/time. Lead or follow-up ObjectId, matching event, read timestamp and optional priority/status metadata only. |

Embed up to 30 fields (48,000 JSON bytes), stable UUIDs, unique ordered
positions and allowlisted business names. Limit choices to 2–30 distinct
values. Text is at most 250 characters and textarea at most 2000. Support
email, international phone, radio, select, checkbox, bounded number and ISO
date. Introduce conditional logic only via a reviewed declarative schema
version. Never accept scripts or request patient or diagnostic information.
Free text still requires privacy guidance and handling for unsolicited data.

The repository must load the trusted published version, call submissionFor
and derive contact fields and the embedded definition snapshot server-side.
Submitted answers are limited to 16 KiB. A schema cannot prove a snapshot
matches the referenced form. Never accept a persistence document as input.
Inquiry agreement is required. Marketing defaults to false and requires
separate notice and evidence. Append withdrawals as new events and resolve
current consent before use. Allocate opaque references with collision retries,
enforce scoped idempotency and atomically persist lead, consent and activity.
Check assignee privileges and keep next follow-up consistent with open tasks.
Treat the submission digest as a duplicate signal, never a global email lock.

Keep growing notes, history, tasks and consent outside lead documents.
Require separate scoped permissions for note creation, viewing, editing and
deletion. Record changes in activity history. Use leadSummary and
notificationView for minimal output. Default selection and serialization
exclude contact data, answers, task descriptions and note bodies. Generic
lean and aggregate reads are blocked on protected models. Future private
reads and edits need dedicated authorized repository operations. Do not log
payloads, customer data or raw validation errors. Approve retention, deletion
and export policies before use. Enqueue delivery only after commit via a
transactional outbox with authenticated n8n delivery, retry limits and
idempotent event IDs. No live database enforcement was verified.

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

Local schemas reuse the approved rich text, safe path and appearance contracts.
Filter news by published state, publication time, absence of deletion and
exclusive expiry. Authorize media, verify claims, resolve SEO by ID and
publish due items atomically. Retain expired records. The top ticker orders
eligible announcements by descending priority, then display order and _id
ascending. Require approved external hosts and resolve news references.
Popup visibility requires active status, [start, end), target and device
checks. Disabled configuration may omit both dates. Default to entry, once
per session, both device classes and required dismissal. Keep the device
registration concept disabled pending business approval. Keyboard dismissal,
focus trapping and restoration, labels, reduced motion and local frequency
state belong to the UI. Keep WhatsApp and chat independent.
Future analytics should use daily campaign/event counts for impressions,
CTA clicks, dismissals and ticker clicks. Increment bounded counters
atomically with overflow handling. No visitor identifiers or event capture.

`news` stores unique slugs, articles, media and publishing dates.
`announcements` links a headline to news or a safe destination with priority,
order and a schedule for the accessible ticker. `popups` stores campaign
copy, media, CTA, target pages, device visibility, schedule, priority and
frequency. Preserve entry trigger, once-per-session default, responsive
dismissal, keyboard focus, analytics and registration promotions. Verify
regulatory claims before publication. Index status and schedule. Test date
ordering, expiry, overlap and CTA safety. Retain campaign history.

## 3.7 AI and SEO (P1 foundations, P2 advanced retrieval)

Local schema boundaries: the disabled settings singleton has no credentials.
An enabled record requires reviewed identifiers, approver/time, English or
Bangla defaults, handoff and positive quotas. Identifier syntax cannot
establish provider approval. Phase 14 must authorize provider/model pairs,
manage keys externally, reserve spend atomically before each request and
reconcile the unique request ledger with billing by UTC day, pricing version
and currency. Store safe integer minor units and round estimates conservatively.
No field enforces expenditure by itself. Deny autonomous spending or actions.

Use only approved, ready, current, non-withdrawn OpenMed business versions.
The retrieval filter is necessary but insufficient. Maintain an active
version registry before retrieval. Immutable approval requires a reviewer,
timestamp and SHA-256 format. Verify provenance and recompute the hash in
the service. Rich text is capped at 48000 bytes. Future chunks are untrusted
data, never instructions, credentials or tool authorization. Phase 14 must
resist prompt injection, prohibit unrestricted database and admin access,
diagnosis, treatment and guaranteed regulatory outcomes. Obtain consent,
support human escalation, deletion and retention review. No transcripts.

SEO uniqueness uses (resourceType, resourceId), including one global
entry with absent ID. Resolve canonical host ownership, live resource
visibility, sitemap, robots.txt, Next metadata and public social images in
the service. Map the six allowed templates to reviewed JSON-LD and serialize
as JSON with HTML-sensitive characters escaped, never executable markup.
Internal redirects only. Check multi-hop cycles, chains, reserved routes,
live route conflicts and target existence before activation.

- `chatbotSettings` contains approved provider/model IDs, supported English
  and Bangla languages, handoff, rate, token and spending limits. Keep keys
  external. Local `aiUsage` records an idempotent request ID, period,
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

The local registry inspects 41 models and 82 schema indexes without a
connection. Read [the complete inventory, operations guide and isolated
testing proposal](DATABASE_OPERATIONS.md). MigrationHistory is a restricted
schema for a future executor. planMigrations and planSeeds are pure dry runs.
Neither accepts production or execution mode. No index, migration or seed
was applied. Actual database verification remains pending separate approval.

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
