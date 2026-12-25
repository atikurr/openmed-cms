# Pages | Phase 06 Batch A

## Phase 06 catalog management in isolation

The approved policy covers services, technologies, market-access (programs)
and packages. Each uses /api/v1/admin/catalog/{kind}. All requests require
a current MFA session and an eligible principal in the single site scope.
No client-supplied scope, role or identity participates in authorization.

| Method and suffix | Required permissions | Result |
| --- | --- | --- |
| GET / | pages.read | Search by literal title, filter status, page and sort |
| GET /:id | pages.read | Draft details for editing, private preview or selection |
| POST / | pages.read AND pages.edit | Create a draft |
| PATCH /:id | pages.read AND pages.edit | Replace editable fields |
| POST /:id/publish | pages.read AND pages.publish | Publish the saved version |
| POST /:id/unpublish | pages.read AND pages.publish | Withdraw the snapshot |

Writes require CSRF, repeat authorization inside the transaction, lock the
actor and record an audit event. Updates use expectedVersion. Resolve 409
by reloading. Publishing copies validated fields to a bounded snapshot.
Draft edits preserve that copy and cannot rename a live slug. Withdrawal
removes the copy. Public catalog delivery, archive, delete, duplicate,
scheduling and standalone catalog SEO editing remain unavailable.

The shared editor reuses the Pages JSON subset. Services use the approved
category enum. Technologies use application and related services. Program
module strings use stable A through D prefixes in display order for Product
Introduction, Find the Right Dealer, Trial and Pricing and Exhibition Launch.
Review legacy strings before editing. Packages use Starter, Growth or
Complete, features and selected program/module references. Optional prices
use integer minor units and a three-letter uppercase currency. Missing prices
show an inquiry message. Selectors currently show at most 100 records.

Check references on save and recheck published dependencies on publish.
Dependency writes advance parent versions, so reload stale parent forms.
Withdrawal of a service or program referenced by a live snapshot is blocked.
Withdraw dependent publications first. No changes to the 21 builder blocks.

## Isolated contract

Only the guarded local application mounts these routes. Every request checks
disposable ownership and loopback. Ordinary startup exposes none of them.
Admin requests require an active MFA session and current Matrix V2.0 grants.
Unsafe requests require the same exact Origin and session CSRF guard as logout.
Responses are no-store. Permissions are cumulative with pages.read.

| Method and path under /api/v1 | Additional grant | Result |
| --- | --- | --- |
| GET /admin/pages | none | Summary array and pagination |
| GET /admin/pages/:id | none | Summary and saved draft content |
| POST /admin/pages | pages.edit | New draft summary, 201 |
| PATCH /admin/pages/:id | pages.edit | Updated draft summary |
| POST /admin/pages/:id/publish | pages.publish | Published summary |
| POST /admin/pages/:id/unpublish | pages.publish | Draft summary |
| GET /public/pages?path=/sample | No session | Published identity and structured content only |

The standard response envelope carries data. A summary includes id, title,
slug, canonicalPath, template, parentId, status, version, publishedAt,
createdAt and updatedAt. Draft input contains title, slug, canonicalPath,
template, nullable parentId and content. Updates send the entire draft plus
expectedVersion. Publication transitions send only expectedVersion.
Reload and reconcile on 409. Validation rejects unknown or unsafe input with
422. Missing pages return 404. Storage failures return sanitized errors.
List parameters include page (1–10000), limit (1–100), literal title search
(maximum 80), template, non-archived status, sort (updatedAt, title or
createdAt) and order (asc or desc). A stable ID breaks ties.

## Storage and publication

Pages own one enabled rich_text section in this editor. Reject incompatible
layouts before edits. Canonical path uniqueness covers siblings. Require a
matching parent prefix, an acyclic chain of up to eight records and a valid
root. Lock ancestors against overlapping moves. Reject path changes while
live or with children. Cross-module routing and redirects remain deferred.

A snapshot transaction rechecks the principal, locks the account and compares
the expected draft version. A publish inserts an immutable revision numbered
by the pre-transition version, updates the public pointer and timestamp,
increments the version and writes an audit record with majority durability.
Version gaps are expected. A failure rolls back all changes. The published
status describes visibility even when the draft is edited. Unpublishing
clears the pointer and timestamp while preserving history. Public reads
require a live, nondeleted page and its matching validated snapshot. No
internal references, private draft or administrator metadata are returned.

## Editor

Protected /admin/pages, /new, /[id]/edit and /[id]/preview use server account
checks and no-store browser requests. Preview renders text and selected marks
through React. The client keeps unsaved changes in memory and warns before
document unload. Parent selection lists up to 50 records, retaining an
existing parent. The canonical path is the SEO foundation. No SEO writes.

TipTap 3.35.2 uses React, core, ProseMirror, Document, Paragraph, Text,
Bold, Italic, Strike, Placeholder and UndoRedo. Disable immediate rendering
for hydration. Plain text paste only, no file drops. Persist strict JSON with
up to 60 nonempty paragraphs, 20 runs each, 2000 characters per run and
48000 serialized bytes. Preserve spaces between marks after text validation.
No stored shape or index migration. Headings, lists, links, underline and
quotes need schema review before enablement. No HTML, paid services or uploads.

Delete, archive and duplicate need approved authorization. Scheduling,
revision management, public rendering and production activation remain
outside this batch. No real data or Atlas access is authorized.

## Loading and browser regression

The previous global exact-text check could succeed before a request or
match content outside the list. The historical strict-mode failure did
not reproduce in two instrumented Edge visits. A direct visit with a held
GET and a profile/dashboard transition each found one visible unnamed
paragraph with role status inside a section under main. No second element
was identified. The protected layout fallback says "Checking access…".
The table independently announced "No matching records" while loading
and on failure. That conflicting announcement was a separate UI defect.

The named Pages region now owns the Page list loading status. The table
only announces empty results after success. The browser holds the actual
GET, verifies the visible loading text and absence of a premature empty
message, releases it in finally and checks HTTP 200, row count, loading
disappearance and table content. The failure case expects a real 422 for
81 search characters, an alert and recovery on clearing. Denied roles
must see no table. Exact button names use Publish and Unpublish.

Earlier development runs included a diagnostic session left signed in
before an anonymous check, a button case mismatch, a combined-run timeout
after the editor role and a shadowed test argument. The timeout's exact
cause was not established. Separate disposable runs preserve all scenarios
without changing the 100-request global policy or extending timeouts.

## Verification scope

Fresh workspace formatting, type checking, lint, build and tests passed
with Turbo forced. API tests increased from 486 to 528 and web tests from
13 to 16. The 42 additional API tests include disconnected HTTP tests
using the existing storage fixture. The 23 regression checks and API test
type checking and lint passed. Coverage was 91.50% statements, 86.93%
branches, 93.78% functions and 93.49% lines (previously 93.31% lines).
Pages line coverage was 96.99%. Browser and database checks are separate.
All ten pinned TipTap packages reported MIT. An offline frozen strict-peer
install in a clean manifest copy passed. The workspace audit returned zero
known vulnerabilities at verification time.

## Final local evidence | 2026-12-14

The guarded database suite passed against MongoDB Community 8.0.40 with
82 explicit and 41 automatic indexes. The initial seed run inserted 30,
the second preserved 30 and seven definitions stayed deferred. The Pages
suite verified conflicts, invalid parents, concurrent edit and publication
(one 200 and one 409 per race), rollback on injected audit failure, revision
immutability, draft isolation, exact public fields and withdrawal (404).
Session and reset TTL cleanup was observed after 47514 ms in this run.

The targeted Edge Pages suite passed three consecutive initial loads.
The complete full-stack command subsequently passed both independent
runners, including three fresh initial loads, actual login and MFA,
editing, reload, preview, publish, later private edits, withdrawal and
logout. All six roles were exercised. The administrator saw publication
controls. Content Editor could edit. SEO Manager was read-only. Both
received 403 for direct publication. Sales Manager and Support Agent were
denied listing. Super Admin exercised the complete write workflow.

With reduced motion, the empty and populated lists, creation form, editor,
preview and confirmation dialog passed horizontal overflow and computed
scheme checks at 320, 375, 390, 768, 1024, 1280, 1440, 1920 and 2560 px
in light and dark modes. Keyboard drawer and focus return were checked
at 390 px in both modes. Validation, paste, formatting, undo/redo and
dialog focus were separate scenarios. No physical device or screen reader
certification. The ignored .turbo/admin-review directory holds 24 Pages
images at 390 and 1440 px. Development and production browser suites passed
including the guarded dashboard redirect and production preview rejection.
The Next development server logged a redirect to /admin/login. Browser
error assertions remained enabled. The owned processes exited, temporary
copies were removed and ports 3000, 5000 and 37017 were released.

## Batch A local file inventory

Relative to 63ebccfcdd22d60b02b204f0e0449b7abd33f36a. M indicates modified
files and ?? indicates new unstaged files.

```text
 M apps/api/package.json
 M apps/api/src/app.ts
 M apps/api/src/modules/auth/admin.routes.ts
 M apps/api/src/modules/auth/local.ts
 M apps/api/src/modules/content/blocks.ts
 M apps/api/src/modules/shared/persistence.ts
 M apps/api/tests/database/browser.ts
 M apps/api/tests/database/local-application.ts
 M apps/api/tests/database/run.ts
 M apps/web/package.json
 M apps/web/src/components/admin/data-table.tsx
 M apps/web/src/components/admin/navigation.ts
 M apps/web/src/components/admin/shell.tsx
 M apps/web/src/lib/auth-client.ts
 M apps/web/tests/admin.test.mjs
 M apps/web/tests/full-stack.mjs
 M apps/web/tests/roles.mjs
 M docs/ADMIN_DASHBOARD_ARCHITECTURE.md
 M docs/ARCHITECTURE.md
 M docs/AUTHENTICATION_ARCHITECTURE.md
 M docs/CHAT_HANDOVER.md
 M docs/DATABASE_ARCHITECTURE.md
 M docs/DATABASE_OPERATIONS.md
 M docs/MASTER_ROADMAP.md
 M docs/PROJECT_PROGRESS.md
 M pnpm-lock.yaml
?? apps/api/src/modules/pages/policy.ts
?? apps/api/src/modules/pages/repository.ts
?? apps/api/src/modules/pages/routes.ts
?? apps/api/src/modules/pages/service.ts
?? apps/api/src/modules/pages/validation.ts
?? apps/api/tests/database/pages.ts
?? apps/api/tests/unit/page-operations.test.ts
?? apps/api/tests/unit/pages.test.ts
?? apps/web/src/app/admin/(protected)/pages/[id]/edit/page.tsx
?? apps/web/src/app/admin/(protected)/pages/[id]/preview/page.tsx
?? apps/web/src/app/admin/(protected)/pages/new/page.tsx
?? apps/web/src/app/admin/(protected)/pages/page.tsx
?? apps/web/src/components/pages/contract.ts
?? apps/web/src/components/pages/editor.module.scss
?? apps/web/src/components/pages/editor.tsx
?? apps/web/src/components/pages/form.tsx
?? apps/web/src/components/pages/views.tsx
?? apps/web/src/components/pages/workspace.tsx
?? apps/web/tests/pages.mjs
?? docs/CMS_CONTENT_ARCHITECTURE.md
```
