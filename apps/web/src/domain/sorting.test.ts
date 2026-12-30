import { describe, expect, test } from "vitest";
import { makeTask } from "../test/fixtures";
import { groupTasks, sortRanks } from "./sorting";

describe("groupTasks", () => {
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

	test("groups tasks into readiness waves and completed status", () => {
		const groups = groupTasks(tasks, tasks).map((group) => ({
			key: group.key,
			label: group.label,
			ids: group.tasks.map((task) => task.id),
		}));
		expect(groups).toEqual([
			{
				key: "wave-0",
				label: "Ready now",
				ids: ["ready", "after-done", "other"],
			},
			{ key: "wave-1", label: "Ready after 1 step", ids: ["blocked"] },
			{ key: "wave-2", label: "Ready after 2 steps", ids: ["later"] },
			{ key: "completed", label: "Completed", ids: ["done"] },
		]);
	});

	test("groups the visible subset using the full task graph", () => {
		const visible = [tasks[0]!, tasks[1]!];
		const groups = groupTasks(visible, tasks).map((group) => ({
			key: group.key,
			ids: group.tasks.map((task) => task.id),
		}));
		expect(groups).toEqual([
			{ key: "wave-1", ids: ["blocked"] },
			{ key: "wave-2", ids: ["later"] },
		]);
	});

	test("exposes readiness ranks for grouping", () => {
		expect(Object.fromEntries(sortRanks(tasks))).toEqual({
			later: 2,
			blocked: 1,
			ready: 0,
			"after-done": 0,
			other: 0,
			done: Number.MAX_SAFE_INTEGER,
		});
	});
});
