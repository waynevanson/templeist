import type { AppData, Task, TaskStatus } from "./types";

export interface TaskFilters {
	query: string;
	status: TaskStatus | "all";
}

export function matchesQuery(query: string, fields: string[]): boolean {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	return fields.some((field) => field.toLowerCase().includes(needle));
}

export function filterTasks(state: AppData, filters: TaskFilters): Task[] {
	return state.tasks.filter(
		(task) =>
			matchesQuery(filters.query, [task.title, task.notes]) &&
			(filters.status === "all" || task.status === filters.status),
	);
}
