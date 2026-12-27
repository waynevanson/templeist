import { createMemo, createSignal, For, Show } from "solid-js";
import { checklistProgress, runStatus } from "../domain/checklists";
import { allTags, filterRuns } from "../domain/filters";
import type { RunStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

export default function RunsPage() {
	const app = useAppState();
	const [query, setQuery] = createSignal("");
	const [projectId, setProjectId] = createSignal("");
	const [tag, setTag] = createSignal("");
	const [status, setStatus] = createSignal<"all" | RunStatus>("all");

	const filtered = createMemo(() =>
		filterRuns(app.state(), {
			query: query(),
			projectId: projectId(),
			tag: tag(),
			status: status(),
		}),
	);

	return (
		<section class="space-y-4">
			<h1 class="text-2xl font-semibold">Runs</h1>
			<div class="flex flex-wrap gap-2">
				<input
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Search runs"
					placeholder="Search runs"
					value={query()}
					onInput={(event) => setQuery(event.currentTarget.value)}
				/>
				<select
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Filter runs by project"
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
					aria-label="Filter runs by tag"
					value={tag()}
					onChange={(event) => setTag(event.currentTarget.value)}
				>
					<option value="">All tags</option>
					<For each={allTags(app.state())}>
						{(item) => <option value={item}>{item}</option>}
					</For>
				</select>
				<select
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Filter runs by status"
					value={status()}
					onChange={(event) =>
						setStatus(event.currentTarget.value as "all" | RunStatus)
					}
				>
					<option value="all">All statuses</option>
					<option value="active">Active</option>
					<option value="completed">Completed</option>
				</select>
			</div>
			<Show
				when={filtered().length > 0}
				fallback={
					<p class="text-sm text-slate-500">No runs match your filters.</p>
				}
			>
				<ul class="space-y-3">
					<For each={filtered()}>
						{(run) => (
							<li class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
								<div class="flex flex-wrap items-start justify-between gap-2">
									<div>
										<a
											class="font-medium underline"
											href={appPaths.run(run.id)}
										>
											{run.name}
										</a>
										<p class="text-sm text-slate-500 dark:text-slate-400">
											{run.checklist.templateName} ·{" "}
											{checklistProgress(run.checklist).resolved} /{" "}
											{checklistProgress(run.checklist).total} completed
										</p>
									</div>
									<span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
										{runStatus(run.checklist) === "completed"
											? "Completed"
											: "Active"}
									</span>
								</div>
							</li>
						)}
					</For>
				</ul>
			</Show>
		</section>
	);
}
