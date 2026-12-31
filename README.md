# templeist

A local-first task manager with dependency-graph sequencing. Builds with SolidJS 2, Tailwind CSS 4, Vite 8, and Vitest 5, runs scripts through Turborepo, and deploys as a static site to GitHub Pages.

## Features

- **Flat tasks**: every work item is a task with a title, status, and optional dependencies.
- **DAG sequencing**: a task may depend on other tasks. It unlocks once every dependency is `done`, and cycles are rejected.
- **Dependency counts**: a blocked task shows the minimum number of unfinished dependencies (including transitive dependencies) required to be completed inside its title button.
- **No concurrency or WIP limits** anywhere.
- **Manual statuses**: each task has a three-state button group — `Ready` (`todo`), `Started` (`in_progress`), and `Completed` (`done`). A task with unfinished dependencies cannot be started or completed from `Ready`; a `Started` task can still be completed.
- **Join mode**: toggle `Join mode` in the toolbar to show the join icons. Select a join mode on a task, then click the matching join count on other tasks to toggle dependencies: in right-join mode the right count toggles the selected task in their dependencies; in left-join mode the left count toggles clicked tasks in the selected task's dependencies. Each row's join group shows the left-join count on the left and the right-join count on the right of the icon buttons (`. →` and `→ .`). Cycles are rejected and shown as an error.
- **Ordering**: tasks are ordered by readiness wave, with `Completed` tasks last. Drag tasks by their handle (powered by dnd-kit) within their readiness group to reorder; the order is stored with the workspace.
- **Organization**: text search and status filters across all tasks.
- **Workspace extras**: Light/Dark/System theme and multi-tab sync via the `storage` event.
- **Persistence**: `localStorage` under `templeist:state:v1`, debounced writes (200 ms) flushed on `pagehide`.

## Getting started on NixOS

Everything needed to develop and test (Node 24, pnpm 12, git, and the Chromium build that Playwright uses) comes from the flake dev shell. You do not need system Node, pnpm, or Playwright browsers.

```sh
git clone <repo> templeist
cd templeist

# If flakes are not enabled in your Nix configuration:
# nix --extra-experimental-features 'nix-command flakes' develop path:.

nix develop
pnpm install
pnpm dev
```

Inside the dev shell:

- Node, pnpm, and git come from the pinned nixpkgs in `flake.lock`.
- `PLAYWRIGHT_BROWSERS_PATH` points at the flake's Playwright browsers, and browser downloads are disabled.
- Do **not** run `playwright install` on NixOS. The flake supplies Chromium to the browser test project.

If you are bootstrapping from a bare NixOS system and `flake.nix`/`flake.lock` are not yet tracked by git, use `nix --extra-experimental-features 'nix-command flakes' develop path:.` once; after files are tracked, plain `nix develop` works.

### Automatic activation with direnv

`.envrc` contains `use flake`, so entering the repository with direnv enabled loads the same dev shell automatically.

On NixOS, enable direnv and nix-direnv in `configuration.nix` (or home-manager):

```nix
programs.direnv.enable = true;
programs.direnv.nix-direnv.enable = true;
```

Then allow the file once:

```sh
direnv allow
```

The dev shell also includes `direnv` and `nix-direnv` for convenience. If you would rather not install direnv system-wide, keep using `nix develop` directly; both paths provide identical tools and environment variables.

### Version alignment

Keep these pins in sync when updating tooling:

| Tool       | Source of truth                                                                           | Current pin   |
| ---------- | ----------------------------------------------------------------------------------------- | ------------- |
| Node       | `flake.nix` (`pkgs.nodejs_24`) and `.node-version`                                        | 24.24.0       |
| pnpm       | `flake.nix` (`pkgs.pnpm_12`) and `package.json` `packageManager`                          | 12.9.0        |
| Playwright | `flake.lock` nixpkgs `playwright-driver.version` and the exact `playwright` devDependency | 1.65.2        |
| Turborepo  | `package.json` `turbo` devDependency                                                      | 2.11.17       |
| nixpkgs    | `flake.lock`                                                                              | pinned commit |

Update the flake lock, `.node-version`, `packageManager`, and `playwright` together.

## Scripts

All scripts are executed through Turborepo. The root `package.json` delegates to tasks defined in `turbo.json`, which run in the `@templeist/web` package under `apps/web`; Turbo caches task results in `.turbo/` (`build` caches `dist/**`, `coverage` caches `coverage/**`). `BASE_PATH` and the feature flag environment variables are part of the build hash, and the Playwright environment variables from the Nix dev shell are passed through to test tasks.

| Command           | Description                                                              |
| ----------------- | ------------------------------------------------------------------------ |
| `pnpm dev`        | Start the Vite dev server on the default port (5173).                    |
| `pnpm build`      | Build to `apps/web/dist/`. Set `BASE_PATH=/templeist/` for GitHub Pages. |
| `pnpm preview`    | Build if needed, then preview the production build.                      |
| `pnpm test`       | Run both Vitest projects (Node + Chromium browser mode).                 |
| `pnpm test:watch` | Watch mode for both projects.                                            |
| `pnpm coverage`   | Run all tests with V8 coverage and enforce 100% per-file thresholds.     |
| `pnpm typecheck`  | Run `tsc --noEmit`.                                                      |
| `pnpm lint`       | Run `oxlint src`.                                                        |

## Feature flags

Join mode and graph view are gated by Vite environment variables and are disabled by default:

| Variable                  | Default  | Effect                       |
| ------------------------- | -------- | ---------------------------- |
| `VITE_FEATURE_JOIN_MODE`  | disabled | Shows the join mode controls |
| `VITE_FEATURE_GRAPH_VIEW` | disabled | Shows the graph view toggle  |

Set a variable to `true` (or `1`) to enable the feature; missing, empty, `false` (`0`), or unrecognized values disable it. When graph view is disabled, the task list is shown even if the saved preference has graph view enabled. When installed through the NixOS module, use `services.templeist.features.joinMode` and `services.templeist.features.graphView` (both default to `false`); the module passes these values to the package build so they are baked into the client bundle.

## Testing and coverage

- **No jsdom and no E2E runner.** DOM tests use real Chromium through Vitest browser mode (`@vitest/browser-playwright` + `@solidjs/testing-library`).
- **Node project** (`apps/web/src/**/*.test.ts` excluding `*.browser.test.ts`): domain logic, persistence, filters, transfer/validation, theme resolution, and asset paths.
- **Browser project** (`apps/web/src/**/*.test.tsx` and `apps/web/src/**/*.browser.test.ts`): components, pages, router integration, provider behavior (storage events, debouncing, theme media queries), and the browser download helper.
- **Coverage policy**: `pnpm coverage` requires **100% lines, functions, branches, and statements per file**. The V8 provider's `ignoreNode` filter in `apps/web/vite.config.ts` excludes only Solid 2's compiler-generated reactive `value` binding guards (`v ?? ""` and `(v !== prev || !heldRead())`), which are not application branches; all authored control flow is counted.
- Downloads are tested by spying on `URL.createObjectURL`/`URL.revokeObjectURL` and anchor clicks.

## GitHub Pages deployment

`.github/workflows/deploy.yml` runs on pushes to `main`, pull requests, and manual dispatch:

1. Install dependencies with a frozen lockfile and install Chromium for Playwright.
2. Run `lint`, `typecheck`, `coverage` (100% gate), and `build` with `BASE_PATH=/${{ github.event.repository.name }}/`.
3. Upload `apps/web/dist/` as the Pages artifact.
4. On pushes to `main`, deploy through the `github-pages` environment.

One-time repository setup: **Settings → Pages → Source: GitHub Actions**.

The site is intended for `https://<user>.github.io/templeist/`:

- Clean client-side routes work because the build copies `apps/web/dist/index.html` to `apps/web/dist/404.html` as the GitHub Pages SPA fallback.
- `public/.nojekyll` is copied to the artifact so Pages serves assets as-is.
- Vite rewrites asset and favicon URLs with the configured base path, and client links come from `apps/web/src/lib/paths.ts`.
- To preview the Pages base locally:

```sh
nix develop -c bash -c 'BASE_PATH=/templeist/ pnpm build && pnpm preview'
```

## Data model and persistence behavior

- All data lives in one browser's `localStorage` under `templeist:state:v1`. Nothing leaves the device; clearing site data wipes the workspace.
- The workspace stores `tasks` (each with `id`, `title`, `status`, `dependsOn`, timestamps) and `preferences` (theme).
- **Corrupt saved data**: the app starts with an empty workspace, backs up the original value under `templeist:state:v1:corrupt:<timestamp>`, and shows a dismissible warning.
- **Newer schema version**: the app shows a warning and runs read-only without overwriting stored data. Explicitly importing a workspace, resetting all data, or receiving compatible data from another tab re-enables saving.
- **Multi-tab sync**: other tabs receive `storage` events and replace their in-memory state. Saves are debounced; concurrent edits are last-write-wins.
- **Legacy data**: older saved data or exported files that contain projects, project assignments, templates, runs, stages, checklists, parent links, queue modes, recurrence rules, tags, due dates, descriptions, or estimates load without those fields; missing `dependsOn` arrays default to empty and legacy `skipped` tasks load as `done`.
- **Import/export**: workspace files use `{ "kind": "templeist.workspace", "schemaVersion": 1, ... }`. There is no separate template file format.

## Project layout

- `apps/web/` — the Solid app package (`@templeist/web`):
  - `apps/web/src/domain/` — pure TypeScript model: task validation and DAG helpers, status transitions, deletion, filters, JSON schemas/transfer, defaults.
  - `apps/web/src/storage/` — `localStorage` load/save with corrupt backup and safe download helper.
  - `apps/web/src/state/` — `AppStateProvider` (debounced persistence, multi-tab sync, downloads, imports) and theme application.
  - `apps/web/src/components/` — shared UI (`AppShell`, `TaskList`, `StatusButtonGroup`, `ConfirmDialog`).
  - `apps/web/src/pages/` — routed pages: tasks, not found.
  - `apps/web/src/router.tsx` — Solid Router route table.
  - `apps/web/src/lib/paths.ts` — base-path-aware links.
  - `apps/web/src/test/` — fixtures and browser test helpers.
  - `apps/web/vite.config.ts` — Vite/Solid/Tailwind setup, SPA `404.html` plugin, Vitest projects and coverage thresholds.
- `package.json` — root workspace scripts that invoke Turborepo.
- `turbo.json` — Turborepo task definitions, caching outputs, and environment pass-through.
- `pnpm-workspace.yaml` — pnpm workspace package globs.
- `flake.nix` / `flake.lock` — pinned Nix dev shell and Playwright browsers.
- `.envrc` — direnv entry point (`use flake`) for automatic shell activation.

## Known limitations

- Storage is per browser profile and origin; there is no account or cloud sync.
- Multi-tab writes are last-write-wins (no CRDT/merge).
- Stored schema version is fixed at 1; forward-compatible data is protected from overwrite but not migrated.
- There are no templates, runs, projects, tags, due dates, or time estimates. Tasks carry a title, status, dependencies, and stored order only.
- There are no nested steps or subtasks; tasks form a flat list with dependencies allowed between any tasks.
- Browser tests currently target Chromium only, matching the flake's Playwright browser selection.
