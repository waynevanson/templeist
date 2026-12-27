import { createMemo, createSignal, Show } from "solid-js";
import TaskList from "../components/TaskList";
import { filterTasks } from "../domain/filters";
import { ok } from "../domain/result";
import {
	addTask,
	applyTaskAction,
	buildTask,
	reorderTask,
} from "../domain/tasks";
import type { TaskStatus } from "../domain/types";
import { useAppState } from "../state/app-state";

export default function TasksPage() {
	const app = useAppState();
	const [newTitle, setNewTitle] = createSignal("");
	const [createError, setCreateError] = createSignal("");
	const [query, setQuery] = createSignal("");
	const [status, setStatus] = createSignal<"all" | TaskStatus>("all");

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

	const handleAction = (
		taskId: string,
		type: "start" | "complete" | "skip",
	) => {
		app.apply((state, ctx) =>
			applyTaskAction(state, { type, taskId }, ctx.now),
		);
	};

	const handleReorder = (taskId: string, targetId: string) => {
		app.apply((state) => ok(reorderTask(state, taskId, targetId)));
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
					<option value="skipped">Skipped</option>
				</select>
			</div>
			<Show
				when={filtered().length > 0}
				fallback={
					<p class="text-sm text-slate-500">No tasks match your filters.</p>
				}
			>
				<TaskList
					tasks={filtered()}
					allTasks={app.state().tasks}
					onAction={handleAction}
					onReorder={handleReorder}
				/>
			</Show>
		</section>
	);
}
