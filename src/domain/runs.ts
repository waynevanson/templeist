import {
	applyChecklistItemAction,
	type ItemAction,
	instantiateChecklist,
} from "./checklists";
import { err, ok, type Result } from "./result";
import { parseTags } from "./tags";
import type { AppData, ChecklistRun, MutationContext } from "./types";
import { isIsoDate, isNonEmptyString } from "./validation";

export interface RunMetaInput {
	name: string;
	projectId?: string;
	tags: string[];
	dueDate?: string;
}

export function startRun(
	state: AppData,
	templateId: string,
	context: MutationContext,
): Result<AppData> {
	const template = state.templates.find(
		(candidate) => candidate.id === templateId,
	);
	if (!template) return err("Template not found.");
	const run: ChecklistRun = {
		id: context.nextId(),
		name: template.name,
		tags: [...template.tags],
		checklist: instantiateChecklist(template),
		createdAt: context.now,
	};
	if (template.projectId !== undefined) run.projectId = template.projectId;
	return ok({ ...state, runs: [...state.runs, run] });
}

export function updateRunMeta(
	state: AppData,
	runId: string,
	input: RunMetaInput,
): Result<AppData> {
	if (!isNonEmptyString(input.name)) return err("Run name is required.");
	if (input.dueDate !== undefined && !isIsoDate(input.dueDate)) {
		return err("Due date is invalid.");
	}
	const index = state.runs.findIndex((run) => run.id === runId);
	if (index < 0) return err("Run not found.");
	const next: ChecklistRun = {
		...state.runs[index]!,
		name: input.name.trim(),
		tags: parseTags(input.tags),
	};
	if (input.projectId !== undefined) next.projectId = input.projectId;
	else delete next.projectId;
	if (input.dueDate !== undefined) next.dueDate = input.dueDate;
	else delete next.dueDate;
	const runs = [...state.runs];
	runs[index] = next;
	return ok({ ...state, runs });
}

export function deleteRun(state: AppData, runId: string): AppData {
	if (!state.runs.some((run) => run.id === runId)) return state;
	return { ...state, runs: state.runs.filter((run) => run.id !== runId) };
}

export function applyRunChecklistAction(
	state: AppData,
	runId: string,
	action: ItemAction,
	now: string,
): Result<AppData> {
	const index = state.runs.findIndex((run) => run.id === runId);
	if (index < 0) return err("Run not found.");
	const run = state.runs[index]!;
	const result = applyChecklistItemAction(run.checklist, action, now);
	if (!result.ok) return result;
	const runs = [...state.runs];
	runs[index] = { ...run, checklist: result.value };
	return ok({ ...state, runs });
}
