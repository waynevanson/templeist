import { createMemo, createSignal, For, Show } from "solid-js";
import ProjectManager from "../components/ProjectManager";
import { checklistProgress } from "../domain/checklists";
import { allTags, filterTasks } from "../domain/filters";
import { addTask, buildTask } from "../domain/tasks";
import type { TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const STATUS_LABEL: Record<TaskStatus, string> = {
	todo: "To do",
	in_progress: "In progress",
	done: "Done",
};

export default function TasksPage() {
	const app = useAppState();
	const [newTitle, setNewTitle] = createSignal("");
	const [createError, setCreateError] = createSignal("");
	const [query, setQuery] = createSignal("");
	const [projectId, setProjectId] = createSignal("");
	const [tag, setTag] = createSignal("");
	const [status, setStatus] = createSignal<"all" | TaskStatus>("all");

	const filtered = createMemo(() =>
		filterTasks(app.state(), {
			query: query(),
			projectId: projectId(),
			tag: tag(),
			status: status(),
		}),
	);

	const createTask = (event: Event) => {
		event.preventDefault();
		const result = app.apply((state, ctx) =>
			addTask(
				state,
				buildTask(
					{ title: newTitle(), description: "", tags: [], notes: "" },
					ctx.now,
					ctx.nextId(),
				),
			),
		);
		if (result.ok) {
			setNewTitle("");
			setCreateError("");
		} else {
			setCreateError(result.error);
		}
	};

	return (
		<section class="space-y-5">
			<h1 class="text-2xl font-semibold">Tasks</h1>
			<form class="flex flex-wrap gap-2" onSubmit={createTask}>
				<input
					class="flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="New task title"
					placeholder="What needs doing?"
					value={newTitle()}
					onInput={(event) => setNewTitle(event.currentTarget.value)}
				/>
				<button
					type="submit"
					class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white"
				>
					Add task
				</button>
			</form>
			<Show when={createError() !== ""}>
				<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
					{createError()}
				</p>
			</Show>
			<ProjectManager />
			<div class="flex flex-wrap gap-2">
				<input
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Search tasks"
					placeholder="Search tasks"
					value={query()}
					onInput={(event) => setQuery(event.currentTarget.value)}
				/>
				<select
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="Filter tasks by project"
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
					aria-label="Filter tasks by tag"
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
					aria-label="Filter tasks by status"
					value={status()}
					onChange={(event) =>
						setStatus(event.currentTarget.value as "all" | TaskStatus)
					}
				>
					<option value="all">All statuses</option>
					<option value="todo">To do</option>
					<option value="in_progress">In progress</option>
					<option value="done">Done</option>
				</select>
			</div>
			<Show
				when={filtered().length > 0}
				fallback={
					<p class="text-sm text-slate-500">No tasks match your filters.</p>
				}
			>
				<ul class="space-y-2">
					<For each={filtered()}>
						{(task) => (
							<li class="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<a
										class="font-medium underline"
										href={appPaths.task(task.id)}
									>
										{task.title}
									</a>
									<span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
										{STATUS_LABEL[task.status]}
									</span>
								</div>
								<div class="mt-1 flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
									<Show when={task.dueDate !== undefined}>
										<span>Due {task.dueDate}</span>
									</Show>
									<Show when={task.estimateMinutes !== undefined}>
										<span>{task.estimateMinutes} min</span>
									</Show>
									<Show when={task.checklist}>
										<span>
											Checklist {checklistProgress(task.checklist!).resolved} /{" "}
											{checklistProgress(task.checklist!).total}
										</span>
									</Show>
								</div>
							</li>
						)}
					</For>
				</ul>
			</Show>
		</section>
	);
}
