# Agent Instructions

## Formatting before commits

Before creating any commit, run the formatter in every package you touched, then run the same format checks that CI runs (`.github/workflows/code-quality.yml`). Fix any failures before committing.

Format each touched package:

```bash
cd frontend && pnpm format
cd common && pnpm format
cd backend && pnpm format
```

Then run the CI format checks:

```bash
cd frontend && pnpm format:check
cd common && pnpm format:check
cd backend && pnpm format:check
```

Run `pnpm install --frozen-lockfile` in a package first if its dependencies are not installed. For files outside these packages (such as Markdown at the repo root), run Prettier from an installed package, for example `cd common && pnpm exec prettier --write ../AGENTS.md`. Running it from the repo root fails because the root `.prettierrc` plugin is only installed inside the packages.
