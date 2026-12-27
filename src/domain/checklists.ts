import { err, ok, type Result } from "./result";
import type {
	Checklist,
	ChecklistItem,
	ChecklistTemplate,
	ItemStatus,
	RunStatus,
	TemplateItem,
} from "./types";
import { isNonEmptyString } from "./validation";

export type Availability = "ready" | "locked";
export type ItemAction = {
	type: "start" | "pause" | "complete" | "skip";
	itemId: string;
};

export function isTerminalStatus(status: ItemStatus): boolean {
	return status === "done" || status === "skipped";
}

function itemFromTemplate(item: TemplateItem): ChecklistItem {
	return {
		id: item.id,
		title: item.title,
		description: item.description,
		dependsOn: [...item.dependsOn],
		status: "todo",
		notes: "",
	};
}

export function instantiateChecklist(template: ChecklistTemplate): Checklist {
	return {
		templateId: template.id,
		templateName: template.name,
		frozen: false,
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
	}
	for (const item of template.items) {
		for (const dep of item.dependsOn) {
			if (!itemIds.has(dep)) return err("Dependency refers to a missing item.");
			if (dep === item.id) return err("An item cannot depend on itself.");
		}
	}
	if (hasDependencyCycle(template.items)) {
		return err("Dependencies must not form a cycle.");
	}
	return ok(template);
}

export function deriveAvailability(
	checklist: Checklist,
): Record<string, Availability> {
	const availability: Record<string, Availability> = {};
	const byId = new Map(checklist.items.map((item) => [item.id, item]));
	for (const item of checklist.items) {
		if (item.status !== "todo") {
			availability[item.id] = "locked";
			continue;
		}
		availability[item.id] = item.dependsOn.every((id) =>
			isTerminalStatus(byId.get(id)!.status),
		)
			? "ready"
			: "locked";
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
