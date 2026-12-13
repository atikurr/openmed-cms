# Admin dashboard architecture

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
properties to the preview document, including portaled controls. Extend
the scope deliberately for authenticated routes. _tokens.scss defines
purple, green, lavender, mint, white, accessible green and both text colors,
surface, background, foreground, muted, primary, secondary, accent, border,
input, focus, status, sidebar and chart roles. Dark overrides are foundations
only. The preview mark is illustrative and does not replace an approved logo.

## Composition and accessibility

The server page passes EmptyState into the interactive AdminShell.
LoadingState is available for future real loading. AdminHeader contains
AdminBreadcrumbs, the disclosure controls, a preview menu and disabled
search, theme and notification controls. AdminSidebar renders the same
typed data on desktop and mobile. Six groups contain 27 items. Dashboard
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

Run `pnpm.cmd --filter web test` for four navigation and four additional admin tests.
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

Batch C remains pending approval for steps 5.9 and 5.10 only.
No production activation or Phase 06 work is authorized.
