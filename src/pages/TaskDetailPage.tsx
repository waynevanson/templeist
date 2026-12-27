import { useNavigate } from "@solidjs/router";
import { type Accessor, createSignal, For, Show, untrack } from "solid-js";
import ConfirmDialog from "../components/ConfirmDialog";
import TaskList from "../components/TaskList";
import { ok } from "../domain/result";
import {
	addTask,
	applyTaskAction,
	buildTask,
	deleteTask,
	deriveAvailability,
	type TaskActionType,
	updateTask,
	withTaskFields,
} from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const STATUS_LABEL: Record<TaskStatus, string> = {
	todo: "To do",
	in_progress: "In progress",
	done: "Done",
	skipped: "Skipped",
};

const inputClass =
	"w-full rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900";

function TaskDetail(props: { task: Accessor<Task>; taskId: string }) {
	const app = useAppState();
	const navigate = useNavigate();
	const task = () => props.task();

	// The form edits a local draft seeded once from the task.
	const initial = untrack(() => props.task());
	const [title, setTitle] = createSignal(initial.title);
	const [notes, setNotes] = createSignal(initial.notes);
	const [dependsOn, setDependsOn] = createSignal<string[]>([
		...initial.dependsOn,
	]);
	const [formError, setFormError] = createSignal("");
	const [newItemTitle, setNewItemTitle] = createSignal("");
	const [itemError, setItemError] = createSignal("");
	const [confirmDelete, setConfirmDelete] = createSignal(false);

	const availability = () => deriveAvailability(app.state().tasks);
	const ready = () => availability()[props.taskId] === "ready";
	const canAct = () =>
		task().status === "todo" ? ready() : task().status === "in_progress";
	const label = () =>
		task().status === "todo"
			? ready()
				? "Ready"
				: "Locked"
			: STATUS_LABEL[task().status];

	const siblings = () =>
		app
			.state()
			.tasks.filter(
				(candidate) =>
					candidate.id !== props.taskId &&
					candidate.parentId === task().parentId,
			);
	const children = () =>
		app
			.state()
			.tasks.filter((candidate) => candidate.parentId === props.taskId);

	const toggleDependency = (dependencyId: string, checked: boolean) => {
		setDependsOn((previous) =>
			checked
				? [...previous, dependencyId]
				: previous.filter((id) => id !== dependencyId),
		);
	};

	const save = (event: Event) => {
		event.preventDefault();
		const candidate = withTaskFields(task(), {
			title: title(),
			notes: notes(),
			dependsOn: dependsOn(),
		});
		const result = app.apply((state, ctx) =>
			updateTask(state, candidate, ctx.now),
		);
		if (result.ok) setFormError("");
		else setFormError(result.error);
	};

	const act = (taskId: string, type: TaskActionType) => {
		app.apply((state, ctx) =>
			applyTaskAction(state, { type, taskId }, ctx.now),
		);
	};

	const addItem = (event: Event) => {
		event.preventDefault();
		const result = app.apply((state, ctx) =>
			addTask(
				state,
				buildTask(
					{ title: newItemTitle(), notes: "", parentId: props.taskId },
					ctx.now,
					ctx.nextId(),
				),
			),
		);
		if (result.ok) {
			setNewItemTitle("");
			setItemError("");
		} else {
			setItemError(result.error);
		}
	};

	const remove = () => {
		setConfirmDelete(false);
		app.apply((state) => ok(deleteTask(state, props.taskId)));
		navigate(appPaths.tasks());
	};

	return (
		<section class="space-y-5">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h1 class="text-2xl font-semibold">{task().title}</h1>
				<a class="text-sm underline" href={appPaths.tasks()}>
					Back to tasks
				</a>
			</div>

			<div class="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
				<span class="text-sm">Status: {label()}</span>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={task().status !== "todo" || !ready()}
					onClick={() => act(props.taskId, "start")}
				>
					Start
				</button>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={task().status !== "in_progress"}
					onClick={() => act(props.taskId, "pause")}
				>
					Pause
				</button>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={!canAct()}
					onClick={() => act(props.taskId, "complete")}
				>
					Complete
				</button>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={!canAct()}
					onClick={() => act(props.taskId, "skip")}
				>
					Skip
				</button>
			</div>

			<form
				class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
				onSubmit={save}
			>
				<label class="block text-sm">
					Title
					<input
						class={inputClass}
						aria-label="Task title"
						value={title()}
						onInput={(event) => setTitle(event.currentTarget.value)}
					/>
				</label>
				<label class="block text-sm">
					Notes
					<textarea
						class={inputClass}
						aria-label="Task notes"
						value={notes()}
						onInput={(event) => setNotes(event.currentTarget.value)}
					/>
				</label>
				<fieldset class="flex flex-wrap gap-3 text-xs">
					<legend class="text-slate-500">Depends on</legend>
					<For each={siblings()}>
						{(other) => (
							<label class="flex items-center gap-1">
								<input
									type="checkbox"
									checked={dependsOn().includes(other.id)}
									onChange={(event) =>
										toggleDependency(other.id, event.currentTarget.checked)
									}
								/>
								{other.title}
							</label>
						)}
					</For>
				</fieldset>
				<button
					type="submit"
					class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white"
				>
					Save task
				</button>
				<Show when={formError() !== ""}>
					<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
						{formError()}
					</p>
				</Show>
			</form>

			<div class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
				<h2 class="font-semibold">Checklist</h2>
				<Show
					when={children().length > 0}
					fallback={
						<p class="text-sm text-slate-500">No checklist items yet.</p>
					}
				>
					<TaskList
						tasks={children()}
						allTasks={app.state().tasks}
						onAction={act}
					/>
				</Show>
				<form class="flex flex-wrap gap-2" onSubmit={addItem}>
					<input
						class="flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
						aria-label="New checklist item title"
						placeholder="Add a checklist item"
						value={newItemTitle()}
						onInput={(event) => setNewItemTitle(event.currentTarget.value)}
					/>
					<button
						type="submit"
						class="rounded-md border border-slate-300 px-3 py-1 text-sm dark:border-slate-600"
					>
						Add item
					</button>
				</form>
				<Show when={itemError() !== ""}>
					<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
						{itemError()}
					</p>
				</Show>
			</div>

			<div class="space-y-2">
				<button
					type="button"
					class="rounded-md border border-rose-300 px-3 py-1.5 text-sm text-rose-700 dark:border-rose-700 dark:text-rose-300"
					onClick={() => setConfirmDelete(true)}
				>
					Delete task
				</button>
				<Show when={confirmDelete()}>
					<ConfirmDialog
						title="Delete task"
						message="This removes the task and its checklist."
						confirmLabel="Delete task"
						onCancel={() => setConfirmDelete(false)}
						onConfirm={remove}
					/>
				</Show>
			</div>
		</section>
	);
}

export default function TaskDetailPage(props: { taskId: string }) {
	const app = useAppState();
	const task = () =>
		app.state().tasks.find((candidate) => candidate.id === props.taskId);
	return (
		<Show
			when={task()}
			fallback={
				<section class="space-y-3">
					<h1 class="text-2xl font-semibold">Task not found</h1>
					<a class="underline" href={appPaths.tasks()}>
						Back to tasks
					</a>
				</section>
			}
		>
			{(current) => <TaskDetail task={current} taskId={props.taskId} />}
		</Show>
	);
}
