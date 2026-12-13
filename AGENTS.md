# OpenMed Solutions development instructions

Continue the existing custom healthcare business website and CMS on main.
Maintain security, accessibility, responsiveness and SEO. The dashboard will
manage pages, appearance, navigation, services, media, leads, news, popups,
WhatsApp, chatbot settings and SEO. Plan /wp-admin as a redirect to
/admin/login. This project has no WordPress dependency.

## Before changing files

- Follow [Coding standards](docs/CODING_STANDARDS.md) on every task in
  every phase, including frontend, backend, shared code, configuration,
  scripts and tests. Read the standards before editing. Separate mechanical
  formatting from semantic refactoring and preserve existing contracts.
- Read [architecture](docs/ARCHITECTURE.md), [roadmap](docs/MASTER_ROADMAP.md),
  [database architecture](docs/DATABASE_ARCHITECTURE.md),
  [progress](docs/PROJECT_PROGRESS.md) and [handover](docs/CHAT_HANDOVER.md).
  Inspect Git status and history, relevant source, package and workspace
  configuration, and apps/api/scripts/security-regression.ts. Follow scoped
  instructions including apps/web/AGENTS.md for frontend work.
- Treat architecture and roadmap as approved direction. Use progress for
  verified milestones and source for actual behavior. Report discrepancies.
  Preserve existing work and middleware order. Document and justify any
  necessary changes. Obtain approval for significant architecture changes.
- Explain progress and decisions in simple Bangla. Write code, identifiers,
  file names, comments, technical docs and commit messages in English.

## Approved direction

- Use pnpm and Turborepo with strict TypeScript in both apps. Check manifests
  for actual versions and installed features. Verify compatibility before
  adding necessary packages. Document reasons and obtain approval before upgrades.
- Web targets Next.js App Router, Tailwind CSS, shadcn/ui, admin SCSS, Lucide,
  TanStack Query, React Hook Form, Zod, TipTap, dnd-kit, Recharts and Zustand
  where needed.
- API targets Node.js, Express REST, MongoDB Atlas via Mongoose, Zod, Helmet,
  CORS, rate limiting, Pino and Swagger/OpenAPI. Use Argon2id, revocable
  server-side sessions and role-based access control for authentication
  and authorization.
- Use Cloudinary or approved storage, Redis where required, n8n and approved
  business knowledge for chatbot retrieval (RAG). Planned testing and CI
  include Vitest, Supertest, Playwright and GitHub Actions.

## Security boundaries

- Use least privilege. Keep environments separate. Never print real environment
  files, expose or log credentials, keys, cookies, tokens or secrets, or commit
  secret files. Keep private data away from unapproved external services.
- Never weaken protections to pass tests or allow arbitrary executable scripts
  in CMS content. Limit chatbot answers to approved business information.
  Exclude medical diagnosis and treatment advice.
- Require explicit approval for destructive database operations and production
  deployments. Never rewrite Git history or force-push.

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

For live read-only checks use a separate process. Disable autoCreate and
autoIndex before opening the connection and prevent model initialization.
Keep AGENTS.md and docs/DATABASE_ARCHITECTURE.md consistent.

## Each approved step

1. Identify scope, dependencies and compatibility. Give a short plan with
   phase, step, objective and relevant paths. Keep unrelated debt separate.
2. Implement related changes together in the workspace. Preserve existing
   contracts. Pause at required approval checkpoints.
3. Run `pnpm.cmd format:check` and relevant functional tests. From the root use Windows PowerShell with
   `pnpm.cmd typecheck`, `pnpm.cmd lint` and `pnpm.cmd build`. From apps/api
   run `pnpm.cmd exec tsx scripts/security-regression.ts`. Check individual
   results. Fix issues and rerun affected checks.
4. Review changes and security implications. Update PROJECT_PROGRESS.md and
   CHAT_HANDOVER.md in docs after each completed step. Maintain this file,
   architecture and roadmap as applicable. Mark only verified work complete.
5. Run `git diff --check` and review status including new files. Report paths,
   actual results, previous evidence, skipped checks, limitations, open work
   and next step. Request approval before committing or pushing.
