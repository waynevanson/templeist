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

	const loadSamples = () => {
		app.loadSamples();
		setMessage("Sample templates added.");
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
						class="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
						onClick={handleExport}
					>
						Export workspace
					</button>
					<label class="text-sm">
						Import workspace file
						<input
							class="ml-2 text-sm"
							type="file"
							accept="application/json,.json"
							aria-label="Import workspace file"
							onChange={handleImport}
						/>
					</label>
				</div>
			</div>
			<div class="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
				<h2 class="font-semibold">Sample data</h2>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
					onClick={loadSamples}
				>
					Load sample templates
				</button>
			</div>
			<div class="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
				<h2 class="font-semibold">Reset</h2>
				<button
					type="button"
					class="rounded-md border border-rose-300 px-3 py-1.5 text-sm text-rose-700 dark:border-rose-700 dark:text-rose-300"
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
					message="This removes all projects, templates, tasks, and runs."
					confirmLabel="Reset"
					onCancel={() => setConfirmReset(false)}
					onConfirm={reset}
				/>
			</Show>
		</section>
	);
}
