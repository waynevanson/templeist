import type {
	AppData,
	Checklist,
	ChecklistItem,
	ChecklistRun,
	ChecklistTemplate,
	Project,
	Task,
	TemplateItem,
} from "../domain/types";

export const NOW = "2026-12-27T10:00:00.000Z";
export const NOW_DATE = new Date(2026, 11, 27, 10, 0, 0, 0);

export function seqIds(prefix = "id"): () => string {
	let n = 0;
	return () => `${prefix}-${++n}`;
}

export function makeTemplateItem(
	overrides: Partial<TemplateItem> = {},
): TemplateItem {
	return {
		id: "item-1",
		title: "Item",
		description: "",
		dependsOn: [],
		...overrides,
	};
}

export function makeTemplate(
	overrides: Partial<ChecklistTemplate> = {},
): ChecklistTemplate {
	return {
		id: "tpl-1",
		name: "Release",
		description: "Release checklist",
		items: [
			{ id: "item-1", title: "First", description: "", dependsOn: [] },
			{ id: "item-2", title: "Second", description: "", dependsOn: [] },
			{ id: "item-3", title: "Third", description: "", dependsOn: [] },
		],
		createdAt: NOW,
		updatedAt: NOW,
		...overrides,
	};
}

export function makeDagTemplate(
	overrides: Partial<ChecklistTemplate> = {},
): ChecklistTemplate {
	return makeTemplate({
		id: "tpl-dag",
		name: "DAG",
		items: [
			{ id: "d-1", title: "Root", description: "", dependsOn: [] },
			{ id: "d-2", title: "Child A", description: "", dependsOn: ["d-1"] },
			{ id: "d-3", title: "Child B", description: "", dependsOn: ["d-1"] },
			{ id: "d-4", title: "Join", description: "", dependsOn: ["d-2", "d-3"] },
		],
		...overrides,
	});
}

export function makeChecklistItem(
	overrides: Partial<ChecklistItem> = {},
): ChecklistItem {
	return {
		id: "item-1",
		title: "Item",
		description: "",
		dependsOn: [],
		status: "todo",
		notes: "",
		...overrides,
	};
}

export function makeChecklist(overrides: Partial<Checklist> = {}): Checklist {
	return {
		templateId: "tpl-1",
		templateName: "Release",
		frozen: false,
		items: [
			makeChecklistItem({ id: "item-1", title: "First" }),
			makeChecklistItem({ id: "item-2", title: "Second" }),
			makeChecklistItem({ id: "item-3", title: "Third" }),
		],
		...overrides,
	};
}

export function makeProject(overrides: Partial<Project> = {}): Project {
	return { id: "proj-1", name: "Home", createdAt: NOW, ...overrides };
}

export function makeTask(overrides: Partial<Task> = {}): Task {
	return {
		id: "task-1",
		title: "A task",
		description: "",
		status: "todo",
		tags: [],
		notes: "",
		createdAt: NOW,
		updatedAt: NOW,
		...overrides,
	};
}

export function makeRun(overrides: Partial<ChecklistRun> = {}): ChecklistRun {
	return {
		id: "run-1",
		name: "Release run",
		tags: [],
		checklist: makeChecklist(),
		createdAt: NOW,
		...overrides,
	};
}

export function makeState(overrides: Partial<AppData> = {}): AppData {
	return {
		projects: [],
		templates: [],
		tasks: [],
		runs: [],
		preferences: { theme: "system" },
		...overrides,
	};
}
