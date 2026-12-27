import { syncChecklistFromTemplate, validateTemplate } from "./checklists";
import { err, ok, type Result } from "./result";
import type {
	AppData,
	ChecklistTemplate,
	RecurrenceRule,
	Stage,
	TemplateItem,
} from "./types";

export function createEmptyTemplate(
	now: string,
	nextId: () => string,
): ChecklistTemplate {
	const stageId = nextId();
	const itemId = nextId();
	return {
		id: nextId(),
		name: "",
		description: "",
		tags: [],
		sequenceMode: "stages",
		stages: [{ id: stageId, name: "Stage 1" }],
		items: [{ id: itemId, title: "", description: "", dependsOn: [], stageId }],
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

export function moveStage(
	template: ChecklistTemplate,
	stageId: string,
	delta: -1 | 1,
): ChecklistTemplate {
	const index = template.stages.findIndex((stage) => stage.id === stageId);
	if (index < 0) return template;
	const target = index + delta;
	if (target < 0 || target >= template.stages.length) return template;
	const stages = [...template.stages];
	const [stage] = stages.splice(index, 1);
	stages.splice(target, 0, stage!);
	return { ...template, stages };
}

export function moveTemplateItem(
	template: ChecklistTemplate,
	itemId: string,
	targetStageId: string | undefined,
	targetIndex: number,
): ChecklistTemplate {
	const item = template.items.find((candidate) => candidate.id === itemId);
	if (!item) return template;

	if (template.sequenceMode === "stages") {
		if (targetStageId === undefined) return template;
		if (!template.stages.some((stage) => stage.id === targetStageId))
			return template;
		const remaining = template.items.filter(
			(candidate) => candidate.id !== itemId,
		);
		const targetItems = remaining.filter(
			(candidate) => candidate.stageId === targetStageId,
		);
		const index = Math.max(0, Math.min(targetIndex, targetItems.length));
		const moved: TemplateItem = { ...item, stageId: targetStageId };
		const ordered: TemplateItem[] = [];
		for (const stage of template.stages) {
			const inStage = remaining.filter(
				(candidate) => candidate.stageId === stage.id,
			);
			if (stage.id === targetStageId) inStage.splice(index, 0, moved);
			ordered.push(...inStage);
		}
		return { ...template, items: ordered };
	}

	const remaining = template.items.filter(
		(candidate) => candidate.id !== itemId,
	);
	const index = Math.max(0, Math.min(targetIndex, remaining.length));
	remaining.splice(index, 0, item);
	return { ...template, items: remaining };
}

export function addStage(
	template: ChecklistTemplate,
	stage: Stage,
): ChecklistTemplate {
	return { ...template, stages: [...template.stages, stage] };
}

export function removeStage(
	template: ChecklistTemplate,
	stageId: string,
): ChecklistTemplate {
	const stages = template.stages.filter((stage) => stage.id !== stageId);
	const items = template.items.filter((item) => item.stageId !== stageId);
	return { ...template, stages, items };
}

export function addTemplateItem(
	template: ChecklistTemplate,
	item: TemplateItem,
	stageId: string | undefined,
): ChecklistTemplate {
	const nextItem: TemplateItem = { ...item, dependsOn: [] };
	if (stageId !== undefined) nextItem.stageId = stageId;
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

export function renameStage(
	template: ChecklistTemplate,
	stageId: string,
	name: string,
): ChecklistTemplate {
	return {
		...template,
		stages: template.stages.map((stage) =>
			stage.id === stageId ? { ...stage, name } : stage,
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

export function setTemplateSequenceMode(
	template: ChecklistTemplate,
	sequenceMode: ChecklistTemplate["sequenceMode"],
	nextId: () => string,
): ChecklistTemplate {
	if (sequenceMode === "stages") {
		const stages =
			template.stages.length > 0
				? template.stages.map((stage) => ({ ...stage }))
				: [{ id: nextId(), name: "Stage 1" }];
		const firstStageId = stages[0]!.id;
		const items = template.items.map((item) => {
			const next: TemplateItem = { ...item, dependsOn: [] };
			next.stageId = next.stageId ?? firstStageId;
			return next;
		});
		return { ...template, sequenceMode, stages, items };
	}
	const items = template.items.map((item) => {
		const next: TemplateItem = { ...item, dependsOn: [] };
		delete next.stageId;
		return next;
	});
	return { ...template, sequenceMode, stages: [], items };
}

export function withEstimate(
	item: TemplateItem,
	estimateMinutes: number | undefined,
): TemplateItem {
	const next: TemplateItem = { ...item };
	if (estimateMinutes === undefined) delete next.estimateMinutes;
	else next.estimateMinutes = estimateMinutes;
	return next;
}

export function setTemplateRecurrence(
	template: ChecklistTemplate,
	recurrence: RecurrenceRule | undefined,
): ChecklistTemplate {
	const next: ChecklistTemplate = { ...template };
	if (recurrence === undefined) delete next.recurrence;
	else next.recurrence = recurrence;
	return next;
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
