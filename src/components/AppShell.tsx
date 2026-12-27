import { type ParentProps, Show } from "solid-js";
import type { ThemePreference } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const navLinkClass = "hover:underline";

export default function AppShell(props: ParentProps) {
	const app = useAppState();

	return (
		<div class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
			<header class="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
				<div class="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-3">
					<a class="text-lg font-semibold" href={appPaths.home()}>
						templeist
					</a>
					<nav class="flex flex-wrap gap-3 text-sm">
						<a class={navLinkClass} href={appPaths.home()}>
							Dashboard
						</a>
						<a class={navLinkClass} href={appPaths.tasks()}>
							Tasks
						</a>
						<a class={navLinkClass} href={appPaths.templates()}>
							Templates
						</a>
						<a class={navLinkClass} href={appPaths.runs()}>
							Runs
						</a>
						<a class={navLinkClass} href={appPaths.settings()}>
							Settings
						</a>
					</nav>
					<label class="ml-auto text-sm">
						Theme
						<select
							class="ml-2 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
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
						class="rounded-md border border-amber-400 px-2 py-0.5 text-xs"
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
