import { describe, expect, test } from "vitest";
import { makeTask } from "../test/fixtures";
import { completedTaskIds, orderTasks, sortRanks } from "./sorting";

describe("orderTasks", () => {
	const tasks = [
		makeTask({ id: "later", title: "Later", dependsOn: ["blocked"] }),
		makeTask({ id: "blocked", title: "Blocked", dependsOn: ["ready"] }),
		makeTask({ id: "ready", title: "Ready" }),
		makeTask({
			id: "after-done",
			title: "After done",
			dependsOn: ["done"],
		}),
		makeTask({ id: "other", title: "Other" }),
		makeTask({ id: "done", title: "Done", status: "done" }),
	];

	test("orders tasks by readiness wave and completed status", () => {
		expect(orderTasks(tasks, tasks)).toEqual([
			tasks[2]!,
			tasks[3]!,
			tasks[4]!,
			tasks[1]!,
			tasks[0]!,
			tasks[5]!,
		]);
	});

	test("orders the visible subset using the full task graph", () => {
		const visible = [tasks[0]!, tasks[1]!];
		expect(orderTasks(visible, tasks)).toEqual([tasks[1]!, tasks[0]!]);
	});

	test("exposes readiness ranks for ordering", () => {
		expect(Object.fromEntries(sortRanks(tasks))).toEqual({
			later: 2,
			blocked: 1,
			ready: 0,
			"after-done": 0,
			other: 0,
			done: Number.MAX_SAFE_INTEGER,
		});
	});

	test("keeps tasks completed after load in their readiness rank", () => {
		const completedLater = tasks.map((task) =>
			task.id === "ready" ? { ...task, status: "done" as const } : task,
		);
		const ranks = sortRanks(completedLater, new Set(["done"]));
		expect(ranks.get("ready")).toBe(0);
		expect(ranks.get("done")).toBe(Number.MAX_SAFE_INTEGER);
	});

	test("collects completed task ids from a load", () => {
		expect(completedTaskIds(tasks)).toEqual(new Set(["done"]));
	});
});
