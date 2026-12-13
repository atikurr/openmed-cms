# OpenMed CMS coding standards

These rules apply to every development phase and every maintained application,
shared package, script, configuration file and test. Read the closest AGENTS.md
before editing. Keep data handling and authorization rules in force during
maintenance. Use English for identifiers, source comments and technical docs.

## Format and review

Use the repository's pinned Prettier and root configuration. Run these
commands from the repository root in PowerShell.

```powershell
pnpm.cmd format:check
pnpm.cmd format
git diff --check
git status --short
```

The check is read-only. The write command covers maintained source, test,
script and configuration globs across apps and packages. For a focused edit,
use `pnpm.cmd exec prettier --write path/to/file.ts`. Review the diff and
run the check again. Keep generated files, binaries, credentials, environment
files, package manager lockfiles and build output outside formatting.
Register new maintained file types in both scripts and review ignores.
Review Markdown manually to preserve tables, diagrams and approved text.

- Use UTF-8, LF, two spaces, no tabs, a final newline and no trailing spaces.
- Prefer 80 columns. Keep an indivisible identifier, URL or exact contract
  string intact when wrapping would obscure its meaning.
- Use double quotes, semicolons, trailing commas where supported, explicit
  arrow parameter parentheses and spaces inside object braces.
- Give complex objects, arguments, fixtures, index options, validation
  conditions and test cases enough vertical space to read independently.
  One property per line is useful for related constraints. Short expressions
  can remain compact. Use blank lines between logical operations.
- Let Prettier handle layout and ESLint enforce correctness. Resolve conflicts
  at the configuration level without disabling safety checks. Separate
  mechanical formatting from changes to helpers, tests and control flow.
  Handle security fixes as independent, tested changes.

## Names, modules and contracts

Use camelCase for values and functions, PascalCase for types, interfaces and
classes, and UPPER_SNAKE_CASE for established constants. Keep feature-based
file names such as news.model.ts and news.test.ts. Name data for its meaning,
such as scheduledArticle, invalidAnnouncementCases and publishedPageRevision.
Preserve public field names, collection names, environment variables, migration
IDs, seed keys, index options and API wire formats.

Keep a function focused on one decision or operation. Prefer guard clauses
and named predicates over chained ternaries and deeply nested conditions.
Extract shared logic when the invariants genuinely match. Keep related code
together. Split modules by responsibility only when it improves navigation.
Document non-obvious constraints and trade-offs in concise comments. Use
JSDoc for complex exported contracts where callers need guidance.

Group imports in this order when safe.

1. Node built-ins with the node: prefix.
2. External dependencies.
3. Shared internal modules.
4. Feature-specific modules.
5. Type-only imports, or inline type specifiers for a shared module.

Remove unused imports. Preserve NodeNext, ESM, required .js extensions and
side-effect ordering. Environment setup must precede modules that consume it.
Keep TypeScript strict. Prefer inference for local expressions and explicit
types for complex boundaries. Avoid any, unchecked casts, non-null assertions
and compiler suppressions. Narrow unknown data and validate it at entry.
Never silence a validation error or change middleware order for style.

## Tests

Group tests by behavior with describe. State the expected outcome in each
test name. Keep setup, action and assertions visually distinct where useful.
Use named fixtures, small local helpers and named tables for parameterized
cases. Keep the expected values visible. Avoid assertions hidden behind
generic helper layers. Preserve every regression, failure expectation and
security assertion. Never change expected behavior to make a test pass.

```typescript
const invalidAnnouncementCases = [
  { priority: 101 },
  { headline: "x".repeat(201) },
  { endsAt: startsAt },
];

it.each(invalidAnnouncementCases)(
  "rejects invalid announcement %#",
  async (patch) => {
    const announcement = new Announcement({
      ...announcementFixture,
      ...patch,
    });

    await expect(announcement.validate()).rejects.toThrow();
  },
);
```

Use isolated synthetic fixtures. Distinguish mock, schema, HTTP and live
database evidence. Review coverage changes even when the total count is
unchanged. Run typecheck, lint, build, tests, coverage, regression and
dedicated test checks as specified by AGENTS.md and PROJECT_PROGRESS.md.

## Optional VS Code workspace settings

The repository ignores .vscode. Merge relevant keys into local workspace
settings only if desired. Preserve personal settings, user-level preferences
and unrelated language overrides. Use the workspace version of Prettier.

```json
{
  "files.eol": "\n",
  "files.insertFinalNewline": true,
  "files.trimTrailingWhitespace": true,
  "editor.insertSpaces": true,
  "editor.tabSize": 2,
  "editor.detectIndentation": false,
  "[typescript][typescriptreact][javascript][javascriptreact][json][jsonc][css][scss][yaml]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode",
    "editor.formatOnSave": true
  },
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": "explicit"
  }
}
```

The scoped .gitattributes rules keep maintained text LF on Windows even
with core.autocrlf enabled. Do not globally renormalize the checkout or
change a contributor's Git configuration. Let pnpm manage its own lockfile.
