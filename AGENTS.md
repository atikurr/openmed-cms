# OpenMed Solutions development instructions

Continue the existing custom healthcare business website and CMS on main.
Maintain security, accessibility, responsiveness and SEO. The dashboard will
manage pages, appearance, navigation, services, media, leads, news, popups,
WhatsApp, chatbot settings and SEO. Plan /wp-admin as a redirect to
/admin/login. This project has no WordPress dependency.

## Before changing files

- Read [architecture](docs/ARCHITECTURE.md), [roadmap](docs/MASTER_ROADMAP.md),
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

## Each approved step

1. Identify scope, dependencies and compatibility. Give a short plan with
   phase, step, objective and relevant paths. Keep unrelated debt separate.
2. Implement related changes together in the workspace. Preserve existing
   contracts. Pause at required approval checkpoints.
3. Run relevant functional tests. From the root use Windows PowerShell with
   `pnpm.cmd typecheck`, `pnpm.cmd lint` and `pnpm.cmd build`. From apps/api
   run `pnpm.cmd exec tsx scripts/security-regression.ts`. Check individual
   results. Fix issues and rerun affected checks.
4. Review changes and security implications. Update PROJECT_PROGRESS.md and
   CHAT_HANDOVER.md in docs after each completed step. Maintain this file,
   architecture and roadmap as applicable. Mark only verified work complete.
5. Run `git diff --check` and review status including new files. Report paths,
   actual results, previous evidence, skipped checks, limitations, open work
   and next step. Request approval before committing or pushing.
