import { describe, expect, test } from "vitest";
import { makeState, makeTask, NOW } from "../test/fixtures";
import {
	parseAppData,
	parsePersistedStateObject,
	validateAppData,
} from "./schema";
import { parseWorkspaceJson, serializeWorkspace } from "./transfer";
import type { AppData } from "./types";

function richState(): AppData {
	return makeState({
		tasks: [
			makeTask({
				id: "task-1",
				title: "Parent",
				notes: "Some notes",
				status: "todo",
				createdAt: NOW,
				updatedAt: NOW,
			}),
			makeTask({
				id: "task-2",
				title: "Child",
				dependsOn: [],
				status: "done",
				completedAt: NOW,
			}),
			makeTask({
				id: "task-3",
				title: "Dependent",
				dependsOn: ["task-2"],
				status: "done",
				completedAt: NOW,
			}),
		],
		preferences: { theme: "dark", graphView: true },
	});
}

describe("schema parsing", () => {
	test("parses valid app data", () => {
		const state = richState();
		expect(parseAppData(state)).toEqual({ ok: true, value: state });
	});

	test("reports invalid app data", () => {
		const result = parseAppData({ tasks: "nope" });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toMatch(/^Invalid data: /);
	});

	test("maps legacy skipped tasks to done", () => {
		const parsed = parseAppData({
			tasks: [
				{
					id: "task-1",
					title: "Legacy skipped",
					notes: "",
					status: "skipped",
					dependsOn: [],
					createdAt: NOW,
					updatedAt: NOW,
				},
			],
			preferences: { theme: "system" },
		});
		expect(parsed).toEqual({
			ok: true,
			value: makeState({
				tasks: [
					makeTask({
						id: "task-1",
						title: "Legacy skipped",
						status: "done",
					}),
				],
			}),
		});
	});

	test("maps legacy in_progress tasks to todo and drops startedAt", () => {
		const parsed = parseAppData({
			tasks: [
				{
					id: "task-1",
					title: "Legacy active",
					notes: "",
					status: "in_progress",
					startedAt: NOW,
					dependsOn: [],
					createdAt: NOW,
					updatedAt: NOW,
				},
			],
			preferences: { theme: "system" },
		});
		expect(parsed).toEqual({
			ok: true,
			value: makeState({
				tasks: [
					makeTask({
						id: "task-1",
						title: "Legacy active",
						status: "todo",
					}),
				],
			}),
		});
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

	test("strips legacy fields from older saved data", () => {
		const legacy = {
			schemaVersion: 1,
			savedAt: NOW,
			projects: [{ id: "proj-1", name: "Legacy project", createdAt: NOW }],
			templates: [{ id: "tpl-1", name: "Legacy template" }],
			runs: [{ id: "run-1", name: "Legacy run" }],
			tasks: [
				{
					id: "task-1",
					title: "Legacy task",
					description: "old",
					tags: ["old"],
					dueDate: "2026-01-01",
					estimateMinutes: 20,
					status: "todo",
					notes: "Notes",
					parentId: "parent-1",
					checklist: {
						templateId: "tpl-1",
						templateName: "Legacy template",
						frozen: false,
						items: [],
					},
					createdAt: NOW,
					updatedAt: NOW,
				},
			],
			preferences: { theme: "system" },
		};
		const parsed = parsePersistedStateObject(legacy);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.value).toEqual({
			tasks: [
				{
					id: "task-1",
					title: "Legacy task",
					notes: "Notes",
					status: "todo",
					dependsOn: [],
					createdAt: NOW,
					updatedAt: NOW,
				},
			],
			preferences: { theme: "system", graphView: false },
		});
		expect(parsed.value).not.toHaveProperty("projects");
		expect(parsed.value).not.toHaveProperty("templates");
		expect(parsed.value).not.toHaveProperty("runs");
		expect(parsed.value.tasks[0]).not.toHaveProperty("parentId");
	});

	test("validateAppData checks titles, parents, and dependencies", () => {
		const state = richState();
		expect(validateAppData(state)).toEqual({ ok: true, value: state });
		expect(
			validateAppData({ ...state, tasks: [makeTask({ title: "" })] }),
		).toEqual({
			ok: false,
			error: "Task title is required.",
		});
		expect(
			validateAppData({
				...state,
				tasks: [
					makeTask({ id: "a", dependsOn: ["b"] }),
					makeTask({ id: "b", dependsOn: ["a"] }),
				],
			}),
		).toEqual({
			ok: false,
			error: "Dependencies must not form a cycle.",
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
		const badTask = serializeWorkspace(
			{ ...richState(), tasks: [makeTask({ title: " " })] },
			NOW,
		);
		expect(parseWorkspaceJson(badTask)).toEqual({
			ok: false,
			error: "Task title is required.",
		});
	});
});
