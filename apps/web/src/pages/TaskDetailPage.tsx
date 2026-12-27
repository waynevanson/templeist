import { useNavigate } from "@solidjs/router";
import { type Accessor, createSignal, For, Show, untrack } from "solid-js";
import ConfirmDialog from "../components/ConfirmDialog";
import StatusButtonGroup from "../components/StatusButtonGroup";
import { matchesQuery } from "../domain/filters";
import { ok } from "../domain/result";
import {
	deleteTask,
	setTaskStatus,
	updateTask,
	withTaskFields,
} from "../domain/tasks";
import type { Task } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const inputClass =
	"w-full rounded-md border border-slate-300 px-2 py-1 text-sm transition-colors hover:border-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:border-slate-600 dark:bg-slate-900 dark:hover:border-slate-500";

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
	const [dependencyQuery, setDependencyQuery] = createSignal("");
	const [formError, setFormError] = createSignal("");
	const [confirmDelete, setConfirmDelete] = createSignal(false);

	const otherTasks = () =>
		app.state().tasks.filter((candidate) => candidate.id !== props.taskId);

	const dependencyOptions = () =>
		otherTasks().filter((candidate) =>
			matchesQuery(dependencyQuery(), [candidate.title]),
		);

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
				<StatusButtonGroup
					task={task()}
					allTasks={app.state().tasks}
					onStatusChange={(status) =>
						app.apply((state, ctx) =>
							setTaskStatus(state, { taskId: props.taskId, status }, ctx.now),
						)
					}
				/>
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
				<fieldset class="space-y-2 text-xs">
					<legend class="text-sm">Depends on</legend>
					<input
						class={inputClass}
						aria-label="Search dependencies"
						placeholder="Search tasks"
						value={dependencyQuery()}
						onInput={(event) => setDependencyQuery(event.currentTarget.value)}
					/>
					<Show
						when={dependencyOptions().length > 0}
						fallback={<p class="text-slate-500">No tasks match.</p>}
					>
						<div class="flex flex-col gap-2">
							<For each={dependencyOptions()}>
								{(other) => (
									<label class="flex items-center gap-2">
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
						</div>
					</Show>
				</fieldset>
				<button
					type="submit"
					class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-sky-700 active:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950"
				>
					Save task
				</button>
				<Show when={formError() !== ""}>
					<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
						{formError()}
					</p>
				</Show>
			</form>

			<div class="space-y-2">
				<button
					type="button"
					class="rounded-md border border-rose-300 px-3 py-1.5 text-sm text-rose-700 transition-colors hover:bg-rose-50 active:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:border-rose-700 dark:text-rose-300 dark:hover:bg-rose-950/40 dark:active:bg-rose-900/40 dark:focus-visible:ring-offset-slate-950"
					onClick={() => setConfirmDelete(true)}
				>
					Delete task
				</button>
				<Show when={confirmDelete()}>
					<ConfirmDialog
						title="Delete task"
						message="This removes the task."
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
