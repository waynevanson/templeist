import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, Show } from "solid-js";
import ConfirmDialog from "../components/ConfirmDialog";
import { allTags, filterTemplates } from "../domain/filters";
import { createId } from "../domain/ids";
import { ok } from "../domain/result";
import { startRun } from "../domain/runs";
import { deleteTemplate } from "../domain/templates";
import type { ChecklistTemplate, SequenceMode } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const MODE_LABEL: Record<SequenceMode, string> = {
	stages: "Stages",
	queue: "Queue",
	dag: "DAG",
};

export default function TemplatesPage() {
	const app = useAppState();
	const navigate = useNavigate();
	const [query, setQuery] = createSignal("");
	const [projectId, setProjectId] = createSignal("");
	const [tag, setTag] = createSignal("");
	const [importMessage, setImportMessage] = createSignal("");
	const [deleteTarget, setDeleteTarget] = createSignal<
		ChecklistTemplate | undefined
	>(undefined);

	const filtered = createMemo(() =>
		filterTemplates(app.state(), {
			query: query(),
			projectId: projectId(),
			tag: tag(),
		}),
	);

	const handleImport = async (event: Event) => {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		const result = app.importTemplate(await file.text());
		setImportMessage(
			result.ok ? `Imported “${result.value.name}”.` : result.error,
		);
		input.value = "";
	};

	const start = (templateId: string) => {
		const runId = createId();
		app.apply((state, ctx) => startRun(state, templateId, runId, ctx.now));
		navigate(appPaths.run(runId));
	};

	return (
		<section class="space-y-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h1 class="text-2xl font-semibold">Templates</h1>
				<div class="flex flex-wrap items-center gap-2">
					<a
						class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white"
						href={appPaths.template("new")}
					>
						New template
					</a>
					<button
						type="button"
						class="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
						onClick={() => app.loadSamples()}
					>
						Load sample templates
					</button>
					<label class="text-sm">
						Import template
						<input
							class="ml-2 text-sm"
							type="file"
							accept="application/json,.json"
							aria-label="Import template file"
							onChange={handleImport}
						/>
					</label>
				</div>
			</div>

			<Show when={importMessage() !== ""}>
				<p role="status" class="text-sm text-slate-600 dark:text-slate-300">
					{importMessage()}
				</p>
			</Show>

			<div class="flex flex-wrap gap-2">
				<input
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Search templates"
					placeholder="Search templates"
					value={query()}
					onInput={(event) => setQuery(event.currentTarget.value)}
				/>
				<select
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Filter templates by project"
					value={projectId()}
					onChange={(event) => setProjectId(event.currentTarget.value)}
				>
					<option value="">All projects</option>
					<For each={app.state().projects}>
						{(project) => <option value={project.id}>{project.name}</option>}
					</For>
				</select>
				<select
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Filter templates by tag"
					value={tag()}
					onChange={(event) => setTag(event.currentTarget.value)}
				>
					<option value="">All tags</option>
					<For each={allTags(app.state())}>
						{(item) => <option value={item}>{item}</option>}
					</For>
				</select>
			</div>

			<Show
				when={filtered().length > 0}
				fallback={
					<p class="text-sm text-slate-500">
						No templates yet, or none match your filters.
					</p>
				}
			>
				<ul class="space-y-3">
					<For each={filtered()}>
						{(template) => (
							<li class="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
								<div class="flex flex-wrap items-start justify-between gap-2">
									<div>
										<a
											class="font-medium underline"
											href={appPaths.template(template.id)}
										>
											{template.name}
										</a>
										<p class="text-sm text-slate-500 dark:text-slate-400">
											{template.description}
										</p>
										<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
											{MODE_LABEL[template.sequenceMode]} ·{" "}
											{template.items.length}{" "}
											{template.items.length === 1 ? "item" : "items"}
											{template.tags.length > 0
												? ` · ${template.tags.join(", ")}`
												: ""}
										</p>
									</div>
									<div class="flex flex-wrap gap-2">
										<button
											type="button"
											class="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white"
											onClick={() => start(template.id)}
										>
											Start run
										</button>
										<a
											class="rounded-md border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-600"
											href={appPaths.template(template.id)}
										>
											Edit
										</a>
										<button
											type="button"
											class="rounded-md border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-600"
											onClick={() => app.exportTemplate(template)}
										>
											Export
										</button>
										<button
											type="button"
											class="rounded-md border border-rose-300 px-2.5 py-1 text-xs text-rose-700 dark:border-rose-700 dark:text-rose-300"
											onClick={() => setDeleteTarget(template)}
										>
											Delete
										</button>
									</div>
								</div>
							</li>
						)}
					</For>
				</ul>
			</Show>

			<Show when={deleteTarget()}>
				{(target) => (
					<ConfirmDialog
						title="Delete template"
						message={`Delete template “${target().name}”? Runs and tasks keep their existing checklists as frozen snapshots.`}
						confirmLabel="Delete template"
						onCancel={() => setDeleteTarget(undefined)}
						onConfirm={() => {
							app.apply((state) => ok(deleteTemplate(state, target().id)));
							setDeleteTarget(undefined);
						}}
					/>
				)}
			</Show>
		</section>
	);
}
