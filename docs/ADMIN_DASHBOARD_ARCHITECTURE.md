# Admin dashboard architecture

## Phase 06 workspace update

The admin palette uses #F6F7F9 and white with #18181B text, or #09090B,
#121214 sidebar and #18181B surfaces with #FAFAFA text. Muted text uses
#63636C or #A1A1AA. Purple marks actions. Admin tokens do not alter public
pages. Use the text wordmark until the original approved SVG is available.

Services, Technologies and Market Access use list, new, :id/edit and
:id/preview routes. Packages is a tab under /admin/market-access/packages.
Read, preview and counts require pages.read. Draft writes also require
pages.edit and publication changes also require pages.publish. The server
checks the full intersection for each write.

GET /api/v1/admin/dashboard/summary returns metrics and updatedAt.
Without pages.read the metrics object is empty and the UI skips the request.
Totals cover nondeleted draft, in_review, scheduled and published records.
Published and draft counters match status exactly. Pages and services show
all three, technologies show total and published, programs and packages
show totals. The editor manages draft and published records only.

Five time-bounded aggregations share a snapshot. One session-scoped React
provider supplies cards, navigation totals and the Packages tab. A queued
refresh coalesces overlapping requests on focus, manual refresh and successful
mutations. No automatic write retries, persistent cache, polling or server push.
Session changes discard the protected tree. Unavailable reports remain
distinct from zero. No new query dependency is needed.

Edge verified the four lists and editors at 320, 375, 390, 768, 1024,
1280, 1440, 1920 and 2560 CSS pixels in both schemes, checking document
overflow. Normal text contrast on surfaces is 17.72 and 16.97 to one
respectively. Muted text is 5.95 and 6.91 to one. These are selected
token checks. Physical devices and screen readers remain pending.

## Phase 06 local Pages workspace

In the isolated authenticated shell, Pages now links to /admin/pages.
The preview configuration remains unchanged. The page list uses server
pagination, search, template and status filters and sortable headers.
A named loading status and error alert are mutually exclusive. Only a
successful list response can display the empty state. The table retains
its controls during refresh. See [editor details](CMS_CONTENT_ARCHITECTURE.md).

## Boundary and routes

Phase 05 Batch A covers steps 5.1–5.5. Run `pnpm.cmd --filter web dev`
and visit `http://localhost:3000/design-preview` on the default port.
The server page checks NODE_ENV before rendering, disables indexing and
returns notFound outside development. The preview is public to anyone who
can reach that dev server. It contains no account, protected information,
business action or API client. The public root stays separate.

Batch B adds an (auth) group for login, MFA and enrollment plus disabled
forgot/reset information. /wp-admin goes only to /admin/login. The
(protected) group covers dashboard, profile and security. Server checks
run for the layout and each page before rendering data. No ordinary server
or production sign-in is enabled. Preview navigation stays independent.

## Design system

Use [manual shadcn installation](https://ui.shadcn.com/docs/installation/manual)
and [Tailwind v4](https://ui.shadcn.com/docs/tailwind-v4) conventions.
components.json defines new-york, neutral CSS variables, RSC, TSX, Lucide,
an empty Tailwind config path and the existing @/* alias. The local Button,
Sheet and Hint are project adaptations using cn and Radix primitives.
The header uses Radix DropdownMenu directly. No CLI runtime is needed.
Add only required components and review their semantic token dependencies.

Next 16.5.1, React 19.3.1, Tailwind 4.3.3, TypeScript 5.9.3, ESLint 9.39.5,
Node 22.23.3 and pnpm 11.13.1 were used. Exact additions:

| Package | Version | License |
| --- | --- | --- |
| radix-ui | 1.8.4 | MIT |
| clsx | 2.1.1 | MIT |
| tailwind-merge | 3.7.3 | MIT |
| lucide-react | 1.91.0 | ISC |
| @fontsource/poppins | 5.3.1 | OFL-1.1 |
| @fontsource-variable/inter | 5.3.2 | OFL-1.1 |
| sass (development) | 1.109.0 | MIT |
| playwright-core (development) | 1.66.0 | Apache-2.0 |

Install with the frozen lockfile and strict peer checks. The direct npm
advisory lookup returned no entries for these versions. The optional
@parcel/watcher build script is denied. Sass uses existing platform
packages. A clean offline frozen install with strict peers verified transitive
tslib resolution without cache edits. Scarf's install script is explicitly
denied as well. The clean check used an empty modules tree with the local
package store and removed the temporary installation afterward.

Next local fonts package Latin Poppins 600 and variable Inter at build
time. Use system fallbacks for other scripts. Review Bangla typography
before localization. Tailwind handles composition and responsive utilities.
SCSS modules own layout. The admin.scss entry uses @use and scopes runtime
properties to admin and preview pages, including portaled controls. _tokens.scss defines
purple, green, lavender, mint, white, accessible green and both text colors,
surface, background, foreground, muted, primary, secondary, accent, border,
input, focus, status, sidebar and chart roles. Dark overrides follow the admin preference. The preview mark is illustrative and does not replace an approved logo.

## Composition and accessibility

The server page passes EmptyState into the interactive AdminShell.
LoadingState is available for future real loading. AdminHeader contains
AdminBreadcrumbs, the disclosure controls, an appearance menu and disabled
search and notification controls. AdminSidebar renders the same
typed data on desktop and mobile. Six groups contain 27 items. In preview, Dashboard
alone links to the preview. Other items announce unavailable and have no
handlers. Permission hints never authorize access. Resolve the longest
segment-boundary match and supply only human-readable child labels.

At 1024px the sidebar switches from modal navigation to 256px desktop
navigation with a 72px rail. The header is 64px. Use native disclosure
groups, focus-visible outlines, scrollable navigation, accessible labels,
rail tooltips, Escape dismissal and focus restoration. No animation is
required for navigation. Selected light contrast ratios are 5.27:1 for
accessible green on mint, 5.74:1 for secondary text on white, 8.02:1 for
white on active purple and 11.60:1 for sidebar labels. Full WCAG 2.2 AA
acceptance still requires assistive technology, zoom and device review.

## Verification and future work

Run `pnpm.cmd --filter web test` for six navigation and seven additional admin tests.
With Edge installed and no competing Next process, run
`pnpm.cmd --filter web test:browser` for a temporary loopback server.
After building, use `pnpm.cmd --filter web test:browser --production`.
The test runner controls its own Next instance. Edge passed at 320, 375,
390, 768, 1024, 1280, 1440, 1920 and 2560 CSS pixels with reduced motion.
Tests covered overflow, landmarks, focus, drawer trapping and dismissal,
rail widths, scrolling, group toggling, tooltip visibility and route denial.
Screenshots are ignored under .turbo/admin-review. No browser binaries
were installed. Production preview returns 404. Protected visits redirect to sign-in.

## Batch B foundations

Use native forms and React state with Zod 4.6.7 (MIT) for strict DTOs and
password boundaries. qrcode.react 4.2.0 (ISC) renders enrollment locally.
Both are exact web dependencies. No direct advisory was returned for
either version. No query cache, chart library, email service or extra
form framework is required. See AUTHENTICATION_ARCHITECTURE.md for
the fixed-origin disposable transport and failure boundaries.

The login, enrollment and verification URLs share an in-memory challenge
layout. A refresh cannot restore that challenge. Only account roles and
effective keys are shown. Name, email, account status and editing are absent
from the authenticated read contract. Account security supports session
revocation, both logout scopes and code regeneration with confirmation.
Current session identity comes from the server's current boolean.

The overview offers two real account shortcuts and ten metric slots.
MetricCard distinguishes numeric ready values including zero, loading,
unavailable, denied and failed states. No source is connected. Five
report areas and activity remain unavailable. No fabricated records or
chart samples are used. Role visibility is not an authorization decision.

DataTable takes typed column definitions, stable IDs and accessible native
table headers. Its local query sorts and filters visible values before
paging. Only the bounded owned session dataset uses this mode. Remote mode
accepts already authorized rows, total and a controlled query callback.
Future endpoints must authorize and paginate on the server and validate
sort/filter keys. No export is provided.

### Isolated browser procedure

On the approved Windows test host with Edge, the verified MongoDB binary
and ports 3000, 5000 and 37017 free, run
`pnpm.cmd --filter api test:full-stack`. The named lifecycle selects
browser verification using the same --disposable guard, index manifest,
seed checks and connection ownership checks as test:database. The process
creates a synthetic operator, random key and a temporary Next source copy
without environment files. It passes synthetic credentials in memory via
IPC. Browser requests are limited to the two localhost origins. No
authentication test endpoint is added. A test-only IPC signal expires one
synthetic session by exact ID for rejection testing. The runner removes
the dependency junction before removing its own directory. Run separately
from builds and the regular database suite. This is not OS egress isolation.

Batch C is local and pending owner review.
Production activation remains blocked. The later Batch A authorization
is limited to the isolated Pages workspace.
## Admin appearance and access (Phase 05 Batch C)

AdminTheme wraps admin pages and the isolated design preview only. Radix
radio items support keyboard selection, checkmarks and focus return.
The root inherits semantic tokens when an admin marker is present, so
body-level portals receive the same palette. Public pages have no marker.
This does not modify Phase 08 website themes. No package was added.

The first server render uses system CSS. A layout effect reads only
`openmed.admin.appearance` (light, dark or system) from local storage.
Invalid values resolve to system. Storage failures leave tab-local state.
Media query and storage listeners are removed on unmount. Explicit choices
may briefly show the OS palette before hydration on slow initial loads.
No inline bootstrap, CSP exception or account preference API is required.

Calculated text/surface contrast in light and dark respectively is 14.55
and 15.34 for foreground, 5.74 and 9.62 for muted text, 11.46 and 9.65
for primary text, 6.22 and 7.97 for error text. Input borders measure
4.65 and 6.20, focus rings 6.54 and 8.96. These are selected token
pairs only. Labels, checkmarks and locks convey status independently.

### Navigation inventory

IDs below are documentation slugs derived from the stable display labels.
A dash means there is no operational route. Locked items appear only
with the listed key. Analytics and Automation lack an approved key.
Preview retains all 27 labels separately. Profile is a self-service
account action outside the inventory at /admin/profile.

| ID | Label | Group | Route | Requirement | State | Scope |
| --- | --- | --- | --- | --- | --- | --- |
| dashboard | Dashboard | Overview | /admin/dashboard | MFA session | Isolated | Own workspace |
| analytics | Analytics | Overview | — | None | Hidden | No approved mapping |
| pages | Pages | Content management | /admin/pages | pages.read | Isolated | In-scope resources |
| page-builder | Page Builder | Content management | — | pages.edit | Locked | In-scope resources |
| services | Services | Content management | /admin/services | pages.read | Isolated | In-scope resources |
| technologies | Technologies | Content management | /admin/technologies | pages.read | Isolated | In-scope resources |
| market-access | Market Access | Content management | /admin/market-access | pages.read | Includes Packages | In-scope resources |
| blog | Blog | Content management | — | pages.read | Locked | In-scope resources |
| news | News | Content management | — | news.publish | Locked | Approved publication |
| case-studies | Case Studies | Content management | — | pages.read | Locked | In-scope resources |
| academy | Academy | Content management | — | pages.read | Locked | In-scope resources |
| faqs | FAQs | Content management | — | pages.read | Locked | In-scope resources |
| media-library | Media Library | Content management | — | media.manage | Locked | Approved assets |
| themes | Themes | Appearance | — | themes.manage | Locked | In-scope resources |
| navigation | Navigation | Appearance | — | menus.manage | Locked | In-scope resources |
| header-and-footer | Header and Footer | Appearance | — | settings.manage | Locked | Public settings only |
| leads-and-crm | Leads and CRM | Business | — | leads.read | Locked | Assigned leads for Support, scoped otherwise |
| forms | Forms | Business | — | forms.manage | Locked | In-scope resources |
| campaigns | Campaigns | Business | — | campaigns.manage | Locked | Approved campaign |
| ai-chatbot | AI Chatbot | AI and marketing | — | chatbot.manage | Locked | Recent authentication and approval |
| whatsapp | WhatsApp | AI and marketing | — | settings.manage | Locked | Public settings only |
| seo | SEO | AI and marketing | — | seo.manage | Locked | In-scope resources |
| automation | Automation | AI and marketing | — | None | Hidden | No approved mapping |
| users-and-roles | Users and Roles | System | — | users.read | Locked | Read only, no assignment |
| security | Security | System | /admin/security | MFA session | Isolated | Own sessions |
| audit-logs | Audit Logs | System | — | audit.read | Locked | In-scope resources |
| settings | Settings | System | — | settings.manage | Locked | Public settings only |

### Disposable role verification

| Role | Expected | Actual | Visible | Hidden | Locked | Exact keys compared |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| super-admin | 22 | 22 | 25 | 2 | 23 | users.read, users.manage, roles.manage, audit.read, pages.read, pages.edit, pages.publish, media.manage, themes.manage, menus.manage, settings.manage, forms.manage, leads.read, leads.assign, leads.update, leads.export, notes.manage, news.publish, campaigns.manage, seo.manage, knowledge.approve, chatbot.manage |
| administrator | 12 | 12 | 22 | 5 | 20 | users.read, pages.read, pages.edit, pages.publish, media.manage, themes.manage, menus.manage, settings.manage, forms.manage, news.publish, campaigns.manage, seo.manage |
| content-editor | 3 | 3 | 12 | 15 | 10 | pages.read, pages.edit, media.manage |
| seo-manager | 2 | 2 | 11 | 16 | 9 | pages.read, seo.manage |
| sales-manager | 4 | 4 | 3 | 24 | 1 | leads.read, leads.assign, leads.update, notes.manage |
| support-agent | 2 | 2 | 3 | 24 | 1 | leads.read, notes.manage |

Hidden includes the two unmapped entries. The role test authenticates
synthetic fixtures through real password and MFA services, transfers
ephemeral sessions via private IPC and uses distinct Edge contexts.
It compares SSR profile keys to the backend matrix and checks navigation,
report visibility, restricted cards and recent activity. The separate
main lifecycle performs the interactive login. No role switcher exists.

`pages.read` covers five editorial cards and
publishing activity. News, media and campaigns use their navigation keys.
Lead cards and two reports require leads.read. Any future counts must be
scoped on the server, including Support assignments. Visitor and traffic
containers never accept data without a contract. Restricted values are
discarded before rendering. Audit activity requires audit.read. Quick
actions lead only to the user's own profile and session management.

The protected layout and its three pages set `instant = false`. These
segments can block for a session check or redirect. Instant validation
of the denied dashboard previously produced a development console error.
The browser assertion remains in place. Other routes retain the default.

The final isolated preview copy passed 27 mode/width selections and
18 light/dark shell checks across the nine widths above. Edge also tested
keyboard selection, focus return, reload, invalid storage, two-tab sync,
system changes and reset screen appearance. These combinations apply to
the preview, not every account state. The earlier authenticated run
covered nine widths with both system color preferences. The extended
authenticated report-count and computed color assertions also passed.

### Screenshot isolation

Playwright Core 1.66.0 hides the caret by temporarily setting inline
styles. During the first dashboard redirect, the inactive sign-in form
could be visible before React hydrated its email and password inputs.
In three controlled Edge rounds, the default early screenshot changed
both input styles and caused three hydration errors during capture.
No screenshot and caret: "initial" produced no changes or errors. A
default screenshot after opening and dismissing the hydrated Radix menu
still mutated both inputs but produced no hydration errors. The original
failure was timing-dependent. No theme or SSR change was needed.

Use caret: "initial" for every capture. The login test observes input
style changes and keeps the browser error assertion. The preview waits for
fonts and a keyboard-dismissed menu to restore focus. The first full-stack
navigation allows up to 120 seconds for fresh compilation. Subsequent
navigation keeps its existing timeout.

Use `pnpm.cmd --filter web test:browser` for preference, keyboard and
responsive checks, then the production variant for boundary checks.
Screenshots remain under ignored .turbo/admin-review. No account screens
containing credentials or enrollment material should be captured.

### Profile test scope

The original page-wide role text query reported intermittent ambiguity.
The failure log did not retain the matched nodes. At 390, 1440 and
2560 pixels, and in eight additional immediate dashboard-to-profile
transitions, Edge returned one visible paragraph in a section under main.
No hidden copy or separate mobile profile was observed. The historical
second element remains unidentified.

The profile now names its Assigned roles and Effective permissions
regions via their headings. Both browser suites require exactly one
visible paragraph with the expected role in the first region. Role
fixtures compare the list items from the second region to the full
server matrix. No positional selection or relaxed strictness is used.
