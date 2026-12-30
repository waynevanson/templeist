import { describe, expect, test } from "vitest";
import { makeTask } from "../test/fixtures";
import { sortTasks } from "./sorting";

describe("sortTasks", () => {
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

	test("keeps manual order untouched", () => {
		expect(sortTasks(tasks, tasks, "manual")).toBe(tasks);
	});

	test("groups ready tasks first in ready mode", () => {
		expect(sortTasks(tasks, tasks, "ready").map((task) => task.id)).toEqual([
			"ready",
			"after-done",
			"other",
			"later",
			"blocked",
			"done",
		]);
	});

	test("orders upcoming tasks by readiness waves in next mode", () => {
		expect(sortTasks(tasks, tasks, "next").map((task) => task.id)).toEqual([
			"ready",
			"after-done",
			"other",
			"blocked",
			"later",
			"done",
		]);
	});

	test("sorts the visible subset using the full task graph", () => {
		const visible = [tasks[0]!, tasks[1]!];
		expect(sortTasks(visible, tasks, "next").map((task) => task.id)).toEqual([
			"blocked",
			"later",
		]);
	});
});
