import { createMemo, createSignal, Show } from "solid-js";
import TaskList, {
	type JoinMode,
	type JoinSelection,
} from "../components/TaskList";
import { filterTasks } from "../domain/filters";
import { ok } from "../domain/result";
import {
	addTask,
	buildTask,
	reorderTask,
	setTaskStatus,
	toggleTaskDependency,
} from "../domain/tasks";
import type { TaskStatus } from "../domain/types";
import { useAppState } from "../state/app-state";

export default function TasksPage() {
	const app = useAppState();
	const [newTitle, setNewTitle] = createSignal("");
	const [createError, setCreateError] = createSignal("");
	const [query, setQuery] = createSignal("");
	const [status, setStatus] = createSignal<"all" | TaskStatus>("all");
	const [joinSelection, setJoinSelection] = createSignal<JoinSelection | null>(
		null,
	);
	const [dependencyError, setDependencyError] = createSignal("");

	const filtered = createMemo(() =>
		filterTasks(app.state(), {
			query: query(),
			status: status(),
		}),
	);

	const createTask = (event: Event) => {
		event.preventDefault();
		const result = app.apply((state, ctx) =>
			addTask(
				state,
				buildTask({ title: newTitle(), notes: "" }, ctx.now, ctx.nextId()),
			),
		);
		if (result.ok) {
			setNewTitle("");
			setCreateError("");
		} else {
			setCreateError(result.error);
		}
	};

	const handleStatusChange = (taskId: string, nextStatus: TaskStatus) => {
		app.apply((state, ctx) =>
			setTaskStatus(state, { taskId, status: nextStatus }, ctx.now),
		);
	};

	const handleReorder = (taskId: string, targetId: string) => {
		app.apply((state) => ok(reorderTask(state, taskId, targetId)));
	};

	const toggleJoin = (mode: JoinMode, taskId: string) => {
		const current = joinSelection();
		const same =
			current !== null && current.mode === mode && current.taskId === taskId;
		setJoinSelection(same ? null : { mode, taskId });
		setDependencyError("");
	};

	const handleJoinClick = (targetTaskId: string) => {
		const selection = joinSelection()!;
		const result = app.apply((state, ctx) =>
			selection.mode === "right"
				? toggleTaskDependency(state, targetTaskId, selection.taskId, ctx.now)
				: toggleTaskDependency(state, selection.taskId, targetTaskId, ctx.now),
		);
		if (result.ok) setDependencyError("");
		else setDependencyError(result.error);
	};

	return (
		<section class="space-y-5">
			<h1 class="text-2xl font-semibold">Tasks</h1>
			<form class="flex flex-wrap gap-2" onSubmit={createTask}>
				<input
					class="flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm transition-colors hover:border-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-slate-500"
					aria-label="New task title"
					placeholder="What needs doing?"
					value={newTitle()}
					onInput={(event) => setNewTitle(event.currentTarget.value)}
				/>
				<button
					type="submit"
					class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-sky-700 active:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950"
				>
					Add task
				</button>
			</form>
			<Show when={createError() !== ""}>
				<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
					{createError()}
				</p>
			</Show>
			<div class="flex flex-wrap gap-2">
				<input
					class="rounded-md border border-slate-300 px-2 py-1 text-sm transition-colors hover:border-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-slate-500"
					aria-label="Search tasks"
					placeholder="Search tasks"
					value={query()}
					onInput={(event) => setQuery(event.currentTarget.value)}
				/>
				<select
					class="rounded-md border border-slate-300 px-2 py-1 text-sm transition-colors hover:border-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-slate-500"
					aria-label="Filter tasks by status"
					value={status()}
					onChange={(event) =>
						setStatus(event.currentTarget.value as "all" | TaskStatus)
					}
				>
					<option value="all">All statuses</option>
					<option value="todo">Ready</option>
					<option value="in_progress">Started</option>
					<option value="done">Completed</option>
				</select>
			</div>

			<Show when={dependencyError() !== ""}>
				<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
					{dependencyError()}
				</p>
			</Show>
			<Show
				when={filtered().length > 0}
				fallback={
					<p class="text-sm text-slate-500">No tasks match your filters.</p>
				}
			>
				<TaskList
					tasks={filtered()}
					allTasks={app.state().tasks}
					onStatusChange={handleStatusChange}
					onReorder={handleReorder}
					joinSelection={joinSelection()}
					onToggleJoin={toggleJoin}
					onJoinClick={handleJoinClick}
				/>
			</Show>
		</section>
	);
}
