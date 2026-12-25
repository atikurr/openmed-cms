

## Phase 06 isolated business content

See [Catalog contracts](CMS_CONTENT_ARCHITECTURE.md). The four modules
reuse scoped pages.read for lists, details, previews, selectors and counts.
Creating and editing additionally require pages.edit. Publishing and
withdrawing additionally require pages.publish. Matrix V2.0 is unchanged.
The guarded Express factory alone mounts the routes. Production remains
disabled. The dashboard projection and catalog share the MFA session and
no-store policy. The public site has no new catalog routes.

## Phase 06 Batch A local scope

The guarded application adds the Pages API and a private Next.js editor.
See [CMS content](CMS_CONTENT_ARCHITECTURE.md) for the isolated HTTP and
publication contracts. Ordinary startup exposes no CMS writes. Earlier
phase inventories describe their respective checkpoints.
# OpenMed Solutions — System Architecture

## 1. Document Information

- Project: OpenMed CMS
- Document: System Architecture
- Version: 1.0.0
- Architecture Status: Approved
- Approval Date: 2026-12-12
- Project Version: 0.1.0
- Repository: openmed-cms
- Architecture Type: Modular Full-Stack Monorepo

## 2. Project Overview

OpenMed CMS is a custom healthcare business website and
content management platform developed for OpenMed Solutions.

The platform will provide a responsive, SEO-friendly public
website and a secure administration dashboard.

Administrators will manage website content, pages, services,
appearance, navigation, media, inquiries, announcements,
promotional popups, SEO settings, and AI chatbot settings.

The system will not depend on WordPress or PHP.

## 3. Architecture Objectives

- Maintainable and modular codebase.
- Secure authentication and authorization.
- Responsive public website and administration dashboard.
- Dynamic content management.
- Configurable page builder and appearance system.
- Search engine optimization.
- Scalable REST API architecture.
- AI-powered business assistance.
- Business process automation.
- Reliable deployment and maintenance.
- Strict TypeScript implementation.

## 4. High-Level Architecture

    Website Visitors and Administrators
                    |
                  HTTPS
                    |
          Next.js Web Application
          /                     \
    Public Website          Admin Dashboard
          \                     /
             Versioned REST API
                    |
          Node.js + Express.js
                    |
          Business Logic Modules
                    |
        ---------------------------
        |       |        |        |
     MongoDB  Media     AI       n8n
              Storage  Services  Automation

The frontend and backend are independently deployable
applications managed within a single monorepo.

The backend is responsible for authorization, validation,
business logic, and database operations.

The frontend must not directly access the database.

## 5. Technology Stack

### 5.1 Development Foundation

| Technology | Current Version |
|---|---|
| Node.js | 22.23.3 |
| pnpm | 11.13.1 |
| Turborepo | 2.11.14 |
| TypeScript | 5.9.3 |
| Git | 2.55.0 |
| Next.js | 16.5.1 |
| Express.js | 5.3.0 |
| Tailwind CSS | 4.3.3 |

Versions represent the initial development baseline.
The package manifests and lockfile are the authoritative
sources for installed dependency versions.

### 5.2 Frontend Technologies

- Next.js App Router
- React
- TypeScript
- Tailwind CSS
- SCSS Modules
- shadcn/ui
- Lucide React
- TanStack Query
- React Hook Form
- Zod
- TipTap
- dnd-kit
- Recharts
- Zustand where necessary

### 5.3 Backend Technologies

- Node.js
- Express.js
- TypeScript
- MongoDB
- Mongoose
- Zod
- Argon2id
- Server-side sessions
- Helmet
- CORS
- Express Rate Limit
- Pino
- Swagger / OpenAPI

### 5.4 External Integrations

- Cloudinary for media management
- n8n for workflow automation
- LLM provider for AI chatbot
- Vector search for advanced RAG
- Transactional email provider
- Google Search Console
- Google Analytics
- Sentry for application monitoring
- Cloudflare for DNS and edge protection

External integrations are planned unless explicitly
recorded as implemented in PROJECT_PROGRESS.md.

### 5.5 Testing Technologies

- ESLint
- Prettier
- Vitest
- Supertest
- Playwright
- Postman
- Lighthouse

## 6. Monorepo Architecture

The project uses pnpm workspaces and Turborepo.

A single root workspace configuration and lockfile
will manage application dependencies.

### 6.1 Target Project Structure

    openmed-cms/
    |
    |-- apps/
    |   |-- web/
    |   |   |-- public/
    |   |   |-- src/
    |   |   |-- package.json
    |   |   |-- tsconfig.json
    |   |   |-- eslint.config.mjs
    |   |   |-- .env.local
    |   |   |-- .env.example
    |   |
    |   |-- api/
    |       |-- src/
    |       |-- package.json
    |       |-- tsconfig.json
    |       |-- eslint.config.mjs
    |       |-- .env
    |       |-- .env.example
    |
    |-- packages/
    |   |-- shared-types/
    |   |-- validation/
    |   |-- ui/
    |   |-- eslint-config/
    |   |-- typescript-config/
    |
    |-- docs/
    |-- tests/
    |-- scripts/
    |-- .github/
    |-- .gitignore
    |-- package.json
    |-- pnpm-workspace.yaml
    |-- pnpm-lock.yaml
    |-- turbo.json
    |-- README.md

This is the target structure.

Shared packages and additional directories will be created
when required rather than generating unused abstractions.

## 7. Frontend Architecture

The frontend contains both the public website and the
administration dashboard.

### 7.1 Target Frontend Structure

    apps/web/src/
    |
    |-- app/
    |   |-- (public)/
    |   |-- admin/
    |   |   |-- (auth)/
    |   |   |-- (dashboard)/
    |   |-- wp-admin/
    |   |-- layout.tsx
    |   |-- globals.css
    |
    |-- components/
    |   |-- ui/
    |   |-- public/
    |   |-- admin/
    |   |-- shared/
    |   |-- blocks/
    |
    |-- features/
    |-- hooks/
    |-- lib/
    |-- services/
    |-- stores/
    |-- styles/
    |-- types/
    |-- utils/
    |-- config/

### 7.2 Public Website

The public website will support:

- Responsive navigation and layouts
- Dynamic homepage sections
- Interactive world map
- Medical device registration services
- Manufacturer services
- Market access programs
- Traders and EPC services
- Healthcare AI services
- Academy and training
- Blog and news
- Case studies
- Frequently asked questions
- Contact and inquiry forms
- Promotional entry popup
- Direct WhatsApp contact
- AI business chatbot
- Dynamic SEO metadata

Only approved and published content will be publicly
available.

### 7.3 Administration Dashboard

The administration dashboard will provide:

- Authentication
- Role-based navigation
- Dashboard analytics
- Page management
- Dynamic page builder
- Service management
- Technology management
- Blog and news management
- Media library
- Theme and appearance settings
- Header and footer management
- Popup management
- WhatsApp configuration
- AI chatbot configuration
- Form management
- Lead management
- SEO management
- User and role management
- Audit logs
- System settings

The dashboard will use a professional SaaS-style interface.

### 7.4 Rendering Strategy

- Static generation for suitable public content.
- Server-side rendering where required.
- Controlled caching and revalidation.
- Server Components by default where appropriate.
- Client Components for interactive features.
- No public caching of private administration data.

## 8. Backend Architecture

The backend follows a modular Express.js architecture.

Business modules will remain independently maintainable
within a single backend application.

### 8.1 Target Backend Structure

    apps/api/src/
    |
    |-- config/
    |-- constants/
    |-- controllers/
    |-- middlewares/
    |-- models/
    |-- modules/
    |-- repositories/
    |-- routes/
    |-- services/
    |-- types/
    |-- utils/
    |-- validators/
    |-- app.ts
    |-- server.ts

Shared directories are intended for cross-cutting
functionality.

Feature-specific logic should remain inside its
corresponding module.

### 8.2 Feature Module Pattern

    modules/
    |-- example/
        |-- example.routes.ts
        |-- example.controller.ts
        |-- example.service.ts
        |-- example.repository.ts
        |-- example.model.ts
        |-- example.validation.ts
        |-- example.types.ts

Not every module requires every layer.

Additional layers should be introduced only when they
provide meaningful separation of responsibilities.

### 8.3 Backend Request Lifecycle

    HTTP Request
         |
    Server-generated request ID
         |
    HTTP logging middleware (completion or abort)
         |
    Security Middleware
         |
    Rate Limiting
         |
    Request Validation
         |
    Authentication
         |
    Authorization
         |
    Controller
         |
    Service
         |
    Repository / Model
         |
    Database
         |
    Standard API Response

Authentication and authorization are required for
protected endpoints.

Public endpoints must still enforce input validation,
appropriate rate limits, and data access restrictions.

#### API logging

Pino emits JSON to stdout in production. Development uses pino-pretty.
LOG_LEVEL accepts trace, debug, info, warn, error, fatal or silent.
The default is info except in tests, which default to silent. Invalid
configuration emits a synchronous fatal record with field names to stderr
before startup exits.

pino-http reuses the trusted request ID. Completion events contain the method,
allowlisted route, status when available and duration in milliseconds.
Success uses info, 4xx and client aborts use warn, and 5xx uses error.
Unknown paths map to unclassified. Extend LOG_ROUTES only with safe static
labels. Never include raw URLs, headers, query values, payloads or customer data.
Use fixed LOG_MESSAGES and allowlisted fields. Log safe error codes only.
Application error events share the request ID with HTTP summaries.

### 8.4 Planned Backend Modules

- Auth
- Users
- Roles
- Permissions
- Sessions
- Pages
- Page Sections
- Services
- Technologies
- Market Access
- Packages
- Themes
- Navigation
- Media
- Blog
- News
- Popups
- WhatsApp
- Forms
- Leads
- Chatbot
- Knowledge Base
- SEO
- Redirects
- Analytics
- Notifications
- Automation
- Settings
- Audit Logs
- Health

## 9. REST API Architecture

### 9.1 API Versioning

All application APIs will use versioned routes.

Base path:

    /api/v1

### 9.2 API Namespaces

| Namespace | Purpose |
|---|---|
| /api/v1/public | Published public content |
| /api/v1/auth | Authentication |
| /api/v1/admin | Protected administration |
| /api/v1/webhooks | Verified external integrations |
| /api/v1/health | Application health |

The backend must enforce access control independently
of frontend route protection.

### 9.3 Success Response

    {
      "success": true,
      "data": {}
    }

### 9.4 Error Response

    {
      "success": false,
      "error": {
        "code": "ERROR_CODE",
        "message": "Safe error message"
      }
    }

Production error responses must not expose stack traces,
credentials, database internals, or sensitive details.

### 9.5 Pagination

List endpoints will support validated pagination,
filtering, and sorting.

Pagination limits must be bounded.
Keep totalPages equal to the actual count of pages. At MAX_PAGE (10,000),
hasNextPage is false even if the dataset extends beyond the offset limit.

### 9.6 API documentation

The OpenAPI 3.0.4 document in apps/api/src/config/openapi.ts describes
API v1. Only GET /api/v1/health and GET /api/v1/health/ready are published.
The reusable schemas cover success, error, validation issues, pagination
and both status payloads. All documented responses include X-Request-ID.

| GET path | Purpose |
|---|---|
| /api/v1/docs | Read-only Swagger UI |
| /api/v1/openapi.json | Machine-readable specification |

API_DOCS_ENABLED accepts only true or false. Omit it to enable docs in
development and disable them in test and production. Explicitly enabling
docs exposes them to callers who can reach the API. No login is implemented.
Disabled routes and assets return the standard 404 for ordinary GETs.
Keep API_DOCS_ENABLED=false in production deployment templates until
documentation access controls have been implemented and verified.

All documentation requests pass through the existing security stack.
Only the HTML response replaces the deny-all API CSP with a policy allowing
same-origin scripts, CSS and connections, plus local and data images.
The router serves two fixed distribution files and a local initializer.
Remote validation, URL configuration overrides and interactive submissions
are disabled. Keep future private operations out of the public document.

## 10. Database Architecture

The [Phase 03 database plan](DATABASE_ARCHITECTURE.md) records the corrected
business requirements, validation boundaries and implementation status.
Step 3.1 configuration is complete. The permanent database safety rules in
AGENTS.md and DATABASE_ARCHITECTURE.md apply to all phases.

### 10.1 Database Technology

- MongoDB
- Mongoose ODM
- Development database: openmed_cms
- Separate development and production environments
- Separate production Atlas infrastructure and credentials are mandatory.
  Name checks alone cannot verify deployment separation.
- Production requires an explicit MONGODB_DB_NAME, verified TLS and
  explicit collection and index management. Readiness checks the active
  Mongoose name and driver handle against the validated database selection.

### 10.2 Planned Collections

- users
- roles
- permissions
- sessions
- passwordResets
- mfaCredentials (embedded recovery codes)
- loginHistory
- pages
- pageSections
- pageRevisions
- services
- technologies
- programs
- packages
- themes
- menus
- media
- posts
- news
- announcements
- caseStudies
- trainingPrograms
- faqs
- popups
- whatsappSettings
- chatbotSettings
- knowledgeDocuments
- chatSessions
- forms
- leads
- seoSettings
- redirects
- siteSettings
- notifications
- auditLogs

Collection names and schemas will be finalized during
the database architecture phase.

### 10.3 Database Standards

- Validated schemas
- Appropriate indexes
- Unique constraints where required
- Created and updated timestamps
- Controlled data retention
- Least-privilege database credentials
- Secure network configuration
- Backup and restore procedures
- Protection against NoSQL injection
- Auditable administrative operations

## 11. Authentication and Authorization

Step 3.2 defines eight offline Mongoose schemas, including audit logs.
See [the authentication persistence contract](DATABASE_ARCHITECTURE.md#32-authentication-and-authorization-p0)
for visibility, index declarations and Phase 04 responsibilities.
Services, runtime authorization and administrator provisioning remain pending.

### 11.1 Authentication

- Email and password authentication
- Argon2id password hashing
- Revocable server-side sessions
- Secure HttpOnly cookies
- Appropriate SameSite configuration
- Session expiration
- Session revocation
- Password reset
- Multi-factor authentication
- Login rate limiting
- No public administrator registration

Session storage implementation will be finalized
during the authentication development phase.

### 11.2 Authorization

The system will use role-based access control with
granular permissions.

Planned roles include:

- Super Admin
- Administrator
- Content Editor
- SEO Manager
- Sales Manager
- Support Agent

Additional roles may be introduced according to
approved business requirements.

All protected backend operations must enforce
permissions independently.

### 11.3 Administration Routes

    /admin/login
    /admin/dashboard
    /admin/forgot-password
    /admin/reset-password
    /admin/profile
    /admin/security

The following compatibility route will redirect
to the administration login page:

    /wp-admin

The redirect is for convenience only and is not
a security control.

## 12. CMS and Page Builder Architecture

The CMS will separate draft content from published content.

The page builder will use structured, validated blocks
registered in an approved component registry.
Preserve all 21 approved types in the [owner's catalog](DATABASE_ARCHITECTURE.md#approved-page-builder-catalog).
Published revisions are
immutable. Edit independent drafts and restore history into a new draft.

Planned capabilities include:

- Create and edit pages
- Add and remove sections
- Reorder sections
- Duplicate blocks
- Edit content
- Configure appearance
- Responsive preview
- Save drafts
- Publish and unpublish
- Schedule publishing
- Content revisions
- Restore previous versions

Arbitrary JavaScript execution and unsanitized HTML
will not be permitted through the page builder.

## 13. Theme and Appearance Architecture

The appearance system will use validated design tokens
and CSS custom properties.

Administrators will manage:

- Brand colors
- Typography
- Logo and favicon
- Buttons
- Layout spacing
- Header
- Footer
- Navigation
- Section appearance
- Approved animations
- Responsive visibility

Theme changes must support preview and controlled
publishing.

## 14. Media Architecture

Cloudinary is the selected media integration.

Planned controls include:

- Authorized uploads
- Signed upload requests
- File type validation
- File size limits
- Image optimization
- Alternative text
- Media usage tracking
- Restricted private documents
- Controlled file deletion

Media credentials must remain server-side.

## 15. Business Communication Features

### 15.1 Breaking News

- Configurable headline ticker
- Scheduled announcements
- Expiration dates
- Priority ordering
- Administration controls
- Accessible pause functionality

### 15.2 Promotional Popup

- Website entry trigger
- Default once-per-session frequency
- Configurable promotional content
- Medical device registration promotion
- Editable call-to-action
- Responsive design
- Accessible dismissal and focus management
- Scheduling and analytics

Business and regulatory claims must be verified
before publication.

### 15.3 WhatsApp

- Direct floating contact button
- Default bottom-left position
- Configurable business phone number
- Configurable prefilled message
- No intermediate popup
- No automatic message sending
- Optional click analytics

## 16. AI Chatbot Architecture

The AI chatbot will provide business information
about OpenMed Solutions.

### 16.1 Planned AI Capabilities

- English and Bangla communication
- Approved company knowledge
- Service information
- Frequently asked questions
- Lead collection with consent
- Human support handoff
- Retrieval-augmented generation
- Usage monitoring
- Budget controls

### 16.2 AI Request Flow

    Website Chat Widget
             |
      Secure Chat API
             |
      Input Validation
             |
      Knowledge Retrieval
             |
         LLM Provider
             |
      Response Validation
             |
       Website Response

### 16.3 AI Safety Requirements

- No medical diagnosis or treatment advice.
- No unsupported regulatory guarantees.
- No unrestricted database access.
- No disclosure of internal credentials.
- Protection against prompt injection.
- Rate limits and spending limits.
- Minimal personal data collection.
- Human escalation when information is uncertain.

The AI provider and production model will be selected
after reviewing quality, privacy, cost, and availability.

## 17. Automation Architecture

n8n will handle approved business workflows.

Planned workflows include:

- New lead notifications
- Inquiry acknowledgment
- Lead assignment
- Follow-up reminders
- AI-assisted inquiry summaries
- Content approval notifications
- Business reports
- Workflow failure alerts

Webhook integrations must use authentication,
input validation, replay protection where applicable,
and idempotency controls.

Business records must be stored before triggering
external automation.

## 18. SEO Architecture

The public website will support:

- Dynamic page titles
- Meta descriptions
- Canonical URLs
- Open Graph metadata
- Social sharing metadata
- XML sitemap
- Robots.txt
- Structured data
- Breadcrumbs
- Redirect management
- Search-friendly URLs
- Semantic HTML
- Image alternative text
- Internal linking
- Search Console integration

Draft and private content must not be included
in the public sitemap.

Robots directives are not a substitute for
authentication or authorization.

## 19. Security Architecture

Security must be implemented throughout development.

### 19.1 Frontend Security

- Content Security Policy
- Safe content rendering
- Rich text sanitization
- Protected administration routes
- No client-side secrets
- Safe external links

### 19.2 Backend Security

- Helmet security headers
- Restricted CORS
- Input validation
- Request body limits
- Rate limiting
- Authentication
- Authorization
- CSRF protection
- Secure session handling
- Safe error responses
- Structured logging

### 19.3 Infrastructure Security

- HTTPS
- Restricted database access
- Environment secret management
- Dependency scanning
- Monitoring and alerts
- Backup and recovery
- Least-privilege service accounts

### 19.4 Security Verification

Security controls must be tested before
production deployment.

The presence of security middleware does not
establish complete application security.

## 20. Environment Architecture

### 20.1 Local Development

| Application | Address |
|---|---|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:5000 |
| API Health | http://localhost:5000/api/v1/health |

The backend currently binds to the local loopback
interface for development.

Production network binding will be configured
according to the selected hosting platform.

### 20.2 Environment Files

Backend:

    apps/api/.env
    apps/api/.env.example

Frontend:

    apps/web/.env.local
    apps/web/.env.example

Actual environment files must not be committed.

Environment templates must contain only safe
examples and placeholders.

Variables prefixed with NEXT_PUBLIC_ are exposed
to the browser and must not contain secrets.

## 21. Deployment Architecture

Proposed production services:

| Component | Proposed Platform |
|---|---|
| Frontend | Vercel |
| Backend | Railway / Render / VPS |
| Database | MongoDB Atlas |
| Media | Cloudinary |
| DNS and Edge | Cloudflare |
| Automation | n8n |
| Monitoring | Sentry |
| CI/CD | GitHub Actions |

Production providers, account eligibility, pricing,
regions, and resource limits must be reviewed
before deployment.

No paid service is approved solely by this document.

## 22. Performance and Accessibility

Target requirements:

- Responsive layouts from 320px to 2560px.
- WCAG 2.2 AA accessibility.
- Mobile Lighthouse performance score of 90+.
- Accessibility score of 95+.
- Best Practices score of 95+.
- SEO score of 95+.
- LCP of 2.5 seconds or less.
- INP of 200 milliseconds or less.
- CLS of 0.1 or less.

Core Web Vitals targets apply at the 75th percentile.

These are engineering targets, not verified results.

## 23. Development Workflow

Root development command:

    pnpm.cmd run dev

Code quality checking:

    pnpm.cmd run lint

TypeScript verification:

    pnpm.cmd run typecheck

Production build:

    pnpm.cmd run build

Dependency compatibility:

    pnpm.cmd peers check

### 23.1 Backend foundation checks

Run from the workspace root on a supported Node.js release (verified on
22.23.3). The root typecheck and lint commands include the API test and
regression script checks. The API is the only workspace with a test target.

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd test
pnpm.cmd exec turbo run test:coverage
pnpm.cmd exec turbo run test:regression
git diff --check
```

To run subsets from the root use `pnpm.cmd --filter api` followed by
`test:unit`, `test:integration`, `typecheck:tests` or `lint:tests`.
Vitest uses separate Node forks, V8 coverage across src/**/*.ts and
Supertest against the existing Express app. A test-only Express harness
exercises validation without registering a public endpoint. The limit
test exhausts the real in-memory policy in its own worker.

Vite environment loading is disabled. Synthetic settings override connection
values before application imports. Unit and integration workers block
mongoose.connect. The lifecycle fixture starts the server entry point in
a separate Node process on an OS-assigned loopback port with a mocked
connection. It checks HTTP closure, invokes Mongoose disconnect without a
live database and verifies clean process exit. Windows uses an IPC-triggered
SIGTERM event. POSIX sends SIGTERM directly. External processes and the
standalone regression runs are outside the Vitest coverage totals.
See apps/api/coverage/index.html and coverage-summary.json in that directory.

### 23.2 Postman

Import both JSON files from apps/api/tests/postman. Select a copy of the
example environment. Set baseUrl to the isolated development API including
/api/v1 without a trailing slash. Enable documentation there. Choose
readinessStatus 200 for a connected development API or 503 for an isolated
disconnected fixture. Run the collection in order. Expect eight requests
and 24 assertions including intentionally rejected requests. Never target
production. The collection contains no secrets or database write operations.

## 24. Version Control Strategy

- Single Git repository.
- Main branch as the primary integration branch.
- Private GitHub repository recommended.
- Feature branches for significant changes.
- Meaningful commit messages.
- No committed credentials.
- Review before production releases.
- CI checks before production deployment.

Repository visibility and initial push must
be verified separately.

## 25. Architecture Decision Records

| ID | Decision | Status |
|---|---|---|
| ADR-001 | Turborepo monorepo | Approved |
| ADR-002 | Next.js frontend | Approved |
| ADR-003 | Express.js REST API | Approved |
| ADR-004 | MongoDB database | Approved |
| ADR-005 | Strict TypeScript | Approved |
| ADR-006 | Server-side sessions | Approved |
| ADR-007 | Role-based authorization | Approved |
| ADR-008 | Structured CMS page builder | Approved |
| ADR-009 | Cloudinary media integration | Approved |
| ADR-010 | AI business chatbot with RAG | Approved |
| ADR-011 | n8n automation | Approved |
| ADR-012 | WordPress-style login redirect | Approved |
| ADR-013 | Direct WhatsApp button | Approved |
| ADR-014 | Separate promotional popup | Approved |
| ADR-015 | Versioned REST API | Approved |
| ADR-016 | Security throughout development | Approved |

## 26. Outstanding Decisions

- Production hosting provider
- Production database plan
- Session storage implementation
- AI provider and model
- Vector search implementation
- Email service provider
- Production domain configuration
- Backup retention policy
- Data retention policy
- Production infrastructure budget

These decisions will be finalized during their
corresponding development phases.

## 27. Current Implementation Status

Implemented and previously verified:

- Local development environment
- Next.js application initialization
- Express.js application initialization
- TypeScript configuration
- Turborepo task execution
- Versioned health and readiness endpoints
- MongoDB connection lifecycle via Mongoose
- Step 3.2 authentication schemas and offline tests
- Step 3.6 News and promotional models (offline, see DATABASE_ARCHITECTURE.md)
- Step 3.7 AI and SEO persistence (offline, see DATABASE_ARCHITECTURE.md)
- Step 3.8 index registry and dry-run planners (offline, see [inventory](DATABASE_OPERATIONS.md))
- Step 3.3 CMS content models (offline)
- Step 3.4 Theme and appearance models (offline)
- Step 3.5 form versions, consent, leads and CRM history models (offline). See DATABASE_ARCHITECTURE.md for the 23 new
  collection declarations across Steps 3.3–3.5 and repository requirements.
- Step 3.1 identity, TLS and pool validation with separate read-only
  development verification of ping, readiness and disconnection
- Phase 02 backend foundation, including Vitest, Supertest and Postman checks
- Owner-confirmed development Atlas target: ping, live readiness, one-record
  CRUD, cleanup and disconnection verified. The isolated verification
  collection is outside the application data model. See PROJECT_PROGRESS.md.
- Standard API responses, pagination and centralized error handling
- Tracked frontend and API environment templates
- Initial Git commit and previously verified push
- Standard 404 response
- Request IDs, Helmet, CORS, rate limits, request validation and JSON controls
- API security regression script with 14 previously passing cases
- Pino lifecycle and HTTP logging with isolated logging regression tests
- Versioned OpenAPI JSON, local Swagger UI and documentation regression tests
- Frontend and backend lint checks
- Frontend and backend production builds
- Git remote configuration
- Git identity configuration

Pending or requiring final verification:

- Workspace cleanup audit
- Final repository secret audit
- Repository privacy configuration
- Comprehensive automated test suites
- Production deployment identity and credential separation, least privilege,
  network isolation, retention, backups and restore drills
- Distributed rate limiting, trusted proxy topology, HTTPS and real
  deployment shutdown with active requests and a live database
- Authentication and authorization
- CMS and business functionality
- Production deployment
- Complete security testing

Detailed progress must be maintained in
PROJECT_PROGRESS.md.

## 28. Architecture Governance

All phases follow [Coding standards](CODING_STANDARDS.md) for maintained
application code, scripts, tests and configuration. The root Prettier
configuration controls layout and ESLint checks code quality. Review
formatting separately from changes to validation, data contracts and
middleware. Phase 03 passed all eight offline steps and the approved
isolated persistence checks. See the evidence in [Database operations](DATABASE_OPERATIONS.md).

This document defines the approved technical
direction for OpenMed CMS.

Significant architecture changes must be documented,
reviewed, and approved before implementation.

Implementation details may evolve as requirements,
security considerations, and dependency compatibility
are evaluated.

---

## Phase 05 admin shell

Steps 5.1–5.5 use a development-only design preview. See
[Admin dashboard architecture](ADMIN_DASHBOARD_ARCHITECTURE.md) for the
component, token, navigation and server-side access boundaries.
Batch B adds guarded dashboard, profile and security routes. Only the
isolated full-stack runner can complete sign-in. Default and production
startup redirect protected requests to the inactive login interface.
Metrics and analytics are unavailable until authorized sources exist.
Batch C adds admin-only light, dark and system preferences and filters
workspace navigation by validated effective permissions. Public site
themes remain separate. Account actions require server authentication.
Future business operations must enforce backend scope and ownership.

## Phase 04 authentication boundary

[Authentication architecture](AUTHENTICATION_ARCHITECTURE.md) defines
Batch A. The password stage cannot authenticate an HTTP client. The
real API and OpenAPI retain their existing routes. Keep administrator
creation private, activation blocked and authorization default-deny.

Batch C integrates the approved V2.0 authorization matrix, browser-bound
CSRF and mandatory MFA in the isolated harness only. See
[Authentication architecture](AUTHENTICATION_ARCHITECTURE.md) for contracts.
The disposable factory mounts authentication in the real Express stack.
Default startup and operational OpenAPI remain unchanged. Prefer same-origin HTTPS, exact credentialed CORS,
host-only Secure HttpOnly Lax cookies and explicitly trusted proxies.

Batch B keeps server-side revocable credentials. Only the disposable
runner can build the synthetic lifecycle services. No new HTTP or
OpenAPI path is registered. Prefer HTTPS on one origin, retain exact
credentialed CORS and avoid broad proxy trust. See the unmounted
contracts and proposed permission matrix in AUTHENTICATION_ARCHITECTURE.md.

End of System Architecture Document.
