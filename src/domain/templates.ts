import { syncChecklistFromTemplate, validateTemplate } from "./checklists";
import { err, ok, type Result } from "./result";
import type { AppData, ChecklistTemplate, TemplateItem } from "./types";

export function createEmptyTemplate(
	now: string,
	nextId: () => string,
): ChecklistTemplate {
	const itemId = nextId();
	return {
		id: nextId(),
		name: "",
		description: "",
		items: [{ id: itemId, title: "", description: "", dependsOn: [] }],
		createdAt: now,
		updatedAt: now,
	};
}

export function addTemplate(
	state: AppData,
	template: ChecklistTemplate,
): Result<AppData> {
	if (state.templates.some((candidate) => candidate.id === template.id)) {
		return err("A template with this id already exists.");
	}
	const validated = validateTemplate(template);
	if (!validated.ok) return validated;
	return ok({ ...state, templates: [...state.templates, template] });
}

export function updateTemplate(
	state: AppData,
	template: ChecklistTemplate,
	now: string,
): Result<AppData> {
	const index = state.templates.findIndex(
		(candidate) => candidate.id === template.id,
	);
	if (index < 0) return err("Template not found.");
	const updated: ChecklistTemplate = { ...template, updatedAt: now };
	const validated = validateTemplate(updated);
	if (!validated.ok) return validated;

	const templates = [...state.templates];
	templates[index] = updated;
	const runs = state.runs.map((run) => ({
		...run,
		checklist: syncChecklistFromTemplate(run.checklist, updated),
	}));
	const tasks = state.tasks.map((task) =>
		task.checklist
			? {
					...task,
					checklist: syncChecklistFromTemplate(task.checklist, updated),
				}
			: task,
	);
	return ok({ ...state, templates, runs, tasks });
}

export function deleteTemplate(state: AppData, templateId: string): AppData {
	const index = state.templates.findIndex(
		(template) => template.id === templateId,
	);
	if (index < 0) return state;
	const templates = state.templates.filter(
		(template) => template.id !== templateId,
	);
	const runs = state.runs.map((run) =>
		run.checklist.templateId === templateId
			? { ...run, checklist: { ...run.checklist, frozen: true } }
			: run,
	);
	const tasks = state.tasks.map((task) =>
		task.checklist && task.checklist.templateId === templateId
			? { ...task, checklist: { ...task.checklist, frozen: true } }
			: task,
	);
	return { ...state, templates, runs, tasks };
}

export function moveTemplateItem(
	template: ChecklistTemplate,
	itemId: string,
	targetIndex: number,
): ChecklistTemplate {
	const item = template.items.find((candidate) => candidate.id === itemId);
	if (!item) return template;
	const remaining = template.items.filter(
		(candidate) => candidate.id !== itemId,
	);
	const index = Math.max(0, Math.min(targetIndex, remaining.length));
	remaining.splice(index, 0, item);
	return { ...template, items: remaining };
}

export function addTemplateItem(
	template: ChecklistTemplate,
	item: TemplateItem,
): ChecklistTemplate {
	const nextItem: TemplateItem = { ...item, dependsOn: [] };
	return { ...template, items: [...template.items, nextItem] };
}

export function removeTemplateItem(
	template: ChecklistTemplate,
	itemId: string,
): ChecklistTemplate {
	return {
		...template,
		items: template.items
			.filter((item) => item.id !== itemId)
			.map((item) =>
				item.dependsOn.includes(itemId)
					? {
							...item,
							dependsOn: item.dependsOn.filter((dep) => dep !== itemId),
						}
					: item,
			),
	};
}

export function replaceTemplateItem(
	template: ChecklistTemplate,
	updated: TemplateItem,
): ChecklistTemplate {
	return {
		...template,
		items: template.items.map((item) =>
			item.id === updated.id
				? { ...updated, dependsOn: [...updated.dependsOn] }
				: item,
		),
	};
}

export function setTemplateProject(
	template: ChecklistTemplate,
	projectId: string,
): ChecklistTemplate {
	const next: ChecklistTemplate = { ...template };
	if (projectId === "") delete next.projectId;
	else next.projectId = projectId;
	return next;
}
