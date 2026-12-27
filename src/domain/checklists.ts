import { err, ok, type Result } from "./result";
import type {
	Checklist,
	ChecklistItem,
	ChecklistTemplate,
	ItemStatus,
	RunStatus,
	Stage,
	TemplateItem,
} from "./types";
import {
	isIsoDate,
	isNonEmptyString,
	isPositiveInt,
	isTimeOfDay,
} from "./validation";

export type Availability = "ready" | "locked";
export type ItemAction = {
	type: "start" | "pause" | "complete" | "skip";
	itemId: string;
};

export function isTerminalStatus(status: ItemStatus): boolean {
	return status === "done" || status === "skipped";
}

export function cloneStages(stages: Stage[]): Stage[] {
	return stages.map((stage) => ({ ...stage }));
}

function itemFromTemplate(item: TemplateItem): ChecklistItem {
	const result: ChecklistItem = {
		id: item.id,
		title: item.title,
		description: item.description,
		dependsOn: [...item.dependsOn],
		status: "todo",
		notes: "",
	};
	if (item.estimateMinutes !== undefined)
		result.estimateMinutes = item.estimateMinutes;
	if (item.stageId !== undefined) result.stageId = item.stageId;
	return result;
}

export function instantiateChecklist(template: ChecklistTemplate): Checklist {
	return {
		templateId: template.id,
		templateName: template.name,
		frozen: false,
		sequenceMode: template.sequenceMode,
		stages: cloneStages(template.stages),
		items: template.items.map(itemFromTemplate),
	};
}

export function syncChecklistFromTemplate(
	checklist: Checklist,
	template: ChecklistTemplate,
): Checklist {
	if (checklist.frozen || checklist.templateId !== template.id)
		return checklist;
	const previousNotes = new Map(
		checklist.items.map((item) => [item.id, item.notes]),
	);
	return {
		...checklist,
		templateName: template.name,
		sequenceMode: template.sequenceMode,
		stages: cloneStages(template.stages),
		items: template.items.map((item) => {
			const next = itemFromTemplate(item);
			next.notes = previousNotes.get(item.id) ?? "";
			return next;
		}),
	};
}

function hasDependencyCycle(items: TemplateItem[]): boolean {
	const remaining = new Map(
		items.map((item) => [item.id, item.dependsOn.length]),
	);
	const dependents = new Map<string, string[]>();
	for (const item of items) {
		for (const dep of item.dependsOn) {
			const list = dependents.get(dep) ?? [];
			list.push(item.id);
			dependents.set(dep, list);
		}
	}
	const queue = items
		.filter((item) => item.dependsOn.length === 0)
		.map((item) => item.id);
	let visited = 0;
	while (queue.length > 0) {
		const id = queue.shift()!;
		visited += 1;
		for (const dependent of dependents.get(id) ?? []) {
			const count = remaining.get(dependent)! - 1;
			remaining.set(dependent, count);
			if (count === 0) queue.push(dependent);
		}
	}
	return visited !== items.length;
}

export function validateTemplate(
	template: ChecklistTemplate,
): Result<ChecklistTemplate> {
	if (!isNonEmptyString(template.name))
		return err("Template name is required.");
	if (template.items.length === 0) return err("Add at least one item.");

	const itemIds = new Set<string>();
	for (const item of template.items) {
		if (!isNonEmptyString(item.title)) return err("Every item needs a title.");
		if (itemIds.has(item.id)) return err("Item ids must be unique.");
		itemIds.add(item.id);
		if (
			item.estimateMinutes !== undefined &&
			!isPositiveInt(item.estimateMinutes)
		) {
			return err("Estimate must be a positive whole number.");
		}
	}

	if (template.sequenceMode === "stages") {
		if (template.stages.length === 0) return err("Add at least one stage.");
		const stageIds = new Set<string>();
		for (const stage of template.stages) {
			if (!isNonEmptyString(stage.name))
				return err("Every stage needs a name.");
			if (stageIds.has(stage.id)) return err("Stage ids must be unique.");
			stageIds.add(stage.id);
		}
		for (const item of template.items) {
			if (item.stageId === undefined)
				return err("Every item must belong to a stage.");
			if (!stageIds.has(item.stageId))
				return err("Item refers to a missing stage.");
			if (item.dependsOn.length > 0)
				return err("Dependencies are only allowed in DAG mode.");
		}
	} else {
		if (template.stages.length > 0)
			return err("Stages are only allowed in stages mode.");
		for (const item of template.items) {
			if (item.stageId !== undefined)
				return err("Stage assignment is only allowed in stages mode.");
			if (template.sequenceMode === "queue") {
				if (item.dependsOn.length > 0)
					return err("Dependencies are only allowed in DAG mode.");
			} else {
				for (const dep of item.dependsOn) {
					if (!itemIds.has(dep))
						return err("Dependency refers to a missing item.");
					if (dep === item.id) return err("An item cannot depend on itself.");
				}
			}
		}
		if (template.sequenceMode === "dag" && hasDependencyCycle(template.items)) {
			return err("Dependencies must not form a cycle.");
		}
	}

	if (template.recurrence) {
		if (!isIsoDate(template.recurrence.startDate))
			return err("Schedule start date is invalid.");
		if (!isTimeOfDay(template.recurrence.timeOfDay))
			return err("Schedule time is invalid.");
	}

	return ok(template);
}

export function deriveAvailability(
	checklist: Checklist,
): Record<string, Availability> {
	const availability: Record<string, Availability> = {};
	for (const item of checklist.items) availability[item.id] = "locked";

	if (checklist.sequenceMode === "stages") {
		for (const stage of checklist.stages) {
			const stageItems = checklist.items.filter(
				(item) => item.stageId === stage.id,
			);
			if (stageItems.every((item) => isTerminalStatus(item.status))) continue;
			for (const item of stageItems) {
				if (item.status === "todo") availability[item.id] = "ready";
			}
			break;
		}
	} else if (checklist.sequenceMode === "queue") {
		const next = checklist.items.find((item) => !isTerminalStatus(item.status));
		if (next && next.status === "todo") availability[next.id] = "ready";
	} else {
		const byId = new Map(checklist.items.map((item) => [item.id, item]));
		for (const item of checklist.items) {
			if (item.status !== "todo") continue;
			if (
				item.dependsOn.every((id) => isTerminalStatus(byId.get(id)!.status))
			) {
				availability[item.id] = "ready";
			}
		}
	}

	return availability;
}

export function checklistProgress(checklist: Checklist): {
	total: number;
	resolved: number;
} {
	return {
		total: checklist.items.length,
		resolved: checklist.items.filter((item) => isTerminalStatus(item.status))
			.length,
	};
}

export function runStatus(checklist: Checklist): RunStatus {
	return checklist.items.every((item) => isTerminalStatus(item.status))
		? "completed"
		: "active";
}

export function applyChecklistItemAction(
	checklist: Checklist,
	action: ItemAction,
	now: string,
): Result<Checklist> {
	const item = checklist.items.find(
		(candidate) => candidate.id === action.itemId,
	);
	if (!item) return err("Item not found.");

	const availability = deriveAvailability(checklist);
	const ready = availability[item.id] === "ready";
	let nextItem: ChecklistItem = item;
	let freeze = false;

	switch (action.type) {
		case "start": {
			if (item.status !== "todo") return err("Only todo items can be started.");
			if (!ready) return err("Item is locked.");
			nextItem = { ...item, status: "in_progress", startedAt: now };
			freeze = true;
			break;
		}
		case "pause": {
			if (item.status !== "in_progress")
				return err("Only in-progress items can be paused.");
			nextItem = { ...item, status: "todo" };
			delete nextItem.startedAt;
			break;
		}
		case "complete": {
			if (item.status === "todo" && !ready) return err("Item is locked.");
			if (item.status !== "todo" && item.status !== "in_progress") {
				return err("Item is already resolved.");
			}
			nextItem = { ...item, status: "done", completedAt: now };
			delete nextItem.startedAt;
			freeze = true;
			break;
		}
		case "skip": {
			if (item.status === "todo" && !ready) return err("Item is locked.");
			if (item.status !== "todo" && item.status !== "in_progress") {
				return err("Item is already resolved.");
			}
			nextItem = { ...item, status: "skipped", completedAt: now };
			delete nextItem.startedAt;
			freeze = true;
			break;
		}
	}

	return ok({
		...checklist,
		frozen: freeze ? true : checklist.frozen,
		items: checklist.items.map((candidate) =>
			candidate.id === item.id ? nextItem : candidate,
		),
	});
}
