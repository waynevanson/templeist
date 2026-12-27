import { describe, expect, test } from "vitest";
import {
	makeChecklist,
	makeDagTemplate,
	makeProject,
	makeRun,
	makeState,
	makeTask,
	makeTemplate,
	makeTemplateItem,
	NOW,
	seqIds,
} from "../test/fixtures";
import {
	parseAppData,
	parsePersistedStateObject,
	validateAppData,
} from "./schema";
import {
	parseTemplateJson,
	parseWorkspaceJson,
	serializeTemplate,
	serializeWorkspace,
} from "./transfer";
import type { AppData, ChecklistTemplate } from "./types";

function richState(): AppData {
	const template = makeTemplate({
		projectId: "p1",
		tags: ["release", "eng"],
		items: [
			{
				id: "item-1",
				title: "First",
				description: "D",
				estimateMinutes: 15,
				dependsOn: [],
				stageId: "stage-1",
			},
			{
				id: "item-2",
				title: "Second",
				description: "",
				dependsOn: [],
				stageId: "stage-1",
			},
			{
				id: "item-3",
				title: "Third",
				description: "",
				dependsOn: [],
				stageId: "stage-2",
			},
		],
		recurrence: {
			frequency: "weekly",
			startDate: "2026-01-05",
			timeOfDay: "09:00",
		},
		lastScheduledOccurrence: "2026-01-05T09:00",
	});
	const baseChecklist = makeChecklist({
		items: makeChecklist().items.map((item, index) => ({
			...item,
			...(index === 0 ? { estimateMinutes: 10, startedAt: NOW } : {}),
			...(index === 1 ? { completedAt: NOW, notes: "done" } : {}),
		})),
	});
	return makeState({
		projects: [makeProject({ id: "p1" })],
		templates: [template],
		tasks: [
			makeTask({
				id: "task-1",
				projectId: "p1",
				tags: ["work"],
				dueDate: "2026-12-31",
				estimateMinutes: 30,
				notes: "Some notes",
				checklist: baseChecklist,
				completedAt: NOW,
			}),
		],
		runs: [
			makeRun({
				id: "run-1",
				projectId: "p1",
				tags: ["release"],
				dueDate: "2026-12-30",
				scheduledFor: NOW,
				checklist: baseChecklist,
			}),
		],
		preferences: { theme: "dark" },
	});
}

describe("schema parsing", () => {
	test("parses valid app data", () => {
		const state = richState();
		expect(parseAppData(state)).toEqual({ ok: true, value: state });
	});

	test("reports invalid app data", () => {
		const result = parseAppData({ projects: "nope" });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toMatch(/^Invalid data: /);
	});

	test("parses persisted state objects", () => {
		const state = richState();
		const parsed = parsePersistedStateObject({
			schemaVersion: 1,
			savedAt: NOW,
			...state,
		});
		expect(parsed).toEqual({ ok: true, value: state });
		const invalid = parsePersistedStateObject({ schemaVersion: 2 });
		expect(invalid.ok).toBe(false);
		if (!invalid.ok) expect(invalid.error).toMatch(/^Invalid saved data: /);
	});

	test("validateAppData checks templates and tasks", () => {
		const state = richState();
		expect(validateAppData(state)).toEqual({ ok: true, value: state });
		expect(
			validateAppData({ ...state, templates: [makeTemplate({ name: "" })] }),
		).toEqual({
			ok: false,
			error: "Template name is required.",
		});
		expect(
			validateAppData({ ...state, tasks: [makeTask({ title: "" })] }),
		).toEqual({
			ok: false,
			error: "Task title is required.",
		});
	});
});

describe("workspace transfer", () => {
	test("round-trips a workspace", () => {
		const state = richState();
		const raw = serializeWorkspace(state, NOW);
		const envelope = JSON.parse(raw) as Record<string, unknown>;
		expect(envelope).toMatchObject({
			kind: "templeist.workspace",
			schemaVersion: 1,
			exportedAt: NOW,
		});
		expect(parseWorkspaceJson(raw)).toEqual({ ok: true, value: state });
	});

	test("rejects invalid workspace files", () => {
		expect(parseWorkspaceJson("{")).toEqual({
			ok: false,
			error: "This file is not valid JSON.",
		});
		expect(parseWorkspaceJson("{}")).toEqual({
			ok: false,
			error: expect.stringMatching(/^Invalid workspace file: /),
		});
		const badTemplate = serializeWorkspace(
			richStateWith({ templates: [makeTemplate({ name: " " })] }),
			NOW,
		);
		expect(parseWorkspaceJson(badTemplate)).toEqual({
			ok: false,
			error: "Template name is required.",
		});
	});
});

function richStateWith(patch: Partial<AppData>): AppData {
	return { ...richState(), ...patch };
}

describe("template transfer", () => {
	test("exports without system schedule state", () => {
		const template = makeTemplate({
			lastScheduledOccurrence: "2026-12-27T09:00",
		});
		const raw = serializeTemplate(template);
		const envelope = JSON.parse(raw) as {
			kind: string;
			template: Record<string, unknown>;
		};
		expect(envelope.kind).toBe("templeist.template");
		expect(envelope.template).not.toHaveProperty("lastScheduledOccurrence");
	});

	test("imports a stages template with fresh ids and optional fields", () => {
		const source = makeTemplate({
			projectId: "p1",
			tags: [" Work ", "work", "Urgent"],
			items: [
				{
					id: "item-1",
					title: "First",
					description: "D",
					estimateMinutes: 15,
					dependsOn: [],
					stageId: "stage-1",
				},
				{
					id: "item-2",
					title: "Second",
					description: "",
					dependsOn: [],
					stageId: "stage-2",
				},
			],
			recurrence: {
				frequency: "monthly",
				startDate: "2026-01-31",
				timeOfDay: "08:00",
			},
			lastScheduledOccurrence: "2026-01-31T08:00",
		});
		const ids = seqIds("imp");
		const result = parseTemplateJson(serializeTemplate(source), {
			now: NOW,
			nextId: ids,
			projectIds: new Set(["p1"]),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const imported = result.value;
		expect(imported.id).toBe("imp-5");
		expect(imported.stages).toEqual([
			{ id: "imp-1", name: "Stage 1" },
			{ id: "imp-2", name: "Stage 2" },
		]);
		expect(imported.items[0]).toMatchObject({
			id: "imp-3",
			stageId: "imp-1",
			estimateMinutes: 15,
		});
		expect(imported.items[1]).toMatchObject({ id: "imp-4", stageId: "imp-2" });
		expect(imported.items[1]).not.toHaveProperty("estimateMinutes");
		expect(imported.tags).toEqual(["work", "urgent"]);
		expect(imported.projectId).toBe("p1");
		expect(imported.recurrence).toEqual(source.recurrence);
		expect(imported).not.toHaveProperty("lastScheduledOccurrence");
		expect(imported.createdAt).toBe(NOW);
	});

	test("imports queue and dag templates, drops missing projects, omits recurrence", () => {
		const stageLess = makeTemplate({
			id: "tpl-dag",
			name: "DAG",
			sequenceMode: "dag",
			stages: [],
			items: [
				{ id: "a", title: "A", description: "", dependsOn: [] },
				{ id: "b", title: "B", description: "", dependsOn: ["a"] },
			],
			recurrence: undefined,
		});
		delete stageLess.projectId;
		const result = parseTemplateJson(serializeTemplate(stageLess), {
			now: NOW,
			nextId: seqIds("d"),
			projectIds: new Set(["other"]),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.sequenceMode).toBe("dag");
		expect(result.value.items[1]!.dependsOn).toEqual([
			result.value.items[0]!.id,
		]);
		expect(result.value).not.toHaveProperty("projectId");
		expect(result.value).not.toHaveProperty("recurrence");
	});

	test("imports a template whose project is missing from the workspace", () => {
		const source = makeTemplate({ projectId: "gone" });
		const result = parseTemplateJson(serializeTemplate(source), {
			now: NOW,
			nextId: seqIds("m"),
			projectIds: new Set(["p1"]),
		});
		expect(result.ok && result.value).not.toHaveProperty("projectId");
	});

	test("rejects invalid template files", () => {
		const context = {
			now: NOW,
			nextId: seqIds("x"),
			projectIds: new Set<string>(),
		};
		expect(parseTemplateJson("{", context)).toEqual({
			ok: false,
			error: "This file is not valid JSON.",
		});
		expect(parseTemplateJson("{}", context)).toEqual({
			ok: false,
			error: expect.stringMatching(/^Invalid template file: /),
		});
		const invalid = serializeTemplate(makeTemplate({ name: " " }));
		expect(parseTemplateJson(invalid, context)).toEqual({
			ok: false,
			error: "Template name is required.",
		});
	});
});

test("imported template remains valid", () => {
	const source: ChecklistTemplate = makeDagTemplate({
		projectId: "p1",
		tags: ["x"],
		items: [
			makeTemplateItem({ id: "a", title: "A", estimateMinutes: 5 }),
			makeTemplateItem({ id: "b", title: "B", dependsOn: ["a"] }),
		],
	});
	const result = parseTemplateJson(serializeTemplate(source), {
		now: NOW,
		nextId: seqIds("v"),
		projectIds: new Set(["p1"]),
	});
	expect(result.ok).toBe(true);
	if (result.ok)
		expect(validateAppData(makeState({ templates: [result.value] })).ok).toBe(
			true,
		);
});
