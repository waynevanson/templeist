import { createSignal, Show } from "solid-js";
import ConfirmDialog from "../components/ConfirmDialog";
import { useAppState } from "../state/app-state";

export default function SettingsPage() {
	const app = useAppState();
	const [message, setMessage] = createSignal("");
	const [confirmReset, setConfirmReset] = createSignal(false);

	const handleImport = async (event: Event) => {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		const result = app.importWorkspace(await file.text());
		setMessage(result.ok ? "Workspace imported." : result.error);
		input.value = "";
	};

	const handleExport = () => {
		app.exportWorkspace();
		setMessage("Workspace exported.");
	};

	const reset = () => {
		app.resetAll();
		setConfirmReset(false);
		setMessage("All data reset.");
	};

	return (
		<section class="space-y-6">
			<h1 class="text-2xl font-semibold">Settings</h1>
			<div class="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
				<h2 class="font-semibold">Workspace backup</h2>
				<div class="flex flex-wrap items-center gap-3">
					<button
						type="button"
						class="rounded-md border border-slate-300 px-3 py-1.5 text-sm transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-600 dark:hover:bg-slate-800 dark:active:bg-slate-700"
						onClick={handleExport}
					>
						Export workspace
					</button>
					<label class="text-sm">
						Import workspace file
						<input
							class="ml-2 text-sm file:mr-2 file:cursor-pointer file:rounded-md file:border file:border-slate-300 file:bg-white file:px-2 file:py-1 file:transition-colors hover:file:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:file:border-slate-600 dark:file:bg-slate-900 dark:hover:file:bg-slate-800"
							type="file"
							accept="application/json,.json"
							aria-label="Import workspace file"
							onChange={handleImport}
						/>
					</label>
				</div>
			</div>
			<div class="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
				<h2 class="font-semibold">Reset</h2>
				<button
					type="button"
					class="rounded-md border border-rose-300 px-3 py-1.5 text-sm text-rose-700 transition-colors hover:bg-rose-50 active:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-700 dark:text-rose-300 dark:hover:bg-rose-950/40 dark:active:bg-rose-900/40"
					onClick={() => setConfirmReset(true)}
				>
					Reset all data
				</button>
			</div>
			<Show when={message() !== ""}>
				<p role="status" class="text-sm text-slate-600 dark:text-slate-300">
					{message()}
				</p>
			</Show>
			<Show when={confirmReset()}>
				<ConfirmDialog
					title="Reset all data"
					message="This removes all tasks."
					confirmLabel="Reset"
					onCancel={() => setConfirmReset(false)}
					onConfirm={reset}
				/>
			</Show>
		</section>
	);
}
