import { err, ok, type Result } from "./result";
import type { AppData, Id, Task, TaskStatus } from "./types";
import { isNonEmptyString } from "./validation";

export interface TaskStatusUpdate {
	taskId: Id;
	status: TaskStatus;
}

export interface TaskInput {
	title: string;
	notes: string;
}

export function buildTask(input: TaskInput, now: string, id: string): Task {
	return {
		id,
		title: input.title.trim(),
		notes: input.notes,
		status: "todo",
		dependsOn: [],
		createdAt: now,
		updatedAt: now,
	};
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
	return status === "done";
}

export function dependenciesDone(tasks: Task[], task: Task): boolean {
	const byId = new Map(tasks.map((candidate) => [candidate.id, candidate]));
	return task.dependsOn.every((id) => isTerminalStatus(byId.get(id)!.status));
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
	const byId = new Map(
		state.tasks.map((candidate) => [candidate.id, candidate]),
	);
	byId.set(task.id, task);
	for (const depId of task.dependsOn) {
		if (depId === task.id) {
			return err("A task cannot depend on itself.");
		}
		if (!byId.has(depId)) return err("Dependency not found.");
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

export function toggleTaskDependency(
	state: AppData,
	taskId: Id,
	dependencyId: Id,
	now: string,
): Result<AppData> {
	const task = state.tasks.find((candidate) => candidate.id === taskId);
	if (!task) return err("Task not found.");
	const dependsOn = task.dependsOn.includes(dependencyId)
		? task.dependsOn.filter((id) => id !== dependencyId)
		: [...task.dependsOn, dependencyId];
	return updateTask(state, { ...task, dependsOn }, now);
}

export function setTaskStatus(
	state: AppData,
	update: TaskStatusUpdate,
	now: string,
): Result<AppData> {
	const index = state.tasks.findIndex((task) => task.id === update.taskId);
	if (index < 0) return err("Task not found.");
	const task = state.tasks[index]!;
	if (task.status === update.status) return ok(state);
	if (update.status !== "todo") {
		const unlocked = dependenciesDone(state.tasks, task);
		if (update.status === "in_progress" && !unlocked) {
			return err("Task is locked.");
		}
		if (
			update.status === "done" &&
			task.status !== "in_progress" &&
			!unlocked
		) {
			return err("Task is locked.");
		}
	}
	let next: Task;
	if (update.status === "todo") {
		next = { ...task, status: update.status, updatedAt: now };
		delete next.startedAt;
		delete next.completedAt;
	} else if (update.status === "in_progress") {
		next = {
			...task,
			status: update.status,
			startedAt: now,
			updatedAt: now,
		};
		delete next.completedAt;
	} else {
		next = {
			...task,
			status: update.status,
			completedAt: now,
			updatedAt: now,
		};
		delete next.startedAt;
	}
	const tasks = [...state.tasks];
	tasks[index] = next;
	return ok({ ...state, tasks });
}

export function setTasksStatus(
	state: AppData,
	taskIds: Id[],
	status: TaskStatus,
	now: string,
): Result<AppData> {
	let next = state;
	for (const taskId of taskIds) {
		const result = setTaskStatus(next, { taskId, status }, now);
		if (!result.ok) return result;
		next = result.value;
	}
	return ok(next);
}

export function reorderTask(state: AppData, taskId: Id, targetId: Id): AppData {
	const fromIndex = state.tasks.findIndex((task) => task.id === taskId);
	const toIndex = state.tasks.findIndex((task) => task.id === targetId);
	if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return state;
	const tasks = [...state.tasks];
	const [moved] = tasks.splice(fromIndex, 1);
	tasks.splice(toIndex, 0, moved!);
	return { ...state, tasks };
}

export function deleteTasks(state: AppData, taskIds: Id[]): AppData {
	return taskIds.reduce(
		(current, taskId) => deleteTask(current, taskId),
		state,
	);
}

export function deleteTask(state: AppData, taskId: string): AppData {
	if (!state.tasks.some((task) => task.id === taskId)) return state;
	const tasks = state.tasks
		.values()
		.filter((task) => task.id !== taskId)
		.map((task) =>
			task.dependsOn.includes(taskId)
				? {
						...task,
						dependsOn: task.dependsOn.filter((id) => id !== taskId),
					}
				: task,
		)
		.toArray();
	return { ...state, tasks };
}
