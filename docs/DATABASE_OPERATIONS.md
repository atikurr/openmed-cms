# Database inventory and operations

## Phase 06 guarded verification

Run pnpm.cmd --filter api test:database for persisted catalog checks.
The full-stack command includes test:catalog. Separate disposable processes
cover services with technologies, programs with packages, readers, and
restricted roles. This keeps each fixture independent under unchanged
request limits. Reserve ports 3000, 5000 and 37017. Wait for shutdown and
owned-directory removal between runs. Never substitute an existing server.
The local-only review:manual launcher requires an interactive terminal.
Keep its output private, enroll MFA locally and use Q for shutdown.

Restricted Pages checks share the restricted catalog run. A separate
positive Pages run preserves populated-list and editor checks. The
review launcher must remain local. Do not include it in a catalog commit.

## Phase 06 browser verification

Use pnpm.cmd --filter api test:pages for the targeted lifecycle.
The full test:full-stack command runs authentication and Pages sequentially
in independently owned disposable replicas with distinct browser profiles.
This keeps the expanded scenarios within the existing request budget.
Neither rate limits nor ownership checks change. Keep ports 3000, 5000
and 37017 exclusive until each runner confirms cleanup. Use test:database
separately for actual rollback, concurrency and projection assertions.

This review snapshot covers 41 model declarations and 82 explicit indexes.
The authoritative definitions are Mongoose schemas. Inspect indexManifest
in apps/api/src/database/registry.ts after schema changes. No live state
is read. Duplicate model names, collections, key patterns or index names
within a collection fail registry inspection. Automatic _id indexes are
excluded. There are 33 unique, 53 compound, two TTL and one partial index.
These categories overlap. See isolated verification below for installed index evidence.

## Model inventory

Structured columns include arrays, embedded schemas and Zod-validated BSON.
Hidden columns describe default selection, not all confidential data.
Object references require service checks. Treat drafts, contact data, notes,
session identifiers, private assets, costs and all operational histories
as restricted. Do not log document payloads. Retention for each collection
requires owner approval before disposal. Only sessions and resets declare
TTL. Preserve referenced assets, content versions, consent, audit and
migration evidence until approved disposal and dependency checks.

| Model | Collection | Structured fields | Mongoose references | Hidden | Query and lifecycle notes |
|---|---|---|---|---|---|
| User | users | roleIds | roleIds -> Role | passwordHash, credentialVersion | Account email and identity, role membership. Restrict profile access. |
| Role | roles | permissionIds | permissionIds -> Permission | — | Reserved system roles and custom roles. Immutable slug and system flag. |
| Permission | permissions | — | — | — | Immutable key, system flag. No grants from catalog membership. |
| Session | sessions | — | userId -> User | tokenHash, credentialVersion | Active user sessions, idle and absolute application deadlines. |
| PasswordReset | passwordResets | — | userId -> User | tokenHash | Unused user resets, atomic single use required. |
| MfaCredential | mfaCredentials | encryptedTotp, recoveryCodes | userId -> User | encryptedTotp, recoveryCodes | One enrollment per user. Rotate encrypted secrets and codes. |
| LoginHistory | loginHistory | — | userId -> User | — | Append-only login outcomes. Restricted activity data. |
| AuditLog | auditLogs | metadata | actorId -> User | — | Append-only actor/resource history. Restrict readers and DB writers. |
| Page | pages | — | createdBy -> User, updatedBy -> User, deletedBy -> User, parentId -> Page, publishedRevisionId -> PageRevision, scheduledRevisionId -> PageRevision | — | Reserve deleted paths. Parent ordering and due schedules. |
| PageSection | pageSections | payload, appearance, visibility | pageId -> Page | — | Ordered per page. Payload references media, pages and catalog IDs. |
| PageRevision | pageRevisions | snapshot | pageId -> Page, createdBy -> User | — | Immutable revision. Keep media referenced by snapshots. |
| Service | services | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Service categories and related service IDs. |
| Technology | technologies | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Applications and related service IDs. |
| Program | programs | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Market access modules and related service IDs. |
| Package | packages | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Tier, optional minor-unit price and services. |
| Post | posts | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Tags, content and related services. |
| Faq | faqs | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Question and answer content. |
| CaseStudy | caseStudies | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Challenge and verified outcome. |
| TrainingProgram | trainingPrograms | body, relatedServiceIds, details | createdBy -> User, updatedBy -> User, deletedBy -> User, featuredMediaId -> Media | — | Audience and duration. |
| Media | media | — | uploadedBy -> User | assetId, originalName | Private originals. Resolve usage before deletion. |
| Theme | themes | tokens | createdBy -> User | — | Immutable published design tokens per version. |
| Menu | menus | items | createdBy -> User | — | Immutable published tree, page IDs or HTTPS targets. |
| SiteSettings | siteSettings | social, display | logoId -> Media, faviconId -> Media, activeThemeId -> Theme, updatedBy -> User | maintenance, updatedBy | Singleton. Business contacts only. |
| WhatsAppSettings | whatsappSettings | rules | updatedBy -> User | — | Singleton. Business number and targeting page IDs. |
| Form | forms | fields, consent | createdBy -> User, updatedBy -> User | — | Immutable published field and consent definitions. |
| Lead | leads | submitted | formId -> Form, serviceId -> Service, assignedTo -> User, inquiryConsentId -> Consent, marketingConsentId -> Consent, archivedBy -> User | contactName, email, phone, organization, country, submitted, submissionDigest | Restricted inquiry and answers. Digest lookup is non-unique. |
| LeadActivity | leadActivities | transition | leadId -> Lead, authorId -> User | — | Append-only transitions per lead. |
| LeadNote | leadNotes | — | leadId -> Lead, authorId -> User, editedBy -> User | content | Restricted author notes per lead. |
| FollowUp | followUps | — | leadId -> Lead, assignedTo -> User, createdBy -> User | description | Restricted task text, assignee queue. |
| Consent | consents | — | leadId -> Lead | — | Append-only consent decisions, restricted evidence. |
| Notification | notifications | metadata | recipientId -> User | — | Recipient inbox. Resource points to lead or task. |
| News | news | body | createdBy -> User, updatedBy -> User, featuredMediaId -> Media, deletedBy -> User | — | Publication order, expiry and scheduling. |
| Announcement | announcements | — | createdBy -> User, updatedBy -> User, newsId -> News | — | Ticker windows. News ID or approved destination. |
| Popup | popups | cta, appearance, devices, targets | createdBy -> User, updatedBy -> User, mediaId -> Media | — | Campaign windows and targeted page IDs. |
| ChatbotSettings | chatbotSettings | languages, handoff, retrieval | approvedBy -> User | — | Approval and quota policy, handoff page ID. No provider secrets. |
| KnowledgeDocument | knowledgeDocuments | body | approvedBy -> User | — | Immutable approved versions, restricted source IDs and untrusted content. |
| ChatSession | chatSessions | — | — | sessionDigest | Restricted consent metadata. No transcript or automatic expiry cleanup. |
| AiUsage | aiUsage | — | — | — | Immutable request accounting. Restricted cost and provider data. |
| SeoSettings | seoSettings | sharing, structuredData | ogImageId -> Media | — | Global or typed resource ID. Structured template metadata. |
| Redirect | redirects | — | createdBy -> User | — | Internal source lookup. Review chains separately. |
| MigrationHistory | migrationHistory | — | actorId -> User | — | Restricted execution ledger. Immutable ID, version, target and checksum. |

## Index manifest snapshot

Names use MongoDB's default field and direction convention where no
explicit name is declared. Fields follow key order. 1 is ascending and
-1 descending. TTL 0 uses the date field as the absolute expiration time.

| Collection | Name | Keys in order | Options |
|---|---|---|---|
| users | email_1 | email 1 | Unique |
| users | roleIds_1_status_1 | roleIds 1, status 1 | Standard |
| roles | slug_1 | slug 1 | Unique |
| permissions | key_1 | key 1 | Unique |
| sessions | tokenHash_1 | tokenHash 1 | Unique |
| sessions | userId_1_revokedAt_1_idleExpiresAt_1 | userId 1, revokedAt 1, idleExpiresAt 1 | Standard |
| sessions | absoluteExpiresAt_1 | absoluteExpiresAt 1 | TTL 0 |
| passwordResets | tokenHash_1 | tokenHash 1 | Unique |
| passwordResets | expiresAt_1 | expiresAt 1 | TTL 0 |
| passwordResets | userId_1_consumedAt_1 | userId 1, consumedAt 1 | Standard |
| mfaCredentials | userId_1 | userId 1 | Unique |
| loginHistory | userId_1_createdAt_-1 | userId 1, createdAt -1 | Standard |
| loginHistory | requestId_1 | requestId 1 | Standard |
| auditLogs | actorId_1_createdAt_-1 | actorId 1, createdAt -1 | Standard |
| auditLogs | resourceType_1_resourceId_1_createdAt_-1 | resourceType 1, resourceId 1, createdAt -1 | Standard |
| auditLogs | requestId_1 | requestId 1 | Standard |
| pages | canonicalPath_1 | canonicalPath 1 | Unique |
| pages | parentId_1_sortOrder_1 | parentId 1, sortOrder 1 | Standard |
| pages | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| pageSections | pageId_1_blockId_1 | pageId 1, blockId 1 | Unique |
| pageSections | pageId_1_position_1 | pageId 1, position 1 | Standard |
| pageRevisions | pageId_1_revisionNumber_1 | pageId 1, revisionNumber 1 | Unique |
| services | slug_1 | slug 1 | Unique |
| services | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| services | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| technologies | slug_1 | slug 1 | Unique |
| technologies | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| technologies | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| programs | slug_1 | slug 1 | Unique |
| programs | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| programs | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| packages | slug_1 | slug 1 | Unique |
| packages | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| packages | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| posts | slug_1 | slug 1 | Unique |
| posts | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| posts | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| faqs | slug_1 | slug 1 | Unique |
| faqs | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| faqs | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| caseStudies | slug_1 | slug 1 | Unique |
| caseStudies | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| caseStudies | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| trainingPrograms | slug_1 | slug 1 | Unique |
| trainingPrograms | status_1_sortOrder_1 | status 1, sortOrder 1 | Standard |
| trainingPrograms | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| media | provider_1_assetId_1 | provider 1, assetId 1 | Unique |
| media | visibility_1_status_1_createdAt_-1 | visibility 1, status 1, createdAt -1 | Standard |
| themes | slug_1_version_1 | slug 1, version 1 | Unique |
| menus | location_1_version_1 | location 1, version 1 | Unique |
| menus | location_1_status_1_version_-1 | location 1, status 1, version -1 | Standard |
| siteSettings | key_1 | key 1 | Unique |
| whatsappSettings | key_1 | key 1 | Unique |
| forms | slug_1_version_1 | slug 1, version 1 | Unique |
| forms | slug_1_status_1_version_-1 | slug 1, status 1, version -1 | Standard |
| leads | reference_1 | reference 1 | Unique |
| leads | assignedTo_1_status_1_nextFollowUpAt_1 | assignedTo 1, status 1, nextFollowUpAt 1 | Standard |
| leads | formId_1_createdAt_-1 | formId 1, createdAt -1 | Standard |
| leads | submissionDigest_1_createdAt_-1 | submissionDigest 1, createdAt -1 | Partial, submissionDigest BSON string |
| leadActivities | leadId_1_createdAt_-1 | leadId 1, createdAt -1 | Standard |
| leadNotes | leadId_1_createdAt_-1 | leadId 1, createdAt -1 | Standard |
| followUps | assignedTo_1_status_1_dueAt_1 | assignedTo 1, status 1, dueAt 1 | Standard |
| followUps | leadId_1_dueAt_1 | leadId 1, dueAt 1 | Standard |
| consents | leadId_1_purpose_1_recordedAt_-1 | leadId 1, purpose 1, recordedAt -1 | Standard |
| notifications | recipientId_1_read_1_createdAt_-1 | recipientId 1, read 1, createdAt -1 | Standard |
| news | slug_1 | slug 1 | Unique |
| news | status_1_publishedAt_-1 | status 1, publishedAt -1 | Standard |
| news | status_1_scheduledAt_1 | status 1, scheduledAt 1 | Standard |
| announcements | enabled_1_location_1_startsAt_1_endsAt_1 | enabled 1, location 1, startsAt 1, endsAt 1 | Standard |
| popups | status_1_startsAt_1_endsAt_1 | status 1, startsAt 1, endsAt 1 | Standard |
| chatbotSettings | key_1 | key 1 | Unique |
| knowledgeDocuments | documentId_1_language_1_version_1 | documentId 1, language 1, version 1 | Unique |
| knowledgeDocuments | language_1_status_1_processing_1 | language 1, status 1, processing 1 | Standard |
| chatSessions | sessionDigest_1 | sessionDigest 1 | Unique |
| chatSessions | status_1_expiresAt_1 | status 1, expiresAt 1 | Standard |
| aiUsage | requestId_1 | requestId 1 | Unique |
| aiUsage | period_1_provider_1_modelId_1 | period 1, provider 1, modelId 1 | Standard |
| seoSettings | resourceType_1_resourceId_1 | resourceType 1, resourceId 1 | Unique |
| redirects | source_1 | source 1 | Unique |
| migrationHistory | migrationId_1 | migrationId 1 | Unique |
| migrationHistory | version_1 | version 1 | Unique |
| migrationHistory | status_1_startedAt_1 | status 1, startedAt 1 | Standard |

Equality predicates generally precede sorting or ranges. Preserve distinct
status/order and status/schedule access paths. Digest matching must include
the string predicate and cannot reject legitimate repeat inquiries. The
former sparse compound declaration also indexed documents with createdAt.
The non-unique partial declaration supports equality on a string digest
and descending creation time. Repeat inquiries are valid. No DDL ran.
SEO uses global plus absent resource ID as one unique pair. No duplicate
patterns were found. Review the size of multikey role filters, active-window
scans, ticker sorting, archived rows, version lookup and usage date ranges
using executionStats on representative synthetic data. Check scans,
documents examined, in-memory sorts and write overhead before adding or
retiring indexes. Compare names, ordered keys, filters, collation, uniqueness
and TTL with installed definitions under separate approval. Do not use
automatic synchronization or remove existing indexes.

## Dry runs

After an API build, inspect from apps/api using PowerShell with no environment
file, database URI or server. The examples only inspect declarations and
synthetic in-memory plans.

```powershell
node --input-type=module -e "import {indexManifest} from './dist/database/registry.js'; console.log(JSON.stringify(indexManifest))"
node --input-type=module -e "import {planSeeds} from './dist/database/seeds.js'; console.log(planSeeds({environment:'test',database:'openmed_isolated',dryRun:true},[]))"
node --input-type=module -e "import {planMigrations} from './dist/database/migrations.js'; console.log(planMigrations({environment:'test',database:'openmed_isolated',dryRun:true},[],[]))"
```

Only explicit dryRun true with test/openmed_isolated or development/openmed_cms
is accepted. This is input validation, never evidence of isolation or
permission to connect. Execution, production and staging are unavailable.
There is no startup hook or migration executor. Only the disposable test suite writes seeds.

### Migration workflow

1. Supply reviewed definitions in increasing version order. Use a four-digit
   version prefix and snake_case label, a short description and lower-case
   SHA-256 digest. The planner checks format and matching history. Future
   tooling must hash the actual artifact and authenticate its source.
2. Compare to an ordered history snapshot for the same target. Skip the
   successful matching prefix. Stop on duplicates, unknown entries,
   running or failed entries, drift or unsafe target. Report IDs, versions,
   action and sanitized error codes only.
3. Before any future execution verify infrastructure, operator, least
   privilege, explicit approval, backup and successful restore rehearsal.
   Acquire a single-run lease with fencing and conditional writes. Reserve
   the unique migration ID and version before work. Persist actor, times,
   checksum and checkpoints. Concurrent execution protection requires a
   future executor and installed constraints.
4. On interruption, freeze subsequent changes. Compare actual state with
   checkpoints, preserve evidence and review partial effects. Do not blindly
   replay, edit history or assume DDL rollback. Rehearse a reviewed forward
   repair or isolated restore and verify data, permissions and indexes
   before releasing the lock. Record the recovery decision externally.

### Seed workflow

The deterministic catalog has 22 proposed permission keys, six reserved
role definitions with empty grants, and nine settings or campaign defaults.
Approve the permission matrix before provisioning. Keep custom roles intact.
Plan permissions before roles and theme before site settings. No account
is defined. Existing stable keys always map to preserve. Only fully specified
defaults can map to insert-if-absent. Existing customizations never map to
update, replace or delete. Re-run with the same inventory for the same plan.
A future writer must verify the unique keys and use atomic insert-only
semantics. Dry runs do not prove repeated writes are safe.

Defer creator/updater-dependent entries until an authorized actor exists.
Site settings additionally need a published theme, menus need reviewed links,
and the disabled registration campaign needs approved copy and a durable
unique campaign identity. The theme starts as a draft, maintenance is on,
SEO is non-indexable, and WhatsApp, chat and promotions are disabled.
No contact details, prices, provider keys, credentials or business records
are seeded. Keep plan errors sanitized and never print supplied record bodies.

## Windows disposable verification

Run `pnpm.cmd --filter api test:database` explicitly from the root on an
approved Windows x64 workstation. It is not a Vitest file or Turbo test task.
Keep the existing offline fixtures unchanged. Do not supply NODE_ENV other
than test, MONGODB_URI or MONGODB_DB_NAME. The runner imports no dotenv
configuration. Child processes receive only SystemRoot. Never supply Atlas
credentials or repurpose this runner for an existing server.

Use [Community 8.0.40](https://www.mongodb.com/docs/v8.0/release-notes/8.0/)
under SSPL, Mongoose 9.13.4 and driver 7.9.1. Verify the
[Windows ZIP](https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.40.zip)
against the [official manifest](https://downloads.mongodb.org/current.json)
before extracting only mongod.exe to the ignored .turbo/mongo840 directory.
Recheck advisories and review both pins before changing releases.

- ZIP SHA-256 `24f564e8287ffde78bf7504452ca077f81e3f9f80412fac52b278691da9b2720`
- EXE SHA-256 `5dbbe39532f8b6d7b97159b918c283ab0ddb86f09a2c836b10bab2b01fff7da0`

Reserve port 37017, more than 1.5 GiB free RAM and 5 GiB free disk.
Run separately from builds. The 256 MiB WiredTiger cache is not an RSS
limit. Use a trusted single-user workspace. Do not expose the loopback
transport. There is no firewall modification or OS-level egress sandbox.

1. Verify the binary digest and empty port. Create a UUID directory and
   random keyfile. Start only this child on 127.0.0.1 with an isolated
   replica name. Check path, filesystem identity and listening PID before
   bootstrap. Check the uninitialized server, then initiate localhost as
   its only member. Wait for primary with a 45-second polling deadline.
2. Use the localhost exception for the first disposable setup identity.
   Assign user administration first, then monitoring and host management.
   Confirm server PID and version. Use a separate random readWrite identity
   on openmed_isolated, direct connection and matching replica name.
   Never use these test roles as a production permission template.
3. Disable automatic DDL. Explicitly create collections and apply schema
   indexes. Compare ordered keys, names, uniqueness, sparse, TTL and partial
   options. Check ownership between stages and before seed inserts.
4. The test-only seed writer follows the dry planner in dependency order.
   Compare stable keys, validate new models and save only missing records.
   Abort on failure with counts, never raw database errors. One writer per
   instance. Concurrent provisioning and full batch atomicity are untested.
5. End sessions and disconnect. Request shutdown, wait for the child and
   require exit zero and no listener. Spawn errors fail readiness. Cleanup requires child closure before
   removing run storage. Forced child termination is a failure.
   Remove only the owned directory after identity checks. After abrupt host
   failure, manually verify ownership before any recovery. Never bulk-clean.

### Evidence from the isolated run

All 41 collections and 82 explicit indexes matched plus 41 implicit _id
indexes. Duplicate keys failed for normalized user email, role, permission,
session and reset digests, page path, revision, site singleton, SEO pair,
redirect and AI request. Raw synthetic probes isolate server enforcement.
The partial lead index included both equal string digests and excluded null
and missing values. Lead idempotency remains a service concern.

Two-document commit and deliberate rollback passed. Mongoose rejected
unknown fields, invalid email, invalid snapshots, query updates and saved
revision changes. Default credential projections, lean user reads, JSON
redaction and snapshot isolation passed. These are application protections.
TTL observed at 57,187 ms for sessions and 57,188 ms for resets with a
150-second polling bound. Authentication must still check expiry immediately.

Dry run planned 30 inserts and wrote none. First pass inserted 22 permissions,
six system roles with no grants, global SEO and disabled chat. Repeat preserved
30 including a customized permission description. Both deferred seven and
failed zero. Theme, site, three menus, disabled WhatsApp and disabled popup
await actors, publication or approved business inputs. Production and wrong
database inputs were rejected. No migrations ran.

The server reported 157 MiB resident and 380,928 bytes of database storage
at sampling, excluding journals and other instance files. Shutdown returned
zero and temporary storage was removed. A future Windows CI job needs its
own trusted runner, verified artifact and exclusive port. Rework PID and
filesystem checks before a Linux port. Single-member tests cannot prove
failover, production authorization or representative performance.

### Local Express verification

Use pnpm.cmd --filter api test:database with the verified portable binary.
The test runner sets a synthetic localhost origin before application imports.
It exercises the same middleware chain as normal startup via Supertest.
Ordinary startup returns 404. No long-lived development listener is enabled.

The final run passed configuration denial, preflight, body limits, request
ID, no-store, CSRF restart denial, enrollment, login, server-resolved policy
checks, session deletion, logout and rejection after revocation. Resource
checks use synthetic scope directly without adding business routes. MongoDB
8.0.40 retained 41 collections, 82 explicit and 41 automatic indexes.
Seed counts remained 30 eligible and seven deferred. Both TTL observations
were 51527 ms. Shutdown exited zero and removed owned storage.

### Batch C disposable verification

Run pnpm.cmd --filter api test:database separately from offline checks.
MongoDB 8.0.40 verified 82 explicit and 41 automatic indexes. The 37 seed
definitions still insert 30, preserve 30 on repeat and defer seven. A
separate guarded fixture plan applies the six approved permission sets
idempotently. Never run that plan on deployed infrastructure.

Real replica tests passed for transactions, projection, reset and rotation
races, CSRF, MFA replay, recovery consumption and concurrent administrative
changes. TTL removal was observed after 51603 ms for sessions and 51604 ms
for resets. Shutdown returned zero and removed owned storage. No Atlas
access or OS-level egress isolation. These assertions are outside Vitest.

### Batch B disposable verification

Run the same explicit test:database command separately from Vitest.
Synthetic role-free users exercise issuance, idle refresh, both deadlines,
missing assurance, suspension, credential versions, ownership and logout.
Two competing rotations yielded one valid replacement. Two simultaneous
attempts at the last available slot yielded one success. Pre-existing
malformed expiry data initially blocked document-based revocation. The
scoped monotonic update corrected that failure and the regression passed.

The test delivery adapter captures fragments in memory. It sends no mail.
Verified failed delivery invalidation, disabled and unknown recipients,
expiry, supersession, suspended account rejection, one winner from two
concurrent consumptions, password verification, version increment, session
revocation and one completion audit. Simulated audit failure rolled back
the real transaction. Last observed TTL cleanup was 54,643 ms for both
collections. Exit zero and owned directory removal confirmed. No Atlas,
production permission, browser deployment or external delivery checks.

## Historical environment comparison

| Option | Windows and transaction support | Cost and isolation |
|---|---|---|
| Local MongoDB | Separate Windows service, ports and data directory. Configure a single-member replica set for transactions. | Local resources, manual reset and greater risk of configuration drift. |
| Disposable test instance | Provision a fresh isolated VM or CI replica set per run. | Strong separation and repeatability with provisioning time and possible compute cost. |
| Container replica set | Preferred after separate approval. Pin a MongoDB image and run an isolated single-member replica set via a compatible Windows container runtime with Linux container support. | Repeatable data volume and private network per job. Verify runtime availability, licensing and resource limits first. |
| Dedicated non-production Atlas | Windows connects remotely to a separately approved project and compatible replica-set tier. | Useful for managed TLS, network and permission checks. Potential charges and network dependency. |

No runtime, binaries, image, dependency or infrastructure were provisioned.
Use no existing Atlas target. Require synthetic fixtures, unique run identity,
separate credentials, explicit network isolation and a verified disposable
target. Deny production and development routes. Never share data volumes or
credentials. A single-member set does not demonstrate failover.

- With an approved isolated deployment, build reviewed indexes and verify
  normalized duplicate-key errors, TTL eventual removal with bounded polling,
  partial index eligibility, transaction rollback and audit insert-only grants.
- With future repositories and services, race session/reset/recovery
  consumption, concurrent edits, scheduled publication, theme activation,
  reference deletion and lead retries. Verify stale credential rejection,
  rollback, single-winner behavior and idempotency.
- With a separately approved executor, run repeated seed plans against
  custom data and verify lock contention, crash recovery, checksum drift
  and migration retries. Preserve evidence and dispose only of authorized
  test resources under an approved lifecycle policy.
