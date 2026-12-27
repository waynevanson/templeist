import { useNavigate } from "@solidjs/router";
import { type Accessor, createSignal, For, Show, untrack } from "solid-js";
import ChecklistView from "../components/ChecklistView";
import ConfirmDialog from "../components/ConfirmDialog";
import type { ItemAction } from "../domain/checklists";
import { ok } from "../domain/result";
import { parseTags } from "../domain/tags";
import {
	applyTaskChecklistAction,
	attachTaskChecklist,
	deleteTask,
	detachTaskChecklist,
	setTaskStatus,
	updateTask,
	withTaskFields,
} from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";
import { parseOptionalNumber } from "../domain/validation";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const STATUS_LABEL: Record<TaskStatus, string> = {
	todo: "To do",
	in_progress: "In progress",
	done: "Done",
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
	const [description, setDescription] = createSignal(initial.description);
	const [notes, setNotes] = createSignal(initial.notes);
	const [projectId, setProjectId] = createSignal(initial.projectId ?? "");
	const [tagsText, setTagsText] = createSignal(initial.tags.join(", "));
	const [dueDate, setDueDate] = createSignal(initial.dueDate ?? "");
	const [estimateText, setEstimateText] = createSignal(
		initial.estimateMinutes === undefined
			? ""
			: String(initial.estimateMinutes),
	);
	const [formError, setFormError] = createSignal("");
	const [templateId, setTemplateId] = createSignal("");
	const [confirmDelete, setConfirmDelete] = createSignal(false);

	const save = (event: Event) => {
		event.preventDefault();
		const candidate = withTaskFields(task(), {
			title: title(),
			description: description(),
			notes: notes(),
			projectId: projectId(),
			tags: parseTags(tagsText()),
			dueDate: dueDate(),
			estimateMinutes: parseOptionalNumber(estimateText()),
		});
		const result = app.apply((state, ctx) =>
			updateTask(state, candidate, ctx.now),
		);
		if (result.ok) setFormError("");
		else setFormError(result.error);
	};

	const changeStatus = (status: TaskStatus) => {
		app.apply((state, ctx) =>
			setTaskStatus(state, props.taskId, status, ctx.now),
		);
	};

	const attach = () => {
		app.apply((state, ctx) =>
			attachTaskChecklist(state, props.taskId, templateId(), ctx.now),
		);
	};

	const detach = () => {
		app.apply((state, ctx) =>
			detachTaskChecklist(state, props.taskId, ctx.now),
		);
	};

	const itemAction = (action: ItemAction) => {
		app.apply((state, ctx) =>
			applyTaskChecklistAction(state, props.taskId, action, ctx.now),
		);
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
				<span class="text-sm">Status: {STATUS_LABEL[task().status]}</span>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={task().status !== "todo"}
					onClick={() => changeStatus("in_progress")}
				>
					Start
				</button>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={task().status !== "in_progress"}
					onClick={() => changeStatus("todo")}
				>
					Pause
				</button>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={task().status === "done"}
					onClick={() => changeStatus("done")}
				>
					Mark done
				</button>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
					disabled={task().status !== "done"}
					onClick={() => changeStatus("todo")}
				>
					Reopen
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
					Description
					<textarea
						class={inputClass}
						aria-label="Task description"
						value={description()}
						onInput={(event) => setDescription(event.currentTarget.value)}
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
				<div class="grid gap-3 sm:grid-cols-2">
					<label class="block text-sm">
						Project
						<select
							class={inputClass}
							aria-label="Task project"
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
							class={inputClass}
							aria-label="Task tags"
							placeholder="comma, separated"
							value={tagsText()}
							onInput={(event) => setTagsText(event.currentTarget.value)}
						/>
					</label>
					<label class="block text-sm">
						Due date
						<input
							class={inputClass}
							type="date"
							aria-label="Task due date"
							value={dueDate()}
							onInput={(event) => setDueDate(event.currentTarget.value)}
						/>
					</label>
					<label class="block text-sm">
						Estimate (minutes)
						<input
							class={inputClass}
							type="number"
							min="1"
							aria-label="Task estimate"
							value={estimateText()}
							onInput={(event) => setEstimateText(event.currentTarget.value)}
						/>
					</label>
				</div>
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
					when={task().checklist}
					fallback={
						<p class="text-sm text-slate-500">No checklist attached.</p>
					}
				>
					{(checklist) => (
						<ChecklistView checklist={checklist()} onAction={itemAction} />
					)}
				</Show>
				<div class="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
					<label class="text-sm">
						Checklist template
						<select
							class="ml-2 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
							aria-label="Checklist template"
							value={templateId()}
							onChange={(event) => setTemplateId(event.currentTarget.value)}
						>
							<option value="">Choose a template</option>
							<For each={app.state().templates}>
								{(template) => (
									<option value={template.id}>{template.name}</option>
								)}
							</For>
						</select>
					</label>
					<button
						type="button"
						class="rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40 dark:border-slate-600"
						disabled={templateId() === ""}
						onClick={attach}
					>
						Attach checklist
					</button>
					<Show when={task().checklist}>
						<button
							type="button"
							class="rounded-md border border-slate-300 px-3 py-1 text-sm dark:border-slate-600"
							onClick={detach}
						>
							Detach checklist
						</button>
					</Show>
				</div>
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
