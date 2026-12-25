
# OpenMed Solutions — Master Development Roadmap

## 1. Document Information

- Project: OpenMed CMS
- Roadmap Version: 3.0
- Status: Approved
- Project Version: 0.1.0
- Documentation Date: 2026-12-12
- Development Approach: Phase-by-phase
- Architecture: Modular Full-Stack Monorepo
- Architecture Reference: ARCHITECTURE.md
- Required across all phases: [Coding standards](CODING_STANDARDS.md)

## 2. Project Mission

Develop a secure, scalable, responsive, SEO-friendly
healthcare business website and custom content management
system for OpenMed Solutions.

The platform will provide a professional public website
and a powerful administration dashboard without relying
on WordPress or PHP.

Administrators will control website content, appearance,
navigation, services, media, business inquiries, SEO,
announcements, promotional campaigns, and AI integrations.

## 3. Development Principles

1. Follow the approved development roadmap.
2. Complete one development step at a time.
3. Verify implementation before marking a step complete.
4. Do not skip security requirements.
5. Maintain strict TypeScript standards.
6. Avoid unnecessary dependencies and abstractions.
7. Verify dependency compatibility before installation.
8. Keep credentials outside version control.
9. Separate development and production environments.
10. Maintain responsive and accessible interfaces.
11. Document important technical decisions.
12. Update PROJECT_PROGRESS.md after completed steps.
13. Update CHAT_HANDOVER.md before transferring chats.
14. Obtain approval for significant architecture changes.
15. Never claim unverified functionality as completed.

## 4. Development Priority Levels

### P0 — Critical Foundation

- Development environment
- Backend foundation
- Database architecture
- Authentication
- Authorization
- Security controls
- Environment configuration

### P1 — Essential MVP Features

- Administration dashboard
- Content management
- Basic page builder
- Theme management
- Public website
- Media library
- Business inquiry forms
- Lead management
- Breaking news
- Promotional popup
- WhatsApp direct contact
- Basic AI chatbot
- Essential automation
- Technical SEO
- Testing and deployment

### P2 — Advanced Features

- Advanced visual page builder
- Advanced theme customization
- Full RAG knowledge base
- Advanced CRM functionality
- Advanced form builder
- Advanced analytics
- Custom permission management
- Advanced automation
- Advanced campaign management

### P3 — Extended Features

- Optional multilingual website
- Additional business integrations
- Extended reporting
- Future business modules
- Additional scalability improvements

Detailed feature boundaries will be maintained in
MVP_SCOPE.md and ADVANCED_FEATURES.md.

---

# Phase 00 — Project Analysis

Priority: P0

Objective:

Understand business requirements, analyze the reference
website, and approve the technical direction.

## Development Steps

- [x] 0.1 Reference website analysis
- [x] 0.2 Content and page inventory
- [x] 0.3 Requirements confirmation
- [x] 0.4 MVP and advanced feature selection
- [x] 0.5 Architecture approval

## Deliverables

- Reference website analysis
- Website inventory
- Software requirements
- Security requirements
- Feature priority plan
- MVP scope
- Advanced feature plan
- Approved architecture

## Status

Planning and architecture approval completed.

Documentation consolidation is in progress.

Reference website live rendering and official business
content require additional verification.

---

# Phase 01 — Development Environment

Priority: P0

Objective:

Establish a reliable full-stack development environment.

## Development Steps

- [x] 1.1 Node.js, Git, and VS Code setup
- [x] 1.2 pnpm configuration
- [x] 1.3 Project root initialization
- [x] 1.4 Turborepo setup
- [x] 1.5 Next.js frontend initialization
- [x] 1.6 Express.js backend initialization
- [x] 1.7 TypeScript, ESLint, and environment setup
- [ ] 1.8 Git, GitHub, and project documentation

The original roadmap grouped project root initialization
under environment setup. The implementation numbering
above reflects the actual development sequence.

## Step 1.8 — Detailed Tasks

- [x] Local Git initialization
- [x] Git identity configuration
- [x] GitHub repository creation
- [x] Git remote configuration
- [x] Existing environment file exclusion
- [x] Dependency compatibility verification
- [ ] Final workspace cleanup verification
- [x] Environment template tracking verification
- [x] Architecture approval
- [x] Architecture documentation creation
- [ ] Remaining project documentation
- [ ] Final secret exclusion audit
- [x] Initial Git commit
- [ ] Repository privacy verification
- [x] GitHub push verification

## Deliverables

- Working monorepo
- Running Next.js frontend
- Running Express.js backend
- TypeScript configuration
- ESLint configuration
- Environment configuration
- Git repository
- Project documentation

## Completion Criteria

- Frontend starts successfully.
- Backend starts successfully.
- Health endpoint responds successfully.
- TypeScript checks pass.
- Lint checks pass.
- Production builds pass.
- Dependency compatibility checks pass.
- Environment files are protected.
- Initial commit is created.
- Repository synchronization is verified.

## Status

In progress.

Current phase progress: 7 of 8 major steps completed.

---

# Phase 02 — Backend Foundation

Priority: P0

Objective:

Establish a maintainable and secure backend architecture.

## Development Steps

- [x] 2.1 Express server foundation
- [x] 2.2 Modular folder structure
- [x] 2.3 Database connection
- [x] 2.4 API versioning
- [x] 2.5 Standard API response format
- [x] 2.6 Centralized error handling
- [x] 2.7 Security middleware
- [x] 2.8 Structured logging (Pino)
- [x] 2.9 Swagger / OpenAPI documentation
- [x] 2.10 Postman testing and broader backend foundation testing

Phase 02 completed on 2026-12-13. Automated checks and the separately
authorized live development database verification are recorded in
PROJECT_PROGRESS.md. Phase 03 architecture is approved in principle with
corrections in DATABASE_ARCHITECTURE.md.

## Deliverables

- Modular Express application
- Database connection configuration
- Standard response utilities
- Application error classes
- Request validation middleware
- Security middleware
- Structured logging
- API documentation
- Postman collection

Existing Phase 01 backend functionality must be reviewed
and reused instead of unnecessarily rebuilding it.

---

# Phase 03 — Database Architecture

Priority: P0

Objective:

Design and implement the MongoDB data architecture.

## Development Steps

- [x] 3.1 MongoDB Atlas and database configuration
- [x] 3.2 Authentication models (offline)
- [x] 3.3 Content models (offline)
- [x] 3.4 Appearance models (offline)
- [x] 3.5 Lead models (offline)
- [x] 3.6 News and popup models (offline)
- [x] 3.7 AI and SEO models (offline)
- [x] 3.8 Indexes and seed data (offline and disposable verification)

Phase 03 is technically complete at the approved persistence boundary.
The owner approved finalization. See [Database operations](DATABASE_OPERATIONS.md).
Later services, production permissions and deployment remain separate.

## Deliverables

- MongoDB connection
- Mongoose schemas
- Database relationships
- Database indexes
- Validation rules
- Safe seed scripts
- Database documentation

Database credentials must remain server-side.

---

# Phase 04 — Authentication and Authorization

Technically accepted in the isolated environment only. Checkmarks cover
synthetic verification, with operational dependencies tracked separately.

Priority: P0

Objective:

Implement secure administrator access and permissions.

## Development Steps

- [x] 4.1 Authentication module
- [x] 4.2 Argon2id password hashing
- [x] 4.3 Super Admin creation (synthetic activation verified, real provisioning blocked)
- [x] 4.4 Login API (MFA flow verified in disposable Express, normal startup disabled)
- [x] 4.5 Secure server-side sessions (disposable MFA sessions verified, deployment pending)
- [x] 4.6 Cookie configuration (local transport tests, deployment pending)
- [x] 4.7 Logout (revocation verified, CSRF verified in disposable Express, normal startup disabled)
- [x] 4.8 Password reset (atomic synthetic flow verified, provider pending)
- [x] 4.9 Role-based access control (Batch C finalized, disposable only)
- [x] 4.10 CSRF protection (Batch C finalized, disposable only)
- [x] 4.11 Two-factor authentication (Batch C finalized, disposable only)
- [x] 4.12 Authentication security testing (local evidence in PROJECT_PROGRESS, activation review pending)

## Deliverables

- Secure login system
- Session management
- Password reset workflow
- Role and permission system
- Protected backend endpoints
- Protected administration routes
- Authentication audit records

## Administration Entry Routes

- /admin/login
- /admin/dashboard
- /wp-admin

The /wp-admin route redirects to /admin/login.

There will be no public administrator registration.

---

# Phase 05 — Administration Dashboard

Steps 5.1–5.5 are accepted in a development-only preview. This phase is incomplete.

Priority: P1

Objective:

Build a professional SaaS-style administration interface.

## Development Steps

- [x] 5.1 shadcn/ui setup
- [x] 5.2 SCSS design system
- [x] 5.3 Dashboard layout
- [x] 5.4 Sidebar
- [x] 5.5 Header and breadcrumbs
- [x] 5.6 Profile settings (isolated sign-in and read-only profile verified locally, editing deferred)
- [x] 5.7 Dashboard cards (foundation finalized, operational sources pending)
- [x] 5.8 Analytics and data tables (foundation finalized, live metrics unavailable)
- [x] 5.9 Light, dark and system mode (verified in isolation)
- [x] 5.10 Permission-based navigation (verified in isolation)

## Deliverables

- Responsive dashboard
- Reusable UI components
- Navigation system
- Profile management
- Theme switching
- Accessible forms and tables
- Permission-aware interface

Dashboard statistics must use actual available data.
Phase 05 acceptance is limited to isolated functionality and foundations.
Profile editing, production activation and live data integrations remain pending.

---

# Phase 06 — CMS Content Management

Batch A (6.1–6.4) is local and pending owner review. See
[CMS content](CMS_CONTENT_ARCHITECTURE.md) for verification and limits.
Deletion, duplication and archival remain unavailable pending policy.

Priority: P1

Objective:

Enable administrators to manage website content.

## Development Steps

- [x] 6.1 Page CRUD APIs within the approved isolated scope
- [x] 6.2 Page management interface
- [x] 6.3 Rich text editor
- [x] 6.4 Publishing workflow
- [ ] 6.5 Service management
- [ ] 6.6 Technology management
- [ ] 6.7 Market Access modules
- [ ] 6.8 Package management
- [ ] 6.9 Blog management
- [ ] 6.10 Case studies and Academy
- [ ] 6.11 Content revisions
- [ ] 6.12 CMS testing

## Deliverables

- Page management
- Business content management
- Draft and published content separation
- Content scheduling
- Content revisions
- Content restoration
- SEO fields
- Slug management

Unverified company information must remain unpublished.

---

# Phase 07 — Dynamic Page Builder

Priority: P1 / P2

Objective:

Allow administrators to build and customize website pages
without editing application source code.

## Development Steps

- [ ] 7.1 Block schema
- [ ] 7.2 Component registry
- [ ] 7.3 Drag-and-drop functionality
- [ ] 7.4 Section controls
- [ ] 7.5 Content editing
- [ ] 7.6 Style controls
- [ ] 7.7 Responsive preview
- [ ] 7.8 Reusable templates
- [ ] 7.9 Publishing
- [ ] 7.10 Page builder testing

## Deliverables

- Structured content blocks
- Component registry
- Section management
- Visual editing
- Responsive previews
- Reusable templates
- Controlled publishing

Basic structured editing belongs to the MVP.

Advanced visual editing, nested layouts, and extended
template functionality may be delivered after the MVP.

Arbitrary JavaScript and unsanitized HTML are prohibited.

---

# Phase 08 — Theme and Appearance

Priority: P1 / P2

Objective:

Provide centralized control of website appearance.

## Development Steps

- [ ] 8.1 Theme model
- [ ] 8.2 Brand colors
- [ ] 8.3 Typography
- [ ] 8.4 Logo and favicon
- [ ] 8.5 Header builder
- [ ] 8.6 Footer builder
- [ ] 8.7 Layout controls
- [ ] 8.8 Theme preview and publishing

## Deliverables

- Validated design tokens
- Global brand settings
- Typography settings
- Header and footer management
- Theme customization
- Theme preview
- Controlled theme activation

---

# Phase 09 — Public Website

Priority: P1

Objective:

Develop the responsive and SEO-friendly public website.

## Development Steps

- [ ] 9.1 Public website layout
- [ ] 9.2 Responsive header
- [ ] 9.3 Homepage
- [ ] 9.4 Interactive world map
- [ ] 9.5 Technology sections
- [ ] 9.6 Manufacturers page
- [ ] 9.7 Market Access page
- [ ] 9.8 Traders and EPC page
- [ ] 9.9 About page
- [ ] 9.10 Healthcare AI and other services
- [ ] 9.11 Academy and case studies
- [ ] 9.12 Blog pages
- [ ] 9.13 Contact and legal pages
- [ ] 9.14 Dynamic routing

## Additional Required Content

- Medical device registration service page
- Service listing and details
- News listing and details
- Frequently asked questions
- Market assessment form
- Project inquiry form

## Deliverables

- Responsive public website
- Dynamic CMS-driven content
- Interactive world map
- Search-friendly page routes
- Business inquiry interfaces
- Accessible navigation
- Optimized public assets

The approved website inventory defines the complete
public page requirements.

---

# Phase 10 — Media Library

Priority: P1

Objective:

Provide secure media upload and management functionality.

## Development Steps

- [ ] 10.1 Cloudinary setup
- [ ] 10.2 Signed uploads
- [ ] 10.3 Media library interface
- [ ] 10.4 File management
- [ ] 10.5 Upload validation
- [ ] 10.6 Image optimization
- [ ] 10.7 Media usage tracking

## Deliverables

- Secure media uploads
- Image and document management
- Media search and filtering
- Alternative text management
- Optimized image delivery
- Restricted private document access

---

# Phase 11 — Forms and Lead Management

Priority: P1 / P2

Objective:

Collect and manage legitimate business inquiries.

## Development Steps

- [ ] 11.1 Form schema
- [ ] 11.2 Form builder
- [ ] 11.3 Market assessment form
- [ ] 11.4 Project partner form
- [ ] 11.5 Contact forms
- [ ] 11.6 Spam protection
- [ ] 11.7 Lead dashboard
- [ ] 11.8 Sales pipeline
- [ ] 11.9 Notifications and testing

## Required Business Forms

- General contact
- Medical device registration inquiry
- Market assessment
- Project partner inquiry
- Academy inquiry

## Deliverables

- Validated business inquiry forms
- Consent management
- Lead storage
- Lead assignment
- Lead status management
- Search and filtering
- Authorized data export
- Business notifications

The platform is not intended to collect clinical
patient records.

---

# Phase 12 — Breaking News

Priority: P1

Objective:

Provide configurable website announcements.

## Development Steps

- [ ] 12.1 News database
- [ ] 12.2 News CRUD API
- [ ] 12.3 News management interface
- [ ] 12.4 Headline ticker
- [ ] 12.5 Scheduling and expiration
- [ ] 12.6 News details and testing

## Deliverables

- Administration news manager
- Homepage headline ticker
- Scheduled announcements
- Expiration controls
- Priority ordering
- Accessible pause functionality

The ticker should be hidden when no active
announcement is available.

---

# Phase 13 — WhatsApp Direct Chat

Priority: P1

Objective:

Enable direct communication with OpenMed Solutions.

## Development Steps

- [ ] 13.1 WhatsApp settings model
- [ ] 13.2 Configuration API
- [ ] 13.3 Floating WhatsApp icon
- [ ] 13.4 Direct WhatsApp link
- [ ] 13.5 Administration settings
- [ ] 13.6 Responsive testing and analytics

## Deliverables

- Floating WhatsApp icon
- Configurable business phone number
- Configurable prefilled message
- Page visibility settings
- Responsive positioning
- Optional click analytics

## Approved Behavior

- Default position: bottom-left.
- Direct navigation to WhatsApp.
- No intermediate chat popup.
- No automatic message sending.
- No collection of private WhatsApp conversations.

---

# Phase 13A — Promotional Popup

Priority: P1 / P2

Objective:

Provide a configurable website entry promotion.

## Development Steps

- [ ] 13A.1 Popup model
- [ ] 13A.2 Popup CRUD API
- [ ] 13A.3 Administration popup manager
- [ ] 13A.4 Responsive modal
- [ ] 13A.5 Medical registration template
- [ ] 13A.6 Website entry trigger
- [ ] 13A.7 Call-to-action configuration
- [ ] 13A.8 Design controls
- [ ] 13A.9 Scheduling
- [ ] 13A.10 Analytics
- [ ] 13A.11 Accessibility
- [ ] 13A.12 Integration testing

## Deliverables

- Configurable promotional modal
- Medical device registration promotion
- Editable content and images
- Configurable call-to-action
- Frequency controls
- Campaign scheduling
- Accessible dismissal
- Optional campaign analytics

## Approved Default Behavior

- Trigger: website entry.
- Frequency: once per session.
- Responsive across supported devices.
- User can dismiss the popup.
- Separate from the WhatsApp contact button.

Medical device registration claims must be verified
before publication.

---

# Phase 14 — AI Chatbot and RAG

Priority: P1 / P2

Objective:

Provide an AI-powered business information assistant.

## Development Steps

- [ ] 14.1 AI provider selection
- [ ] 14.2 Chatbot settings
- [ ] 14.3 Chat widget
- [ ] 14.4 Secure chat API
- [ ] 14.5 Knowledge base
- [ ] 14.6 Document processing
- [ ] 14.7 Embeddings
- [ ] 14.8 Vector search and RAG
- [ ] 14.9 Chat history
- [ ] 14.10 Lead collection
- [ ] 14.11 Usage and budget controls
- [ ] 14.12 Accuracy and security testing

## Deliverables

- AI business chatbot
- English and Bangla support
- Approved company knowledge base
- Business service assistance
- Consent-based lead collection
- Human support handoff
- Usage monitoring
- Spending limits
- Retrieval-augmented generation

## Approved Default Behavior

- Widget position: bottom-right.
- Business information only.
- No medical diagnosis or treatment advice.
- No unsupported regulatory guarantees.
- No unrestricted database access.

The MVP may use a smaller approved knowledge base.

Advanced document ingestion, embeddings, and vector
retrieval belong to the extended RAG implementation.

---

# Phase 15 — n8n Automation

Priority: P1 / P2

Objective:

Automate approved business processes.

## Development Steps

- [ ] 15.1 n8n configuration
- [ ] 15.2 Secure webhooks
- [ ] 15.3 Lead notification
- [ ] 15.4 Lead assignment
- [ ] 15.5 Follow-up workflows
- [ ] 15.6 AI integration
- [ ] 15.7 Content approval
- [ ] 15.8 Workflow testing

## Deliverables

- Secure automation integration
- Business inquiry notifications
- Inquiry acknowledgment
- Lead assignment workflows
- Follow-up workflows
- AI-assisted summaries
- Failure notifications
- Workflow documentation

Business records must be saved before external
automation is triggered.

---

# Phase 16 — Advanced SEO

Priority: P1 / P2

Objective:

Implement comprehensive technical SEO.

## Development Steps

- [ ] 16.1 Global SEO settings
- [ ] 16.2 Dynamic metadata
- [ ] 16.3 Canonical URLs
- [ ] 16.4 Social sharing metadata
- [ ] 16.5 XML sitemap
- [ ] 16.6 Robots.txt
- [ ] 16.7 Structured data
- [ ] 16.8 Redirect management
- [ ] 16.9 SEO checklist
- [ ] 16.10 Search Console and GA4

## Deliverables

- Global and page-level SEO settings
- Dynamic metadata
- Canonical URLs
- Open Graph metadata
- Structured data
- Dynamic sitemap
- Robots directives
- Redirect manager
- Search Console integration
- Privacy-aware analytics

Only eligible published pages should be indexed.

SEO implementation does not guarantee search rankings.

---

# Phase 17 — Security Hardening

Priority: P0

Objective:

Perform comprehensive application security verification.

## Development Steps

- [ ] 17.1 Architecture security review
- [ ] 17.2 Route protection
- [ ] 17.3 Injection prevention
- [ ] 17.4 CSP and security headers
- [ ] 17.5 Session security
- [ ] 17.6 Login protection
- [ ] 17.7 Upload security
- [ ] 17.8 Webhook security
- [ ] 17.9 Secrets management
- [ ] 17.10 Audit logs
- [ ] 17.11 Dependency scanning
- [ ] 17.12 Security regression tests

## Deliverables

- Security verification report
- Authentication and authorization tests
- Input validation tests
- Session security tests
- Upload security tests
- Dependency audit
- Secret exclusion audit
- Security regression tests

Security must be implemented during every phase.

This phase provides additional hardening and verification,
not the first introduction of security controls.

---

# Phase 18 — Performance and Accessibility

Priority: P1

Objective:

Optimize website speed, usability, and accessibility.

## Development Steps

- [ ] 18.1 Rendering strategy
- [ ] 18.2 Caching
- [ ] 18.3 Image optimization
- [ ] 18.4 Font optimization
- [ ] 18.5 Bundle optimization
- [ ] 18.6 Database optimization
- [ ] 18.7 Accessibility audit
- [ ] 18.8 Lighthouse testing

## Performance Targets

| Metric | Target |
|---|---|
| Mobile Lighthouse Performance | 90+ |
| Accessibility | 95+ |
| Best Practices | 95+ |
| SEO | 95+ |
| LCP | 2.5 seconds or less |
| INP | 200 milliseconds or less |
| CLS | 0.1 or less |

Core Web Vitals targets apply at the 75th percentile.

## Accessibility Targets

- WCAG 2.2 AA
- Keyboard navigation
- Visible focus indicators
- Accessible forms
- Accessible modal dialogs
- Semantic HTML
- Appropriate color contrast
- Reduced motion support
- Responsive layouts from 320px to 2560px

These are targets and must be measured before
claiming compliance.

---

# Phase 19 — Testing and Quality Assurance

Priority: P0 / P1

Objective:

Verify functionality, security, and reliability.

## Development Steps

- [ ] 19.1 Unit tests
- [ ] 19.2 API tests
- [ ] 19.3 Postman tests
- [ ] 19.4 Authentication tests
- [ ] 19.5 CMS tests
- [ ] 19.6 Lead management tests
- [ ] 19.7 AI and automation tests
- [ ] 19.8 Responsive tests
- [ ] 19.9 End-to-end tests
- [ ] 19.10 Bug fixing and acceptance testing

## Deliverables

- Automated test suites
- API test collection
- End-to-end test coverage
- Responsive testing report
- Security regression results
- Bug tracking records
- User acceptance testing report

Testing must also occur throughout earlier phases.

---

# Phase 20 — Production Deployment

Priority: P0 / P1

Objective:

Deploy the verified application to production.

## Development Steps

- [ ] 20.1 Production configuration
- [ ] 20.2 CI/CD pipeline
- [ ] 20.3 Production database
- [ ] 20.4 Backend deployment
- [ ] 20.5 Frontend deployment
- [ ] 20.6 Media configuration
- [ ] 20.7 Domain and DNS
- [ ] 20.8 HTTPS verification
- [ ] 20.9 Monitoring
- [ ] 20.10 Launch approval

## Proposed Infrastructure

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Railway / Render / VPS |
| Database | MongoDB Atlas |
| Media | Cloudinary |
| DNS | Cloudflare |
| Automation | n8n |
| Monitoring | Sentry |
| CI/CD | GitHub Actions |

## Deployment Requirements

- Production environment isolation
- Secure environment variables
- HTTPS configuration
- Database access restrictions
- Production monitoring
- Backup and restore verification
- Security acceptance testing
- Final business content approval
- Final launch approval

Providers, pricing, account eligibility, and production
budget must be reviewed before activation.

---

# Phase 21 — Documentation and Maintenance

Priority: P1

Objective:

Provide long-term project maintainability.

## Development Steps

- [ ] 21.1 Project README
- [ ] 21.2 API documentation
- [ ] 21.3 Administrator user manual
- [ ] 21.4 Deployment guide
- [ ] 21.5 Backup and restore guide
- [ ] 21.6 Maintenance plan

## Deliverables

- Complete developer documentation
- Administrator user guide
- API reference
- Deployment documentation
- Troubleshooting guide
- Backup and restore procedures
- Security maintenance plan
- Dependency update policy

Documentation must be maintained throughout development,
not postponed entirely until the final phase.

---

# 5. Phase Dependencies

## Foundation

Phase 00
    |
Phase 01
    |
Phase 02
    |
Phase 03
    |
Phase 04

## CMS and Public Website

Phase 04
    |
Phase 05
    |
Phase 06
    |
Phase 07
    |
Phase 08
    |
Phase 09

## Business Functionality

Phase 09
    |
Phase 10 - Media Library
Phase 11 - Forms and Leads
Phase 12 - Breaking News
Phase 13 - WhatsApp
Phase 13A - Promotional Popup
Phase 14 - AI Chatbot
Phase 15 - Automation

## Production Readiness

Phase 16 - SEO
    |
Phase 17 - Security Hardening
    |
Phase 18 - Performance and Accessibility
    |
Phase 19 - Testing and QA
    |
Phase 20 - Production Deployment
    |
Phase 21 - Documentation and Maintenance

Some modules may require earlier shared infrastructure.

Phase ordering represents the primary development
sequence rather than a strict prohibition on preparing
dependencies earlier.

# 6. Master Phase Tracker

| Phase | Name | Status |
|---|---|---|
| 00 | Project Analysis | Approved |
| 01 | Development Environment | In Progress |
| 02 | Backend Foundation | Completed |
| 03 | Database Architecture | 8/8 offline steps, isolated verification pending |
| 04 | Authentication and Authorization | Pending |
| 05 | Administration Dashboard | Pending |
| 06 | CMS Content Management | Pending |
| 07 | Dynamic Page Builder | Pending |
| 08 | Theme and Appearance | Pending |
| 09 | Public Website | Pending |
| 10 | Media Library | Pending |
| 11 | Forms and Lead Management | Pending |
| 12 | Breaking News | Pending |
| 13 | WhatsApp Direct Chat | Pending |
| 13A | Promotional Popup | Pending |
| 14 | AI Chatbot and RAG | Pending |
| 15 | n8n Automation | Pending |
| 16 | Advanced SEO | Pending |
| 17 | Security Hardening | Pending |
| 18 | Performance and Accessibility | Pending |
| 19 | Testing and QA | Pending |
| 20 | Production Deployment | Pending |
| 21 | Documentation and Maintenance | Pending |

Total development phases: 23.

# 7. Definition of Done

A development step is considered complete when:

1. Required functionality is implemented.
2. Relevant files are created or updated.
3. TypeScript checks pass where applicable.
4. Lint checks pass where applicable.
5. Relevant tests pass.
6. Security requirements are reviewed.
7. Expected behavior is verified.
8. Known limitations are documented.
9. Project progress is updated.
10. Required user approval is obtained.

A phase must not be marked complete solely because
code has been generated.

# 8. Development Time Estimates

The initial 10–12 hour target represents an initial
foundation sprint, not a complete production CMS.

Indicative engineering estimates:

| Scope | Estimated Effort |
|---|---|
| Initial foundation sprint | 10–12 hours |
| Essential MVP | 65–130 hours |
| Advanced functionality | 40–100+ additional hours |

Estimates are provisional and may change based on:

- Implementation complexity
- Dependency compatibility
- Testing results
- Business content availability
- External service availability
- Security requirements
- User acceptance feedback

No fixed production completion date is guaranteed.

# 9. Development Communication Protocol

Each development instruction should include:

1. Current phase and step.
2. Step objective.
3. Required file paths.
4. Complete code or precise changes.
5. Terminal commands.
6. Expected output.
7. Verification procedure.
8. Security considerations.
9. Known limitations.
10. Next development step.

Explanations should be provided in simple Bangla.

Source code, technical identifiers, and project
documentation should be written in English.

Development must pause at verification checkpoints
until the required confirmation is received.

# 10. Documentation Registry

| File | Purpose |
|---|---|
| ARCHITECTURE.md | Approved technical architecture |
| DATABASE_ARCHITECTURE.md | Phase 03 design, configuration contract and approval boundaries |
| MASTER_ROADMAP.md | Development roadmap |
| WEBSITE_INVENTORY.md | Website pages and content |
| SOFTWARE_REQUIREMENTS.md | Functional and non-functional requirements |
| SECURITY_REQUIREMENTS.md | Security standards and controls |
| FEATURE_PRIORITY.md | Feature prioritization |
| MVP_SCOPE.md | Essential release scope |
| ADVANCED_FEATURES.md | Extended functionality |
| PROJECT_PROGRESS.md | Verified development progress |
| CHAT_HANDOVER.md | Development continuation context |

# 11. Roadmap Governance

The approved roadmap is the primary development guide.

Implementation details may change when required by
security, compatibility, or verified business needs.

Significant changes must be documented and approved.

PROJECT_PROGRESS.md is the authoritative record of
verified implementation progress.

This roadmap describes planned development and does
not establish that pending features are implemented.

---

End of Master Development Roadmap.
