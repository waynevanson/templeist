import {
	applyChecklistItemAction,
	type ItemAction,
	instantiateChecklist,
} from "./checklists";
import { err, ok, type Result } from "./result";
import { parseTags } from "./tags";
import type { AppData, Checklist, Task, TaskStatus } from "./types";
import { isIsoDate, isNonEmptyString, isPositiveInt } from "./validation";

export interface TaskInput {
	title: string;
	description: string;
	projectId?: string;
	tags: string[];
	dueDate?: string;
	estimateMinutes?: number;
	notes: string;
}

export function buildTask(input: TaskInput, now: string, id: string): Task {
	const task: Task = {
		id,
		title: input.title.trim(),
		description: input.description,
		status: "todo",
		tags: parseTags(input.tags),
		notes: input.notes,
		createdAt: now,
		updatedAt: now,
	};
	if (input.projectId !== undefined) task.projectId = input.projectId;
	if (input.dueDate !== undefined) task.dueDate = input.dueDate;
	if (input.estimateMinutes !== undefined)
		task.estimateMinutes = input.estimateMinutes;
	return task;
}

export interface TaskFieldsInput {
	title: string;
	description: string;
	notes: string;
	projectId: string;
	tags: string[];
	dueDate: string;
	estimateMinutes: number | undefined;
}

export function withTaskFields(task: Task, input: TaskFieldsInput): Task {
	const next: Task = {
		...task,
		title: input.title,
		description: input.description,
		notes: input.notes,
		tags: input.tags,
	};
	if (input.projectId === "") delete next.projectId;
	else next.projectId = input.projectId;
	if (input.dueDate === "") delete next.dueDate;
	else next.dueDate = input.dueDate;
	if (input.estimateMinutes === undefined) delete next.estimateMinutes;
	else next.estimateMinutes = input.estimateMinutes;
	return next;
}

export function validateTask(task: Task): Result<Task> {
	if (!isNonEmptyString(task.title)) return err("Task title is required.");
	if (task.dueDate !== undefined && !isIsoDate(task.dueDate)) {
		return err("Due date is invalid.");
	}
	if (
		task.estimateMinutes !== undefined &&
		!isPositiveInt(task.estimateMinutes)
	) {
		return err("Estimate must be a positive whole number.");
	}
	return ok(task);
}

function normalizeTask(task: Task): Task {
	return { ...task, title: task.title.trim(), tags: parseTags(task.tags) };
}

export function addTask(state: AppData, task: Task): Result<AppData> {
	if (state.tasks.some((candidate) => candidate.id === task.id)) {
		return err("A task with this id already exists.");
	}
	const normalized = normalizeTask(task);
	const validated = validateTask(normalized);
	if (!validated.ok) return validated;
	return ok({ ...state, tasks: [...state.tasks, normalized] });
}

export function updateTask(
	state: AppData,
	task: Task,
	now: string,
): Result<AppData> {
	const index = state.tasks.findIndex((candidate) => candidate.id === task.id);
	if (index < 0) return err("Task not found.");
	const normalized = normalizeTask({ ...task, updatedAt: now });
	const validated = validateTask(normalized);
	if (!validated.ok) return validated;
	const tasks = [...state.tasks];
	tasks[index] = normalized;
	return ok({ ...state, tasks });
}

export function setTaskStatus(
	state: AppData,
	taskId: string,
	status: TaskStatus,
	now: string,
): Result<AppData> {
	const index = state.tasks.findIndex((task) => task.id === taskId);
	if (index < 0) return err("Task not found.");
	const next: Task = { ...state.tasks[index]!, status, updatedAt: now };
	if (status === "done") next.completedAt = now;
	else delete next.completedAt;
	const tasks = [...state.tasks];
	tasks[index] = next;
	return ok({ ...state, tasks });
}

export function deleteTask(state: AppData, taskId: string): AppData {
	if (!state.tasks.some((task) => task.id === taskId)) return state;
	return { ...state, tasks: state.tasks.filter((task) => task.id !== taskId) };
}

function updateTaskChecklist(
	state: AppData,
	taskId: string,
	update: (task: Task) => Result<Checklist>,
	now: string,
): Result<AppData> {
	const index = state.tasks.findIndex((task) => task.id === taskId);
	if (index < 0) return err("Task not found.");
	const task = state.tasks[index]!;
	const result = update(task);
	if (!result.ok) return result;
	const tasks = [...state.tasks];
	tasks[index] = { ...task, checklist: result.value, updatedAt: now };
	return ok({ ...state, tasks });
}

export function attachTaskChecklist(
	state: AppData,
	taskId: string,
	templateId: string,
	now: string,
): Result<AppData> {
	const template = state.templates.find(
		(candidate) => candidate.id === templateId,
	);
	if (!template) return err("Template not found.");
	return updateTaskChecklist(
		state,
		taskId,
		() => ok(instantiateChecklist(template)),
		now,
	);
}

export function detachTaskChecklist(
	state: AppData,
	taskId: string,
	now: string,
): Result<AppData> {
	const index = state.tasks.findIndex((task) => task.id === taskId);
	if (index < 0) return err("Task not found.");
	const task = state.tasks[index]!;
	if (!task.checklist) return err("Task has no checklist.");
	const next: Task = { ...task, updatedAt: now };
	delete next.checklist;
	const tasks = [...state.tasks];
	tasks[index] = next;
	return ok({ ...state, tasks });
}

export function applyTaskChecklistAction(
	state: AppData,
	taskId: string,
	action: ItemAction,
	now: string,
): Result<AppData> {
	if (!state.tasks.some((task) => task.id === taskId))
		return err("Task not found.");
	return updateTaskChecklist(
		state,
		taskId,
		(task) =>
			task.checklist
				? applyChecklistItemAction(task.checklist, action, now)
				: err("Task has no checklist."),
		now,
	);
}
