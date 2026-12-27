import * as v from "valibot";
import { err, ok, type Result } from "./result";
import { validateAppData, workspaceFileSchema } from "./schema";
import type { AppData } from "./types";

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

export function parseWorkspaceJson(raw: string): Result<AppData> {
	let parsedJson: unknown;
	try {
		parsedJson = JSON.parse(raw) as unknown;
	} catch {
		return err("This file is not valid JSON.");
	}
	const parsed = v.safeParse(workspaceFileSchema, parsedJson);
	if (!parsed.success) {
		return err(`Invalid workspace file: ${parsed.issues[0]!.message}`);
	}
	const validated = validateAppData(parsed.output.data);
	if (!validated.ok) return validated;
	return ok(parsed.output.data);
}
