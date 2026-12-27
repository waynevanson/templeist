# templeist

A local-first task manager with reusable checklists and selectable sequencing. Builds with SolidJS 2, Tailwind CSS 4, Vite 8, and Vitest 5, and deploys as a static site to GitHub Pages.

## Features

- **One checklist engine, three surfaces**: reusable **templates**, **runs** instantiated from templates, and **tasks** that can optionally attach a checklist instantiated from a template.
- **Sequencing modes** per template/checklist:
  - `stages` — items unlock stage by stage; every item in the current stage is ready.
  - `queue` — strict FIFO; only the first unresolved item is ready.
  - `dag` — items unlock once all dependencies are `done` or `skipped`.
- **No concurrency or WIP limits** anywhere. Actions are manual: `Start` (`todo` → `in_progress`), `Pause` (`in_progress` → `todo`), and `Complete`/`Skip` from ready-`todo` or `in_progress`. Locked items cannot be acted on.
- **Live checklists** follow template edits until the first action, which freezes them. Deleting a template freezes linked checklists and keeps their content. Item notes are preserved by item id while live.
- **Organization**: projects, tags, due dates, estimates, search, and filters across tasks, templates, and runs.
- **Template editor**: stage/item add, remove, rename, move up/down, drag-and-drop, and DAG dependency selection.
- **Recurring templates**: daily, weekly, or monthly schedules. The latest missed occurrence is materialized when the app opens, ticks every minute, or gains focus; deterministic run ids (`scheduled:<templateId>:<YYYY-MM-DDTHH:mm>`) plus `lastScheduledOccurrence` prevent duplicates.
- **Workspace extras**: Light/Dark/System theme, multi-tab sync via the `storage` event, sample templates, JSON workspace export/import, and per-template JSON export/import.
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
| nixpkgs    | `flake.lock`                                                                              | pinned commit |

Update the flake lock, `.node-version`, `packageManager`, and `playwright` together.

## Scripts

| Command           | Description                                                          |
| ----------------- | -------------------------------------------------------------------- |
| `pnpm dev`        | Start the Vite dev server on port 3000.                              |
| `pnpm build`      | Build to `dist/`. Set `BASE_PATH=/templeist/` for GitHub Pages.      |
| `pnpm preview`    | Preview the production build.                                        |
| `pnpm test`       | Run both Vitest projects (Node + Chromium browser mode).             |
| `pnpm test:watch` | Watch mode for both projects.                                        |
| `pnpm coverage`   | Run all tests with V8 coverage and enforce 100% per-file thresholds. |
| `pnpm typecheck`  | Run `tsc --noEmit`.                                                  |
| `pnpm lint`       | Run `oxlint src`.                                                    |

## Testing and coverage

- **No jsdom and no E2E runner.** DOM tests use real Chromium through Vitest browser mode (`@vitest/browser-playwright` + `@solidjs/testing-library`).
- **Node project** (`src/**/*.test.ts` excluding `*.browser.test.ts`): domain logic, persistence, scheduling, filters, transfer/validation, theme resolution, and asset paths.
- **Browser project** (`src/**/*.test.tsx` and `src/**/*.browser.test.ts`): components, pages, router integration, provider behavior (storage events, debouncing, recurrence ticks, theme media queries), and the browser download helper.
- **Coverage policy**: `pnpm coverage` requires **100% lines, functions, branches, and statements per file**. The V8 provider's `ignoreNode` filter in `vite.config.ts` excludes only Solid 2's compiler-generated reactive `value` binding guards (`v ?? ""` and `(v !== prev || !heldRead())`), which are not application branches; all authored control flow is counted.
- File imports in browser tests use `DataTransfer` and await asynchronous `file.text()` handling; downloads are tested by spying on `URL.createObjectURL`/`URL.revokeObjectURL` and anchor clicks.

## GitHub Pages deployment

`.github/workflows/deploy.yml` runs on pushes to `main`, pull requests, and manual dispatch:

1. Install dependencies with a frozen lockfile and install Chromium for Playwright.
2. Run `lint`, `typecheck`, `coverage` (100% gate), and `build` with `BASE_PATH=/${{ github.event.repository.name }}/`.
3. Upload `dist/` as the Pages artifact.
4. On pushes to `main`, deploy through the `github-pages` environment.

One-time repository setup: **Settings → Pages → Source: GitHub Actions**.

The site is intended for `https://<user>.github.io/templeist/`:

- Clean client-side routes work because the build copies `dist/index.html` to `dist/404.html` as the GitHub Pages SPA fallback.
- `public/.nojekyll` is copied to the artifact so Pages serves assets as-is.
- Vite rewrites asset and favicon URLs with the configured base path, and client links come from `src/lib/paths.ts`.
- To preview the Pages base locally:

```sh
nix develop -c bash -c 'BASE_PATH=/templeist/ pnpm build && pnpm preview'
```

## Data model and persistence behavior

- All data lives in one browser's `localStorage` under `templeist:state:v1`. Nothing leaves the device; clearing site data wipes the workspace.
- **Corrupt saved data**: the app starts with an empty workspace, backs up the original value under `templeist:state:v1:corrupt:<timestamp>`, and shows a dismissible warning.
- **Newer schema version**: the app shows a warning and runs read-only without overwriting stored data. Explicitly importing a workspace, resetting all data, or receiving compatible data from another tab re-enables saving.
- **Multi-tab sync**: other tabs receive `storage` events and replace their in-memory state. Saves are debounced; concurrent edits are last-write-wins.
- **Scheduled runs**: recurrence only materializes the latest missed occurrence when the app is open and ticking, focused, or on load. Older missed occurrences are intentionally not backfilled.
- **Import/export**: workspace files use `{ "kind": "templeist.workspace", "schemaVersion": 1, ... }`; template files use `{ "kind": "templeist.template", "schemaVersion": 1, ... }`. Imported templates get fresh ids so they can be re-imported safely; an imported template keeps its project only if that project exists locally.

## Project layout

- `src/domain/` — pure TypeScript model: validation, checklist engine, template/task/run/project mutations, recurrence schedule, filters, JSON schemas/transfer, samples.
- `src/storage/` — `localStorage` load/save with corrupt backup and safe download helper.
- `src/state/` — `AppStateProvider` (debounced persistence, multi-tab sync, recurrence ticks, downloads, imports) and theme application.
- `src/components/` — shared UI (`AppShell`, `ChecklistView`, `ConfirmDialog`, `ProjectManager`).
- `src/pages/` — routed pages: dashboard, tasks, task detail, templates, template editor, runs, run detail, settings, not found.
- `src/router.tsx` — Solid Router route table and parameter wrappers.
- `src/lib/paths.ts` — base-path-aware links.
- `src/test/` — fixtures and browser test helpers.
- `vite.config.ts` — Vite/Solid/Tailwind setup, SPA `404.html` plugin, Vitest projects and coverage thresholds.
- `flake.nix` / `flake.lock` — pinned Nix dev shell and Playwright browsers.
- `.envrc` — direnv entry point (`use flake`) for automatic shell activation.

## Known limitations

- Storage is per browser profile and origin; there is no account or cloud sync.
- Multi-tab writes are last-write-wins (no CRDT/merge).
- Stored schema version is fixed at 1; forward-compatible data is protected from overwrite but not migrated.
- Recurrence evaluation uses local time and only creates the most recent missed occurrence.
- Projects are created, renamed, and deleted on the Tasks page; templates and runs reference them by id.
- Browser tests currently target Chromium only, matching the flake's Playwright browser selection.
