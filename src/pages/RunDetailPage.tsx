import { useNavigate } from "@solidjs/router";
import { type Accessor, createSignal, For, Show, untrack } from "solid-js";
import ChecklistView from "../components/ChecklistView";
import ConfirmDialog from "../components/ConfirmDialog";
import type { ItemAction } from "../domain/checklists";
import { ok } from "../domain/result";
import {
	applyRunChecklistAction,
	deleteRun,
	type RunMetaInput,
	updateRunMeta,
} from "../domain/runs";
import { parseTags } from "../domain/tags";
import type { ChecklistRun } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const inputClass =
	"rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900";

function RunDetail(props: { run: Accessor<ChecklistRun>; runId: string }) {
	const app = useAppState();
	const navigate = useNavigate();
	const run = () => props.run();

	// The form edits a local draft seeded once from the run.
	const initial = untrack(() => props.run());
	const [name, setName] = createSignal(initial.name);
	const [projectId, setProjectId] = createSignal(initial.projectId ?? "");
	const [tagsText, setTagsText] = createSignal(initial.tags.join(", "));
	const [dueDate, setDueDate] = createSignal(initial.dueDate ?? "");
	const [metaError, setMetaError] = createSignal("");
	const [confirmDelete, setConfirmDelete] = createSignal(false);

	const saveMeta = (event: Event) => {
		event.preventDefault();
		const input: RunMetaInput = {
			name: name(),
			projectId: projectId() === "" ? undefined : projectId(),
			tags: parseTags(tagsText()),
			dueDate: dueDate() === "" ? undefined : dueDate(),
		};
		const result = app.apply((state) =>
			updateRunMeta(state, props.runId, input),
		);
		if (result.ok) setMetaError("");
		else setMetaError(result.error);
	};

	const itemAction = (action: ItemAction) => {
		app.apply((state, ctx) =>
			applyRunChecklistAction(state, props.runId, action, ctx.now),
		);
	};

	const remove = () => {
		setConfirmDelete(false);
		app.apply((state) => ok(deleteRun(state, props.runId)));
		navigate(appPaths.runs());
	};

	return (
		<section class="space-y-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h1 class="text-2xl font-semibold">{run().name}</h1>
					<p class="text-sm text-slate-500 dark:text-slate-400">
						From template “{run().checklist.templateName}”
					</p>
				</div>
				<a class="text-sm underline" href={appPaths.runs()}>
					Back to runs
				</a>
			</div>

			<p class="rounded-lg bg-slate-100 px-3 py-2 text-sm dark:bg-slate-900">
				{run().checklist.frozen
					? "Frozen snapshot — template edits no longer affect this run."
					: "Live — this run follows template edits until the first item starts."}
			</p>

			<div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
				<ChecklistView checklist={run().checklist} onAction={itemAction} />
			</div>

			<form
				class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
				onSubmit={saveMeta}
			>
				<h2 class="font-semibold">Run details</h2>
				<div class="grid gap-3 sm:grid-cols-2">
					<label class="block text-sm">
						Name
						<input
							class={`${inputClass} mt-1 w-full`}
							aria-label="Run name"
							value={name()}
							onInput={(event) => setName(event.currentTarget.value)}
						/>
					</label>
					<label class="block text-sm">
						Project
						<select
							class={`${inputClass} mt-1 w-full`}
							aria-label="Run project"
							value={projectId()}
							onChange={(event) => setProjectId(event.currentTarget.value)}
						>
							<option value="">No project</option>
							<For each={app.state().projects}>
								{(project) => (
									<option value={project.id}>{project.name}</option>
								)}
							</For>
						</select>
					</label>
					<label class="block text-sm">
						Tags
						<input
							class={`${inputClass} mt-1 w-full`}
							aria-label="Run tags"
							placeholder="comma, separated"
							value={tagsText()}
							onInput={(event) => setTagsText(event.currentTarget.value)}
						/>
					</label>
					<label class="block text-sm">
						Due date
						<input
							class={`${inputClass} mt-1 w-full`}
							type="date"
							aria-label="Run due date"
							value={dueDate()}
							onInput={(event) => setDueDate(event.currentTarget.value)}
						/>
					</label>
				</div>
				<button
					type="submit"
					class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white"
				>
					Save run
				</button>
				<Show when={metaError() !== ""}>
					<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
						{metaError()}
					</p>
				</Show>
			</form>

			<div class="space-y-2">
				<button
					type="button"
					class="rounded-md border border-rose-300 px-3 py-1.5 text-sm text-rose-700 dark:border-rose-700 dark:text-rose-300"
					onClick={() => setConfirmDelete(true)}
				>
					Delete run
				</button>
				<Show when={confirmDelete()}>
					<ConfirmDialog
						title="Delete run"
						message="This removes the run and its checklist progress."
						confirmLabel="Delete run"
						onCancel={() => setConfirmDelete(false)}
						onConfirm={remove}
					/>
				</Show>
			</div>
		</section>
	);
}

export default function RunDetailPage(props: { runId: string }) {
	const app = useAppState();
	const run = () =>
		app.state().runs.find((candidate) => candidate.id === props.runId);
	return (
		<Show
			when={run()}
			fallback={
				<section class="space-y-3">
					<h1 class="text-2xl font-semibold">Run not found</h1>
					<a class="underline" href={appPaths.runs()}>
						Back to runs
					</a>
				</section>
			}
		>
			{(current) => <RunDetail run={current} runId={props.runId} />}
		</Show>
	);
}
