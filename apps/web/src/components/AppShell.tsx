import { type ParentProps, Show } from "solid-js";
import type { ThemePreference } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const navLinkClass =
	"rounded px-1 transition-colors hover:bg-slate-100 hover:underline active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:hover:bg-slate-800 dark:active:bg-slate-700";

export default function AppShell(props: ParentProps) {
	const app = useAppState();

	return (
		<div class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
			<header class="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
				<div class="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-3">
					<a
						class="rounded px-1 text-lg font-semibold transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:hover:bg-slate-800 dark:active:bg-slate-700"
						href={appPaths.tasks()}
					>
						templeist
					</a>
					<nav class="flex flex-wrap gap-3 text-sm">
						<a class={navLinkClass} href={appPaths.tasks()}>
							Tasks
						</a>
						<a class={navLinkClass} href={appPaths.settings()}>
							Settings
						</a>
					</nav>
					<label class="ml-auto text-sm">
						Theme
						<select
							class="ml-2 rounded-md border border-slate-300 px-2 py-1 text-sm transition-colors hover:border-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-slate-500"
							aria-label="Theme"
							value={app.state().preferences.theme}
							onChange={(event) =>
								app.setTheme(event.currentTarget.value as ThemePreference)
							}
						>
							<option value="system">System</option>
							<option value="light">Light</option>
							<option value="dark">Dark</option>
						</select>
					</label>
				</div>
			</header>
			<Show when={app.error() !== null}>
				<div
					role="alert"
					class="mx-auto mt-4 flex max-w-5xl items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
				>
					<span>{app.error()}</span>
					<button
						type="button"
						class="rounded-md border border-amber-400 px-2 py-0.5 text-xs transition-colors hover:bg-amber-100 active:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:hover:bg-amber-900 dark:active:bg-amber-800"
						onClick={app.dismissError}
					>
						Dismiss
					</button>
				</div>
			</Show>
			<main class="mx-auto max-w-5xl px-4 py-6">{props.children}</main>
		</div>
	);
}
