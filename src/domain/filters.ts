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
	projectId: string;
	tag: string;
	status: TaskStatus | "all";
}

export interface TemplateFilters {
	query: string;
	projectId: string;
	tag: string;
}

export interface RunFilters {
	query: string;
	projectId: string;
	tag: string;
	status: RunStatus | "all";
}

export function matchesQuery(
	query: string,
	fields: Array<string | undefined>,
): boolean {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	return fields.some((field) => (field ?? "").toLowerCase().includes(needle));
}

function matchesProject(
	projectId: string | undefined,
	filter: string,
): boolean {
	return !filter || projectId === filter;
}

function matchesTag(tags: string[], filter: string): boolean {
	return !filter || tags.includes(filter);
}

export function isOverdue(dueDate: string, today: string): boolean {
	return dueDate < today;
}

export function isTaskOverdue(task: Task, today: string): boolean {
	return task.dueDate !== undefined && isOverdue(task.dueDate, today);
}

const TASK_STATUS_RANK: Record<TaskStatus, number> = {
	todo: 0,
	in_progress: 1,
	done: 2,
};

export function compareTasks(a: Task, b: Task): number {
	const rank = TASK_STATUS_RANK[a.status] - TASK_STATUS_RANK[b.status];
	if (rank !== 0) return rank;
	if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
	if (a.dueDate) return -1;
	if (b.dueDate) return 1;
	return b.createdAt.localeCompare(a.createdAt);
}

export function filterTasks(state: AppData, filters: TaskFilters): Task[] {
	return state.tasks
		.filter(
			(task) =>
				matchesQuery(filters.query, [
					task.title,
					task.description,
					task.notes,
				]) &&
				matchesProject(task.projectId, filters.projectId) &&
				matchesTag(task.tags, filters.tag) &&
				(filters.status === "all" || task.status === filters.status),
		)
		.toSorted(compareTasks);
}

export function filterTemplates(
	state: AppData,
	filters: TemplateFilters,
): ChecklistTemplate[] {
	return state.templates
		.filter(
			(template) =>
				matchesQuery(filters.query, [template.name, template.description]) &&
				matchesProject(template.projectId, filters.projectId) &&
				matchesTag(template.tags, filters.tag),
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
				matchesProject(run.projectId, filters.projectId) &&
				matchesTag(run.tags, filters.tag) &&
				(filters.status === "all" || status === filters.status)
			);
		})
		.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function allTags(state: AppData): string[] {
	const tags = new Set<string>();
	for (const template of state.templates)
		for (const tag of template.tags) tags.add(tag);
	for (const task of state.tasks) for (const tag of task.tags) tags.add(tag);
	for (const run of state.runs) for (const tag of run.tags) tags.add(tag);
	return [...tags].toSorted((a, b) => a.localeCompare(b));
}
