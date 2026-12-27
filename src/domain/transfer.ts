import * as v from "valibot";
import { validateTemplate } from "./checklists";
import { err, ok, type Result } from "./result";
import {
	templateFileSchema,
	validateAppData,
	workspaceFileSchema,
} from "./schema";
import type { AppData, ChecklistTemplate, TemplateItem } from "./types";

export function serializeWorkspace(state: AppData, now: string): string {
	return JSON.stringify(
		{
			kind: "templeist.workspace",
			schemaVersion: 1,
			exportedAt: now,
			data: state,
		},
		null,
		2,
	);
}

export function serializeTemplate(template: ChecklistTemplate): string {
	return JSON.stringify(
		{
			kind: "templeist.template",
			schemaVersion: 1,
			template,
		},
		null,
		2,
	);
}

function parseJson(raw: string): Result<unknown> {
	try {
		return ok(JSON.parse(raw) as unknown);
	} catch {
		return err("This file is not valid JSON.");
	}
}

export function parseWorkspaceJson(raw: string): Result<AppData> {
	const json = parseJson(raw);
	if (!json.ok) return json;
	const parsed = v.safeParse(workspaceFileSchema, json.value);
	if (!parsed.success)
		return err(`Invalid workspace file: ${parsed.issues[0]!.message}`);
	const validated = validateAppData(parsed.output.data);
	if (!validated.ok) return validated;
	return ok(parsed.output.data);
}

export interface TemplateImportContext {
	now: string;
	nextId: () => string;
	projectIds: Set<string>;
}

export function parseTemplateJson(
	raw: string,
	context: TemplateImportContext,
): Result<ChecklistTemplate> {
	const json = parseJson(raw);
	if (!json.ok) return json;
	const parsed = v.safeParse(templateFileSchema, json.value);
	if (!parsed.success)
		return err(`Invalid template file: ${parsed.issues[0]!.message}`);
	const source = parsed.output.template;
	const validated = validateTemplate(source);
	if (!validated.ok) return validated;

	const itemIdMap = new Map<string, string>();
	for (const item of source.items) itemIdMap.set(item.id, context.nextId());
	const items = source.items.map(
		(item): TemplateItem => ({
			id: itemIdMap.get(item.id)!,
			title: item.title,
			description: item.description,
			dependsOn: item.dependsOn.map((dep) => itemIdMap.get(dep)!),
		}),
	);

	const result: ChecklistTemplate = {
		id: context.nextId(),
		name: source.name,
		description: source.description,
		items,
		createdAt: context.now,
		updatedAt: context.now,
	};
	if (
		source.projectId !== undefined &&
		context.projectIds.has(source.projectId)
	) {
		result.projectId = source.projectId;
	}
	return ok(result);
}
