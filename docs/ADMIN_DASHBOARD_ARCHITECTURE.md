# Admin dashboard architecture

## Boundary and routes

Phase 05 Batch A covers steps 5.1–5.5. Run `pnpm.cmd --filter web dev`
and visit `http://localhost:3000/design-preview` on the default port.
The server page checks NODE_ENV before rendering, disables indexing and
returns notFound outside development. The preview is public to anyone who
can reach that dev server. It contains no account, protected information,
business action or API client. The public root stays separate.

There is intentionally no /admin/dashboard page or authentication form.
Unregistered protected paths return 404. Add server-side guards before
registering any protected route. Do not use this preview as an access gate.
The future /wp-admin redirect requires a real /admin/login destination.
No redirect or operational authentication was added in this batch.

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

Run `pnpm.cmd --filter web test` for four Node navigation tests.
With Edge installed and no competing Next process, run
`pnpm.cmd --filter web test:browser` for a temporary loopback server.
After building, use `pnpm.cmd --filter web test:browser --production`.
The test runner controls its own Next instance. Edge passed at 320, 375,
390, 768, 1024, 1280, 1440, 1920 and 2560 CSS pixels with reduced motion.
Tests covered overflow, landmarks, focus, drawer trapping and dismissal,
rail widths, scrolling, group toggling, tooltip visibility and route denial.
Screenshots are ignored under .turbo/admin-review. No browser binaries
were installed. Production preview and both dashboard probes returned 404.

Batch B planning covers profile, cards and analytics/table foundations
(5.6–5.8) subject to data and authentication readiness. Batch C planning
covers theme control and permission-based navigation (5.9–5.10). Require
owner approval for each batch. Keep all Phase 04 operational gates intact.
