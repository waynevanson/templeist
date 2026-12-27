import * as v from "valibot";
import { err, ok, type Result } from "./result";
import { validateTask } from "./tasks";
import type { AppData, TaskStatus } from "./types";

const taskStatusSchema = v.pipe(
	v.picklist(["todo", "in_progress", "done", "skipped"]),
	v.transform(
		(status): TaskStatus =>
			status === "skipped"
				? "done"
				: status === "in_progress"
					? "todo"
					: status,
	),
);

const taskSchema = v.object({
	id: v.string(),
	title: v.string(),
	notes: v.string(),
	status: taskStatusSchema,
	dependsOn: v.optional(v.array(v.string()), []),
	completedAt: v.optional(v.string()),
	createdAt: v.string(),
	updatedAt: v.string(),
});

const preferencesSchema = v.object({
	theme: v.picklist(["light", "dark", "system"]),
	graphView: v.optional(v.boolean(), false),
});

const appDataEntries = {
	tasks: v.array(taskSchema),
	preferences: preferencesSchema,
};

export const appDataSchema = v.object(appDataEntries);
export const persistedStateSchema = v.object({
	schemaVersion: v.literal(1),
	savedAt: v.string(),
	...appDataEntries,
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
		tasks: parsed.output.tasks,
		preferences: parsed.output.preferences,
	});
}

export function validateAppData(data: AppData): Result<AppData> {
	for (const task of data.tasks) {
		const result = validateTask(data, task);
		if (!result.ok) return err(result.error);
	}
	return ok(data);
}
