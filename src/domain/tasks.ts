import { err, ok, type Result } from "./result";
import type { AppData, Id, Task, TaskStatus } from "./types";
import { isNonEmptyString } from "./validation";

export type Availability = "ready" | "locked";
export type TaskActionType = "start" | "pause" | "complete" | "skip";

export interface TaskAction {
	type: TaskActionType;
	taskId: Id;
}

export interface TaskInput {
	title: string;
	notes: string;
	parentId?: Id;
}

export function buildTask(input: TaskInput, now: string, id: string): Task {
	const task: Task = {
		id,
		title: input.title.trim(),
		notes: input.notes,
		status: "todo",
		dependsOn: [],
		createdAt: now,
		updatedAt: now,
	};
	if (input.parentId !== undefined) task.parentId = input.parentId;
	return task;
}

export interface TaskFieldsInput {
	title: string;
	notes: string;
	dependsOn: Id[];
}

export function withTaskFields(task: Task, input: TaskFieldsInput): Task {
	return {
		...task,
		title: input.title,
		notes: input.notes,
		dependsOn: [...input.dependsOn],
	};
}

export function isTerminalStatus(status: TaskStatus): boolean {
	return status === "done" || status === "skipped";
}

export function deriveAvailability(tasks: Task[]): Record<Id, Availability> {
	const byId = new Map(tasks.map((task) => [task.id, task]));
	const availability: Record<Id, Availability> = {};
	for (const task of tasks) {
		availability[task.id] =
			task.status === "todo" &&
			task.dependsOn.every((id) => isTerminalStatus(byId.get(id)!.status))
				? "ready"
				: "locked";
	}
	return availability;
}

function hasDependencyCycle(byId: Map<Id, Task>, startId: Id): boolean {
	const visiting = new Set<Id>();
	const visited = new Set<Id>();
	const visit = (id: Id): boolean => {
		if (visiting.has(id)) return true;
		if (visited.has(id)) return false;
		visiting.add(id);
		for (const depId of byId.get(id)!.dependsOn) {
			if (visit(depId)) return true;
		}
		visiting.delete(id);
		visited.add(id);
		return false;
	};
	return visit(startId);
}

export function validateTask(state: AppData, task: Task): Result<Task> {
	if (!isNonEmptyString(task.title)) return err("Task title is required.");
	if (task.parentId !== undefined) {
		if (task.parentId === task.id) {
			return err("A task cannot be its own parent.");
		}
		if (!state.tasks.some((candidate) => candidate.id === task.parentId)) {
			return err("Parent task not found.");
		}
	}
	const byId = new Map(
		state.tasks.map((candidate) => [candidate.id, candidate]),
	);
	byId.set(task.id, task);
	for (const depId of task.dependsOn) {
		if (depId === task.id) {
			return err("A task cannot depend on itself.");
		}
		const dep = byId.get(depId);
		if (!dep) return err("Dependency not found.");
		if (dep.parentId !== task.parentId) {
			return err("Dependencies must be in the same checklist.");
		}
	}
	if (hasDependencyCycle(byId, task.id)) {
		return err("Dependencies must not form a cycle.");
	}
	return ok(task);
}

function normalizeTask(task: Task): Task {
	return { ...task, title: task.title.trim() };
}

export function addTask(state: AppData, task: Task): Result<AppData> {
	if (state.tasks.some((candidate) => candidate.id === task.id)) {
		return err("A task with this id already exists.");
	}
	const normalized = normalizeTask(task);
	const validated = validateTask(state, normalized);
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
	const validated = validateTask(state, normalized);
	if (!validated.ok) return validated;
	const tasks = [...state.tasks];
	tasks[index] = normalized;
	return ok({ ...state, tasks });
}

export function applyTaskAction(
	state: AppData,
	action: TaskAction,
	now: string,
): Result<AppData> {
	const index = state.tasks.findIndex((task) => task.id === action.taskId);
	if (index < 0) return err("Task not found.");
	const task = state.tasks[index]!;
	const availability = deriveAvailability(state.tasks);
	const ready = availability[task.id] === "ready";
	let next: Task = task;

	switch (action.type) {
		case "start": {
			if (task.status !== "todo") return err("Only todo tasks can be started.");
			if (!ready) return err("Task is locked.");
			next = { ...task, status: "in_progress", startedAt: now, updatedAt: now };
			break;
		}
		case "pause": {
			if (task.status !== "in_progress") {
				return err("Only in-progress tasks can be paused.");
			}
			next = { ...task, status: "todo", updatedAt: now };
			delete next.startedAt;
			break;
		}
		case "complete": {
			if (task.status === "todo" && !ready) return err("Task is locked.");
			if (task.status !== "todo" && task.status !== "in_progress") {
				return err("Task is already resolved.");
			}
			next = { ...task, status: "done", completedAt: now, updatedAt: now };
			delete next.startedAt;
			break;
		}
		case "skip": {
			if (task.status === "todo" && !ready) return err("Task is locked.");
			if (task.status !== "todo" && task.status !== "in_progress") {
				return err("Task is already resolved.");
			}
			next = { ...task, status: "skipped", completedAt: now, updatedAt: now };
			delete next.startedAt;
			break;
		}
	}

	const tasks = [...state.tasks];
	tasks[index] = next;
	return ok({ ...state, tasks });
}

export function deleteTask(state: AppData, taskId: string): AppData {
	if (!state.tasks.some((task) => task.id === taskId)) return state;
	const removed = new Set<Id>([taskId]);
	let added = true;
	while (added) {
		added = false;
		for (const task of state.tasks) {
			if (
				task.parentId !== undefined &&
				removed.has(task.parentId) &&
				!removed.has(task.id)
			) {
				removed.add(task.id);
				added = true;
			}
		}
	}
	const tasks = state.tasks
		.filter((task) => !removed.has(task.id))
		.map((task) =>
			task.dependsOn.some((id) => removed.has(id))
				? {
						...task,
						dependsOn: task.dependsOn.filter((id) => !removed.has(id)),
					}
				: task,
		);
	return { ...state, tasks };
}
