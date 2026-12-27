import { runStatus } from "./checklists";
import type {
	AppData,
	ChecklistRun,
	ChecklistTemplate,
	RunStatus,
	Task,
	TaskStatus,
} from "./types";

export interface TaskFilters {
	query: string;
	status: TaskStatus | "all";
}

export interface TemplateFilters {
	query: string;
}

export interface RunFilters {
	query: string;
	tag: string;
	status: RunStatus | "all";
}

export function matchesQuery(query: string, fields: string[]): boolean {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	return fields.some((field) => field.toLowerCase().includes(needle));
}

function matchesTag(tags: string[], filter: string): boolean {
	return !filter || tags.includes(filter);
}

const TASK_STATUS_RANK: Record<TaskStatus, number> = {
	todo: 0,
	in_progress: 1,
	done: 2,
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
				matchesQuery(filters.query, [task.title, task.notes]) &&
				(filters.status === "all" || task.status === filters.status),
		)
		.toSorted(compareTasks);
}

export function filterTemplates(
	state: AppData,
	filters: TemplateFilters,
): ChecklistTemplate[] {
	return state.templates
		.filter((template) =>
			matchesQuery(filters.query, [template.name, template.description]),
		)
		.toSorted((a, b) => a.name.localeCompare(b.name));
}

export function filterRuns(
	state: AppData,
	filters: RunFilters,
): ChecklistRun[] {
	return state.runs
		.filter((run) => {
			const status = runStatus(run.checklist);
			return (
				matchesQuery(filters.query, [run.name, run.checklist.templateName]) &&
				matchesTag(run.tags, filters.tag) &&
				(filters.status === "all" || status === filters.status)
			);
		})
		.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function allTags(state: AppData): string[] {
	const tags = new Set<string>();
	for (const run of state.runs) for (const tag of run.tags) tags.add(tag);
	return [...tags].toSorted((a, b) => a.localeCompare(b));
}
