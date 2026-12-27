import * as v from "valibot";
import { validateTemplate } from "./checklists";
import { err, ok, type Result } from "./result";
import { validateTask } from "./tasks";
import type { AppData } from "./types";

const stageSchema = v.object({
	id: v.string(),
	name: v.string(),
});

const templateItemSchema = v.object({
	id: v.string(),
	title: v.string(),
	description: v.string(),
	estimateMinutes: v.optional(v.number()),
	stageId: v.optional(v.string()),
	dependsOn: v.array(v.string()),
});

const recurrenceSchema = v.object({
	frequency: v.picklist(["daily", "weekly", "monthly"]),
	startDate: v.string(),
	timeOfDay: v.string(),
});

export const templateSchema = v.object({
	id: v.string(),
	name: v.string(),
	description: v.string(),
	projectId: v.optional(v.string()),
	tags: v.array(v.string()),
	sequenceMode: v.picklist(["stages", "queue", "dag"]),
	stages: v.array(stageSchema),
	items: v.array(templateItemSchema),
	recurrence: v.optional(recurrenceSchema),
	lastScheduledOccurrence: v.optional(v.string()),
	createdAt: v.string(),
	updatedAt: v.string(),
});

export const checklistItemSchema = v.object({
	id: v.string(),
	title: v.string(),
	description: v.string(),
	estimateMinutes: v.optional(v.number()),
	stageId: v.optional(v.string()),
	dependsOn: v.array(v.string()),
	status: v.picklist(["todo", "in_progress", "done", "skipped"]),
	notes: v.string(),
	startedAt: v.optional(v.string()),
	completedAt: v.optional(v.string()),
});

export const checklistSchema = v.object({
	templateId: v.string(),
	templateName: v.string(),
	frozen: v.boolean(),
	sequenceMode: v.picklist(["stages", "queue", "dag"]),
	stages: v.array(stageSchema),
	items: v.array(checklistItemSchema),
});

const projectSchema = v.object({
	id: v.string(),
	name: v.string(),
	createdAt: v.string(),
});

const taskSchema = v.object({
	id: v.string(),
	title: v.string(),
	description: v.string(),
	status: v.picklist(["todo", "in_progress", "done"]),
	projectId: v.optional(v.string()),
	tags: v.array(v.string()),
	dueDate: v.optional(v.string()),
	estimateMinutes: v.optional(v.number()),
	notes: v.string(),
	checklist: v.optional(checklistSchema),
	createdAt: v.string(),
	updatedAt: v.string(),
	completedAt: v.optional(v.string()),
});

const runSchema = v.object({
	id: v.string(),
	name: v.string(),
	projectId: v.optional(v.string()),
	tags: v.array(v.string()),
	dueDate: v.optional(v.string()),
	checklist: checklistSchema,
	scheduledFor: v.optional(v.string()),
	createdAt: v.string(),
});

const preferencesSchema = v.object({
	theme: v.picklist(["light", "dark", "system"]),
});

const appDataEntries = {
	projects: v.array(projectSchema),
	templates: v.array(templateSchema),
	tasks: v.array(taskSchema),
	runs: v.array(runSchema),
	preferences: preferencesSchema,
};

export const appDataSchema = v.object(appDataEntries);
export const persistedStateSchema = v.object({
	schemaVersion: v.literal(1),
	savedAt: v.string(),
	...appDataEntries,
});
export const templateFileSchema = v.object({
	kind: v.literal("templeist.template"),
	schemaVersion: v.literal(1),
	template: templateSchema,
});
export const workspaceFileSchema = v.object({
	kind: v.literal("templeist.workspace"),
	schemaVersion: v.literal(1),
	exportedAt: v.string(),
	data: appDataSchema,
});

export function parseAppData(value: unknown): Result<AppData> {
	const parsed = v.safeParse(appDataSchema, value);
	if (!parsed.success) return err(`Invalid data: ${parsed.issues[0]!.message}`);
	return ok(parsed.output);
}

export function parsePersistedStateObject(value: unknown): Result<AppData> {
	const parsed = v.safeParse(persistedStateSchema, value);
	if (!parsed.success)
		return err(`Invalid saved data: ${parsed.issues[0]!.message}`);
	return ok({
		projects: parsed.output.projects,
		templates: parsed.output.templates,
		tasks: parsed.output.tasks,
		runs: parsed.output.runs,
		preferences: parsed.output.preferences,
	});
}

export function validateAppData(data: AppData): Result<AppData> {
	for (const template of data.templates) {
		const result = validateTemplate(template);
		if (!result.ok) return err(result.error);
	}
	for (const task of data.tasks) {
		const result = validateTask(task);
		if (!result.ok) return err(result.error);
	}
	return ok(data);
}
