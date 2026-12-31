import { createMemo, createSignal, Show } from "solid-js";
import ConfirmDialog from "../components/ConfirmDialog";
import { StatusIcon } from "../components/StatusCheckbox";
import TaskGraph from "../components/TaskGraph";
import TaskList, {
	type JoinMode,
	type JoinSelection,
} from "../components/TaskList";
import { filterTasks } from "../domain/filters";
import { ok } from "../domain/result";
import { orderTasks } from "../domain/sorting";
import {
	addTask,
	buildTask,
	deleteTask,
	deleteTasks,
	reorderTask,
	setTaskStatus,
	setTasksStatus,
	toggleTaskDependency,
	updateTask,
} from "../domain/tasks";
import type { TaskStatus, ThemePreference } from "../domain/types";
import { featureFlags } from "../lib/features";
import { useAppState } from "../state/app-state";

const BULK_ACTION_CLASS =
	"inline-flex aspect-square h-9 w-9 items-center justify-center transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:focus-visible:ring-sky-300";
const BULK_ACTION_IDLE_CLASS =
	"text-slate-600 hover:bg-slate-100 active:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 dark:active:bg-slate-700";
const BULK_ACTION_DONE_CLASS =
	"bg-sky-600 text-white duration-0 hover:bg-sky-700 active:bg-sky-800";
const TOOLBAR_BUTTON_CLASS =
	"inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950";
const TOOLBAR_BUTTON_ACTIVE_CLASS =
	"border-sky-600 bg-sky-600 text-white duration-0 hover:bg-sky-700 active:bg-sky-800";
const TOOLBAR_BUTTON_IDLE_CLASS =
	"border-slate-300 text-slate-700 hover:bg-slate-100 active:bg-slate-200 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800 dark:active:bg-slate-700";
const ICON_BUTTON_CLASS =
	"inline-flex aspect-square h-9 w-9 items-center justify-center rounded-md border border-slate-300 text-slate-700 transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800 dark:active:bg-slate-700 dark:focus-visible:ring-offset-slate-950";
const STATUS_FILTER_OPTIONS: { value: "all" | TaskStatus; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "todo", label: "Ready" },
	{ value: "done", label: "Completed" },
];
const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
	{ value: "system", label: "System" },
	{ value: "light", label: "Light" },
	{ value: "dark", label: "Dark" },
];

function cycleOption<T>(options: readonly { value: T }[], current: T): T {
	const index = options.findIndex((option) => option.value === current);
	return options[(index + 1) % options.length]!.value;
}

function ThemeIcon(props: { theme: ThemePreference }) {
	return (
		<svg class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
			<Show when={props.theme === "system"}>
				<rect
					x="2"
					y="2.5"
					width="12"
					height="8.5"
					rx="1.25"
					stroke="currentColor"
					stroke-width="1.5"
				/>
				<path
					d="M5.5 13.5h5M8 11v2.5"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</Show>
			<Show when={props.theme === "light"}>
				<circle
					cx="8"
					cy="8"
					r="2.75"
					stroke="currentColor"
					stroke-width="1.5"
				/>
				<path
					d="M8 1.5v1.75M8 12.75v1.75M1.5 8h1.75M12.75 8h1.75M3.4 3.4l1.25 1.25M11.35 11.35l1.25 1.25M12.6 3.4l-1.25 1.25M4.65 11.35l-1.25 1.25"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</Show>
			<Show when={props.theme === "dark"}>
				<path
					d="M13.5 9.5A5.75 5.75 0 0 1 6.5 2.5a5.75 5.75 0 1 0 7 7Z"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linejoin="round"
				/>
			</Show>
		</svg>
	);
}

function StatusFilterIcon(props: { value: "all" | TaskStatus }) {
	return (
		<Show
			when={props.value !== "all"}
			fallback={
				<svg class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
					<path
						d="M2.5 4h11M4.5 8h7M6.5 12h3"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
					/>
				</svg>
			}
		>
			<StatusIcon status={props.value === "done" ? "done" : "todo"} />
		</Show>
	);
}

export default function TasksPage() {
	const app = useAppState();
	const [newTitle, setNewTitle] = createSignal("");
	const [createError, setCreateError] = createSignal("");
	const [query, setQuery] = createSignal("");
	const [status, setStatus] = createSignal<"all" | TaskStatus>("all");
	const [selectedIds, setSelectedIds] = createSignal<string[]>([]);
	const showGraph = () =>
		featureFlags.graphView && app.state().preferences.graphView;
	const [bulkError, setBulkError] = createSignal("");
	const [confirmBulkDelete, setConfirmBulkDelete] = createSignal(false);
	const [joinMode, setJoinMode] = createSignal(false);
	const [joinSelection, setJoinSelection] = createSignal<JoinSelection | null>(
		null,
	);
	const [dependencyError, setDependencyError] = createSignal("");
	const currentStatusOption = () =>
		STATUS_FILTER_OPTIONS.find((option) => option.value === status()) ??
		STATUS_FILTER_OPTIONS[0]!;
	const cycleStatus = () =>
		setStatus(cycleOption(STATUS_FILTER_OPTIONS, status()));
	const currentThemeOption = () =>
		THEME_OPTIONS.find(
			(option) => option.value === app.state().preferences.theme,
		) ?? THEME_OPTIONS[0]!;
	const cycleTheme = () =>
		app.setTheme(cycleOption(THEME_OPTIONS, app.state().preferences.theme));

	const visibleTasks = createMemo(() =>
		orderTasks(
			filterTasks(app.state(), {
				query: query(),
				status: status(),
			}),
			app.state().tasks,
			app.pinnedDoneIds(),
		),
	);
	const selectedTasks = createMemo(() =>
		app.state().tasks.filter((task) => selectedIds().includes(task.id)),
	);
	const selectedStatus = (): TaskStatus | "indeterminate" => {
		const tasks = selectedTasks();
		const doneCount = tasks.filter((task) => task.status === "done").length;
		if (doneCount === 0) return "todo";
		if (doneCount === tasks.length) return "done";
		return "indeterminate";
	};

	const createTask = (event: Event) => {
		event.preventDefault();
		const result = app.apply((state, ctx) =>
			addTask(state, buildTask({ title: newTitle() }, ctx.now, ctx.nextId())),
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

	const handleTitleChange = (taskId: string, title: string) => {
		app.apply((state, ctx) => {
			const task = state.tasks.find((candidate) => candidate.id === taskId)!;
			return updateTask(state, { ...task, title }, ctx.now);
		});
	};

	const handleDelete = (taskId: string) => {
		app.apply((state) => ok(deleteTask(state, taskId)));
		setSelectedIds((previous) => previous.filter((id) => id !== taskId));
		setBulkError("");
	};

	const handleReorder = (taskId: string, targetId: string) => {
		app.apply((state) => ok(reorderTask(state, taskId, targetId)));
	};

	const clearSelection = () => {
		setSelectedIds([]);
		setBulkError("");
	};

	const toggleSelectedStatus = () => {
		const nextStatus: TaskStatus =
			selectedStatus() === "done" ? "todo" : "done";
		const result = app.apply((state, ctx) =>
			setTasksStatus(state, selectedIds(), nextStatus, ctx.now),
		);
		if (result.ok) setBulkError("");
		else setBulkError(result.error);
	};

	const deleteSelected = () => {
		const taskIds = selectedIds();
		setConfirmBulkDelete(false);
		app.apply((state) => ok(deleteTasks(state, taskIds)));
		clearSelection();
	};

	const toggleJoinSelection = (mode: JoinMode, taskId: string) => {
		const tasks = app.state().tasks;
		const relatedIds =
			mode === "left"
				? tasks.find((task) => task.id === taskId)!.dependsOn
				: tasks
						.filter((task) => task.dependsOn.includes(taskId))
						.map((task) => task.id);
		setSelectedIds((previous) => {
			const allSelected = relatedIds.every((id) => previous.includes(id));
			if (allSelected) {
				return previous.filter((id) => !relatedIds.includes(id));
			}
			return [
				...previous,
				...relatedIds.filter((id) => !previous.includes(id)),
			];
		});
		setBulkError("");
	};

	const toggleJoinMode = () => {
		setJoinMode(!joinMode());
		setJoinSelection(null);
		setDependencyError("");
	};

	const toggleJoin = (mode: JoinMode, taskId: string) => {
		const current = joinSelection();
		const next = current?.mode === mode ? null : { mode, taskId };
		setJoinSelection(next);
		if (next !== null) clearSelection();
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

	const toggleGraphView = () => {
		app.setGraphView(!showGraph());
		clearSelection();
		setJoinMode(false);
		setJoinSelection(null);
		setDependencyError("");
	};

	return (
		<section class="space-y-5">
			<div class="flex items-center justify-between gap-3 px-4">
				<h1 class="text-2xl font-semibold">Tasks</h1>
				<button
					type="button"
					class={ICON_BUTTON_CLASS}
					aria-label={`Theme: ${currentThemeOption().label}`}
					title={`Theme: ${currentThemeOption().label}`}
					onClick={cycleTheme}
				>
					<ThemeIcon theme={currentThemeOption().value} />
				</button>
			</div>
			<form class="flex flex-wrap gap-2 px-4" onSubmit={createTask}>
				<input
					class="flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm transition-colors hover:border-slate-400 focus:outline-2 focus:-outline-offset-1 focus:outline-solid focus:outline-slate-900 dark:focus:outline-sky-300 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-slate-500"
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
				<p role="alert" class="px-4 text-sm text-rose-600 dark:text-rose-400">
					{createError()}
				</p>
			</Show>
			<div class="flex flex-wrap items-center gap-2 px-4">
				<Show when={!showGraph()}>
					<input
						class="rounded-md border border-slate-300 px-2 py-1 text-sm transition-colors hover:border-slate-400 focus:outline-2 focus:-outline-offset-1 focus:outline-solid focus:outline-slate-900 dark:focus:outline-sky-300 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-slate-500"
						aria-label="Search tasks"
						placeholder="Search tasks"
						value={query()}
						onInput={(event) => setQuery(event.currentTarget.value)}
					/>
					<button
						type="button"
						class={ICON_BUTTON_CLASS}
						aria-label={`Filter tasks by status: ${currentStatusOption().label}`}
						title={`Filter tasks by status: ${currentStatusOption().label}`}
						onClick={cycleStatus}
					>
						<StatusFilterIcon value={currentStatusOption().value} />
					</button>
					<Show when={selectedIds().length > 0}>
						<div
							role="group"
							aria-label="Bulk actions"
							class="inline-flex items-stretch divide-x divide-slate-300 border border-slate-300 dark:divide-slate-600 dark:border-slate-600"
						>
							<span class="inline-flex items-center px-3 text-sm font-medium tabular-nums">
								{selectedIds().length} selected
							</span>
							<button
								type="button"
								role="checkbox"
								class={[
									BULK_ACTION_CLASS,
									{
										[BULK_ACTION_DONE_CLASS]: selectedStatus() === "done",
										[BULK_ACTION_IDLE_CLASS]: selectedStatus() !== "done",
									},
								]}
								aria-label="Done"
								title="Toggle selected tasks done"
								aria-checked={
									selectedStatus() === "done"
										? "true"
										: selectedStatus() === "indeterminate"
											? "mixed"
											: "false"
								}
								onClick={toggleSelectedStatus}
							>
								<StatusIcon status={selectedStatus()} />
							</button>
							<button
								type="button"
								class="inline-flex aspect-square h-9 w-9 items-center justify-center text-rose-600 transition-colors hover:bg-rose-50 active:bg-rose-100 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-500 dark:text-rose-400 dark:hover:bg-rose-950/40 dark:active:bg-rose-900/40"
								aria-label="Delete"
								title="Delete selected tasks"
								onClick={() => setConfirmBulkDelete(true)}
							>
								<svg
									class="h-4 w-4"
									viewBox="0 0 16 16"
									fill="none"
									aria-hidden="true"
								>
									<path
										d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8.5h6.8l.6-8.5M6.5 7v3.5M9.5 7v3.5"
										stroke="currentColor"
										stroke-width="1.5"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
								</svg>
							</button>
							<button
								type="button"
								class={[BULK_ACTION_CLASS, BULK_ACTION_IDLE_CLASS]}
								aria-label="Clear selection"
								title="Clear selection"
								onClick={clearSelection}
							>
								<svg
									class="h-4 w-4"
									viewBox="0 0 16 16"
									fill="none"
									aria-hidden="true"
								>
									<path
										d="M4 4l8 8M12 4l-8 8"
										stroke="currentColor"
										stroke-width="1.5"
										stroke-linecap="round"
									/>
								</svg>
							</button>
						</div>
					</Show>
					<Show when={featureFlags.joinMode}>
						<button
							type="button"
							class={[
								TOOLBAR_BUTTON_CLASS,
								"ml-auto",
								{
									[TOOLBAR_BUTTON_ACTIVE_CLASS]: joinMode(),
									[TOOLBAR_BUTTON_IDLE_CLASS]: !joinMode(),
								},
							]}
							aria-pressed={joinMode() ? "true" : "false"}
							onClick={toggleJoinMode}
						>
							<svg
								class="h-4 w-4"
								viewBox="0 0 16 16"
								fill="none"
								aria-hidden="true"
							>
								<path
									d="M2 5h9M8.5 2.5 11 5 8.5 7.5M14 11H5M7.5 8.5 5 11l2.5 2.5"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
							Join mode
						</button>
					</Show>
				</Show>
				<Show when={featureFlags.graphView}>
					<button
						type="button"
						class={[
							TOOLBAR_BUTTON_CLASS,
							{ "ml-auto": showGraph() || !featureFlags.joinMode },
							{
								[TOOLBAR_BUTTON_ACTIVE_CLASS]: showGraph(),
								[TOOLBAR_BUTTON_IDLE_CLASS]: !showGraph(),
							},
						]}
						aria-pressed={showGraph() ? "true" : "false"}
						onClick={toggleGraphView}
					>
						<svg
							class="h-4 w-4"
							viewBox="0 0 16 16"
							fill="none"
							aria-hidden="true"
						>
							<path
								d="M4 4h8M3 5.5l4 5M13 5.5l-4 5"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
							/>
							<circle cx="3" cy="4" r="1.5" fill="currentColor" />
							<circle cx="13" cy="4" r="1.5" fill="currentColor" />
							<circle cx="8" cy="12" r="1.5" fill="currentColor" />
						</svg>
						Graph view
					</button>
				</Show>
			</div>

			<Show when={dependencyError() !== ""}>
				<p role="alert" class="px-4 text-sm text-rose-600 dark:text-rose-400">
					{dependencyError()}
				</p>
			</Show>
			<Show when={bulkError() !== ""}>
				<p role="alert" class="px-4 text-sm text-rose-600 dark:text-rose-400">
					{bulkError()}
				</p>
			</Show>
			<Show when={confirmBulkDelete()}>
				<ConfirmDialog
					title="Delete selected tasks"
					message="This removes the selected tasks."
					confirmLabel="Delete selected tasks"
					onCancel={() => setConfirmBulkDelete(false)}
					onConfirm={deleteSelected}
				/>
			</Show>
			<Show
				when={!showGraph()}
				fallback={
					<div class="px-4">
						<TaskGraph
							tasks={app.state().tasks}
							onStatusChange={handleStatusChange}
							onReorder={handleReorder}
							onTitleChange={handleTitleChange}
						/>
					</div>
				}
			>
				<Show
					when={visibleTasks().length > 0}
					fallback={
						<p class="px-4 text-sm text-slate-500">
							No tasks match your filters.
						</p>
					}
				>
					<TaskList
						tasks={visibleTasks()}
						allTasks={app.state().tasks}
						pinnedDoneIds={app.pinnedDoneIds()}
						onStatusChange={handleStatusChange}
						onReorder={handleReorder}
						onTitleChange={handleTitleChange}
						onDelete={handleDelete}
						joinMode={joinMode()}
						joinSelection={joinSelection()}
						onToggleJoin={toggleJoin}
						onJoinClick={handleJoinClick}
						onToggleJoinSelection={toggleJoinSelection}
						selectedIds={selectedIds()}
					/>
				</Show>
			</Show>
		</section>
	);
}
