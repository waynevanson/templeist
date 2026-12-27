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

const TASK_STATUS_RANK: Record<TaskStatus, number> = {
	todo: 0,
	in_progress: 1,
	done: 2,
	skipped: 3,
};

export function compareTasks(a: Task, b: Task): number {
	const rank = TASK_STATUS_RANK[a.status] - TASK_STATUS_RANK[b.status];
	if (rank !== 0) return rank;
	return b.createdAt.localeCompare(a.createdAt);
}

export function filterTasks(state: AppData, filters: TaskFilters): Task[] {
	return state.tasks
		.filter(
			(task) =>
				task.parentId === undefined &&
				matchesQuery(filters.query, [task.title, task.notes]) &&
				(filters.status === "all" || task.status === filters.status),
		)
		.toSorted(compareTasks);
}
