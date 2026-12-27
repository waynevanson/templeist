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
		items: [
			{
				id: "item-1",
				title: "First",
				description: "D",
				dependsOn: [],
			},
			{
				id: "item-2",
				title: "Second",
				description: "",
				dependsOn: ["item-1"],
			},
			{
				id: "item-3",
				title: "Third",
				description: "",
				dependsOn: ["item-1"],
			},
		],
	});
	const baseChecklist = makeChecklist({
		items: makeChecklist().items.map((item, index) => ({
			...item,
			...(index === 0 ? { startedAt: NOW } : {}),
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

	test("strips legacy template and checklist fields from older saved data", () => {
		const legacy = {
			schemaVersion: 1,
			savedAt: NOW,
			projects: [],
			templates: [
				{
					id: "tpl-1",
					name: "Legacy",
					description: "",
					tags: ["old"],
					sequenceMode: "stages",
					stages: [{ id: "stage-1", name: "Stage 1" }],
					items: [
						{
							id: "item-1",
							title: "One",
							description: "",
							estimateMinutes: 10,
							stageId: "stage-1",
							dependsOn: [],
						},
					],
					recurrence: {
						frequency: "daily",
						startDate: "2026-01-01",
						timeOfDay: "09:00",
					},
					lastScheduledOccurrence: "2026-01-01T09:00",
					createdAt: NOW,
					updatedAt: NOW,
				},
			],
			tasks: [],
			runs: [],
			preferences: { theme: "system" },
		};
		const parsed = parsePersistedStateObject(legacy);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.value.templates[0]).toEqual({
			id: "tpl-1",
			name: "Legacy",
			description: "",
			items: [{ id: "item-1", title: "One", description: "", dependsOn: [] }],
			createdAt: NOW,
			updatedAt: NOW,
		});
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
	test("serializes a template envelope", () => {
		const template = makeTemplate();
		const raw = serializeTemplate(template);
		const envelope = JSON.parse(raw) as {
			kind: string;
			schemaVersion: number;
			template: Record<string, unknown>;
		};
		expect(envelope).toMatchObject({
			kind: "templeist.template",
			schemaVersion: 1,
		});
		expect(envelope.template).toMatchObject({ name: "Release" });
	});

	test("imports a template with fresh ids and remapped dependencies", () => {
		const source = makeTemplate({
			projectId: "p1",
			items: [
				{
					id: "a",
					title: "First",
					description: "D",
					dependsOn: [],
				},
				{
					id: "b",
					title: "Second",
					description: "",
					dependsOn: ["a"],
				},
			],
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
		expect(imported).toEqual({
			id: "imp-3",
			name: "Release",
			description: "Release checklist",
			projectId: "p1",
			items: [
				{ id: "imp-1", title: "First", description: "D", dependsOn: [] },
				{
					id: "imp-2",
					title: "Second",
					description: "",
					dependsOn: ["imp-1"],
				},
			],
			createdAt: NOW,
			updatedAt: NOW,
		});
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
		items: [
			makeTemplateItem({ id: "a", title: "A" }),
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
