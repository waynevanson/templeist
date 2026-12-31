import { type ParentProps, Show } from "solid-js";
import { useAppState } from "../state/app-state";

export default function AppShell(props: ParentProps) {
	const app = useAppState();

	return (
		<div class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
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
			<main class="mx-auto max-w-5xl pt-4 pb-6">{props.children}</main>
		</div>
	);
}
