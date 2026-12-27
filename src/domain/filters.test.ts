import { describe, expect, test } from "vitest";
import {
	makeChecklist,
	makeRun,
	makeState,
	makeTask,
	makeTemplate,
	NOW,
} from "../test/fixtures";
import {
	allTags,
	compareTasks,
	filterRuns,
	filterTasks,
	filterTemplates,
	isOverdue,
	isTaskOverdue,
	matchesQuery,
} from "./filters";

describe("matchesQuery", () => {
	test("matches case-insensitively across fields and handles empty queries", () => {
		expect(matchesQuery("", ["anything"])).toBe(true);
		expect(matchesQuery("  ", ["anything"])).toBe(true);
		expect(matchesQuery("HELLO", ["x", "say hello there"])).toBe(true);
		expect(matchesQuery("hello", [undefined, "other"])).toBe(false);
		expect(matchesQuery("hello", [undefined])).toBe(false);
	});
});

describe("isOverdue", () => {
	test("compares iso dates", () => {
		expect(isOverdue("2026-01-01", "2026-01-02")).toBe(true);
		expect(isOverdue("2026-01-02", "2026-01-02")).toBe(false);
		expect(
			isTaskOverdue(makeTask({ dueDate: "2026-01-01" }), "2026-01-02"),
		).toBe(true);
		expect(isTaskOverdue(makeTask(), "2026-01-02")).toBe(false);
	});
});

describe("compareTasks", () => {
	const base = makeTask();
	test("orders by status, due date, then creation time", () => {
		expect(
			compareTasks(makeTask({ status: "todo" }), makeTask({ status: "done" })),
		).toBeLessThan(0);
		expect(
			compareTasks(
				makeTask({ status: "in_progress" }),
				makeTask({ status: "todo" }),
			),
		).toBeGreaterThan(0);
		expect(
			compareTasks(makeTask({ status: "done" }), makeTask({ status: "done" })),
		).toBe(0);
		expect(
			compareTasks(
				makeTask({ dueDate: "2026-01-01" }),
				makeTask({ dueDate: "2026-01-02" }),
			),
		).toBeLessThan(0);
		expect(
			compareTasks(makeTask({ dueDate: "2026-01-01" }), base),
		).toBeLessThan(0);
		expect(
			compareTasks(base, makeTask({ dueDate: "2026-01-01" })),
		).toBeGreaterThan(0);
		expect(
			compareTasks(
				makeTask({ createdAt: "2026-01-01T00:00:00.000Z" }),
				makeTask({ createdAt: "2026-01-02T00:00:00.000Z" }),
			),
		).toBeGreaterThan(0);
	});
});

describe("filterTasks", () => {
	const state = makeState({
		tasks: [
			makeTask({
				id: "t1",
				title: "Write report",
				description: "Quarterly",
				notes: "Include charts",
				tags: ["work"],
				status: "todo",
				dueDate: "2026-01-02",
				createdAt: "2026-01-02T00:00:00.000Z",
			}),
			makeTask({
				id: "t2",
				title: "Buy milk",
				tags: ["home"],
				status: "in_progress",
				dueDate: "2026-01-01",
				createdAt: "2026-01-03T00:00:00.000Z",
			}),
			makeTask({
				id: "t3",
				title: "Done thing",
				status: "done",
				createdAt: "2026-01-01T00:00:00.000Z",
			}),
		],
	});
	const all = { query: "", tag: "", status: "all" as const };

	test("returns everything sorted when unfiltered", () => {
		expect(filterTasks(state, all).map((t) => t.id)).toEqual([
			"t1",
			"t2",
			"t3",
		]);
	});

	test("filters by query, tag, and status", () => {
		expect(
			filterTasks(state, { ...all, query: "charts" }).map((t) => t.id),
		).toEqual(["t1"]);
		expect(
			filterTasks(state, { ...all, query: "quarterly" }).map((t) => t.id),
		).toEqual(["t1"]);
		expect(
			filterTasks(state, { ...all, tag: "home" }).map((t) => t.id),
		).toEqual(["t2"]);
		expect(filterTasks(state, { ...all, tag: "missing" })).toEqual([]);
		expect(
			filterTasks(state, { ...all, status: "in_progress" }).map((t) => t.id),
		).toEqual(["t2"]);
		expect(
			filterTasks(state, { ...all, status: "todo" }).map((t) => t.id),
		).toEqual(["t1"]);
	});
});

describe("filterTemplates", () => {
	const state = makeState({
		templates: [
			makeTemplate({
				id: "t2",
				name: "Zeta",
				description: "last",
			}),
			makeTemplate({
				id: "t1",
				name: "Alpha",
				description: "first",
			}),
		],
	});
	const all = { query: "" };

	test("filters and sorts by name", () => {
		expect(filterTemplates(state, all).map((t) => t.id)).toEqual(["t1", "t2"]);
		expect(
			filterTemplates(state, { ...all, query: "first" }).map((t) => t.id),
		).toEqual(["t1"]);
		expect(filterTemplates(state, { ...all, query: "missing" })).toEqual([]);
	});
});

describe("filterRuns", () => {
	const state = makeState({
		runs: [
			makeRun({
				id: "r1",
				name: "Active run",
				tags: ["work"],
				createdAt: "2026-01-01T00:00:00.000Z",
				checklist: makeChecklist(),
			}),
			makeRun({
				id: "r2",
				name: "Finished run",
				createdAt: "2026-01-02T00:00:00.000Z",
				checklist: {
					...makeChecklist(),
					items: makeChecklist().items.map((item) => ({
						...item,
						status: "done" as const,
					})),
				},
			}),
		],
	});
	const all = { query: "", tag: "", status: "all" as const };

	test("filters by query, tag, and derived status", () => {
		expect(filterRuns(state, all).map((r) => r.id)).toEqual(["r2", "r1"]);
		expect(
			filterRuns(state, { ...all, query: "active" }).map((r) => r.id),
		).toEqual(["r1"]);
		expect(
			filterRuns(state, { ...all, query: "release" }).map((r) => r.id),
		).toEqual(["r2", "r1"]);
		expect(filterRuns(state, { ...all, tag: "work" }).map((r) => r.id)).toEqual(
			["r1"],
		);
		expect(
			filterRuns(state, { ...all, status: "active" }).map((r) => r.id),
		).toEqual(["r1"]);
		expect(
			filterRuns(state, { ...all, status: "completed" }).map((r) => r.id),
		).toEqual(["r2"]);
	});
});

describe("allTags", () => {
	test("returns the sorted union of tags across tasks and runs", () => {
		const state = makeState({
			tasks: [makeTask({ tags: ["beta", "alpha"] })],
			runs: [makeRun({ tags: ["gamma"] })],
		});
		expect(allTags(state)).toEqual(["alpha", "beta", "gamma"]);
	});
});

test("NOW fixture", () => {
	expect(NOW).toBe("2026-12-27T10:00:00.000Z");
});
