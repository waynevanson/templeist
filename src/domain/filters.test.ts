import { describe, expect, test } from "vitest";
import { makeState, makeTask, NOW } from "../test/fixtures";
import { compareTasks, filterTasks, matchesQuery } from "./filters";

describe("matchesQuery", () => {
	test("matches case-insensitively across fields and handles empty queries", () => {
		expect(matchesQuery("", ["anything"])).toBe(true);
		expect(matchesQuery("  ", ["anything"])).toBe(true);
		expect(matchesQuery("HELLO", ["x", "say hello there"])).toBe(true);
		expect(matchesQuery("hello", ["other", "more"])).toBe(false);
	});
});

describe("compareTasks", () => {
	test("orders by status then newest first", () => {
		expect(
			compareTasks(makeTask({ status: "todo" }), makeTask({ status: "todo" })),
		).toBe(0);
		expect(
			compareTasks(
				makeTask({ status: "todo" }),
				makeTask({ status: "in_progress" }),
			),
		).toBeLessThan(0);
		expect(
			compareTasks(
				makeTask({ status: "in_progress" }),
				makeTask({ status: "done" }),
			),
		).toBeLessThan(0);
		expect(
			compareTasks(
				makeTask({ status: "done" }),
				makeTask({ status: "skipped" }),
			),
		).toBeLessThan(0);
		expect(
			compareTasks(
				makeTask({ createdAt: "2026-01-03T00:00:00.000Z" }),
				makeTask({ createdAt: "2026-01-02T00:00:00.000Z" }),
			),
		).toBeLessThan(0);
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
				notes: "Include charts",
				status: "todo",
				createdAt: "2026-01-02T00:00:00.000Z",
			}),
			makeTask({
				id: "t2",
				title: "Buy milk",
				notes: "Quarterly shopping",
				status: "in_progress",
				createdAt: "2026-01-03T00:00:00.000Z",
			}),
			makeTask({
				id: "t3",
				title: "Done thing",
				status: "done",
				createdAt: "2026-01-01T00:00:00.000Z",
			}),
			makeTask({
				id: "child",
				title: "Checklist child",
				parentId: "t1",
				createdAt: "2026-01-04T00:00:00.000Z",
			}),
		],
	});
	const all = { query: "", status: "all" as const };

	test("returns all tasks sorted when unfiltered", () => {
		expect(filterTasks(state, all).map((t) => t.id)).toEqual([
			"child",
			"t1",
			"t2",
			"t3",
		]);
	});

	test("filters by query across title and notes and by status", () => {
		expect(
			filterTasks(state, { ...all, query: "charts" }).map((t) => t.id),
		).toEqual(["t1"]);
		expect(
			filterTasks(state, { ...all, query: "quarterly" }).map((t) => t.id),
		).toEqual(["t2"]);
		expect(
			filterTasks(state, { ...all, query: "checklist" }).map((t) => t.id),
		).toEqual(["child"]);
		expect(
			filterTasks(state, { ...all, status: "in_progress" }).map((t) => t.id),
		).toEqual(["t2"]);
		expect(
			filterTasks(state, { ...all, status: "todo" }).map((t) => t.id),
		).toEqual(["child", "t1"]);
		expect(filterTasks(state, { ...all, query: "missing" })).toEqual([]);
	});
});

test("NOW fixture", () => {
	expect(NOW).toBe("2026-12-27T10:00:00.000Z");
});
