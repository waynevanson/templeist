import { describe, expect, test } from "vitest";
import { makeState, makeTask, NOW } from "../test/fixtures";
import {
	addTask,
	buildTask,
	deleteTask,
	deleteTasks,
	dependenciesDone,
	isTerminalStatus,
	reorderTask,
	requiredDependencyCount,
	setTaskStatus,
	setTasksStatus,
	toggleTaskDependency,
	updateTask,
	validateTask,
} from "./tasks";

const LATER = "2026-12-28T00:00:00.000Z";

describe("buildTask", () => {
	test("builds a trimmed task", () => {
		expect(buildTask({ title: "  Do it " }, NOW, "task-1")).toEqual({
			id: "task-1",
			title: "Do it",
			status: "todo",
			dependsOn: [],
			createdAt: NOW,
			updatedAt: NOW,
		});
	});
});

describe("isTerminalStatus and dependenciesDone", () => {
	test("identifies terminal statuses", () => {
		expect(isTerminalStatus("done")).toBe(true);
		expect(isTerminalStatus("todo")).toBe(false);
	});

	test("reports whether every dependency is done", () => {
		const open = makeTask({ id: "open" });
		const closed = makeTask({ id: "closed", status: "done" });
		const noDeps = makeTask({ id: "none" });
		const waiting = makeTask({ id: "waiting", dependsOn: ["open"] });
		const ready = makeTask({ id: "ready", dependsOn: ["closed"] });
		const mixed = makeTask({ id: "mixed", dependsOn: ["closed", "open"] });
		const tasks = [open, closed, noDeps, waiting, ready, mixed];
		expect(dependenciesDone(tasks, noDeps)).toBe(true);
		expect(dependenciesDone(tasks, ready)).toBe(true);
		expect(dependenciesDone(tasks, waiting)).toBe(false);
		expect(dependenciesDone(tasks, mixed)).toBe(false);
	});
});

describe("requiredDependencyCount", () => {
	test("counts unfinished transitive dependencies once and skips completed branches", () => {
		const shared = makeTask({ id: "shared" });
		const hidden = makeTask({ id: "hidden" });
		const completed = makeTask({
			id: "completed",
			status: "done",
			dependsOn: ["hidden"],
		});
		const left = makeTask({ id: "left", dependsOn: ["shared"] });
		const right = makeTask({ id: "right", dependsOn: ["shared"] });
		const target = makeTask({
			id: "target",
			dependsOn: ["completed", "left", "right"],
		});
		const tasks = [shared, hidden, completed, left, right, target];

		expect(requiredDependencyCount(tasks, target)).toBe(3);
		expect(requiredDependencyCount(tasks, shared)).toBe(0);
		const completedTarget = makeTask({
			id: "completed-target",
			status: "done",
			dependsOn: ["shared"],
		});
		expect(
			requiredDependencyCount([...tasks, completedTarget], completedTarget),
		).toBe(0);
	});
});

describe("validateTask", () => {
	test("requires a title", () => {
		expect(validateTask(makeState(), makeTask({ title: " " }))).toEqual({
			ok: false,
			error: "Task title is required.",
		});
	});

	test("validates dependency references and cycles", () => {
		expect(
			validateTask(makeState(), makeTask({ dependsOn: ["task-1"] })),
		).toEqual({ ok: false, error: "A task cannot depend on itself." });
		expect(
			validateTask(makeState(), makeTask({ dependsOn: ["missing"] })),
		).toEqual({ ok: false, error: "Dependency not found." });

		const cyclic = makeState({
			tasks: [
				makeTask({ id: "a", dependsOn: ["b"] }),
				makeTask({ id: "b", dependsOn: ["a"] }),
			],
		});
		expect(validateTask(cyclic, cyclic.tasks[0]!)).toEqual({
			ok: false,
			error: "Dependencies must not form a cycle.",
		});

		const diamond = makeState({
			tasks: [
				makeTask({ id: "root" }),
				makeTask({ id: "left", dependsOn: ["root"] }),
				makeTask({ id: "right", dependsOn: ["root"] }),
				makeTask({ id: "join", dependsOn: ["left", "right"] }),
			],
		});
		expect(validateTask(diamond, diamond.tasks[3]!).ok).toBe(true);
	});
});

describe("addTask and updateTask", () => {
	test("adds a normalized task and rejects duplicates or invalid tasks", () => {
		const state = makeState();
		const added = addTask(state, makeTask({ title: "  T " }));
		expect(added.ok && added.value.tasks[0]).toMatchObject({ title: "T" });
		expect(addTask(makeState({ tasks: [makeTask()] }), makeTask())).toEqual({
			ok: false,
			error: "A task with this id already exists.",
		});
		expect(addTask(state, makeTask({ title: "" }))).toEqual({
			ok: false,
			error: "Task title is required.",
		});
		const invalidDep = makeTask({ id: "task-2", dependsOn: ["missing"] });
		expect(addTask(state, invalidDep)).toEqual({
			ok: false,
			error: "Dependency not found.",
		});
	});

	test("updates tasks and validates changes", () => {
		const other = makeTask({ id: "task-2" });
		const state = makeState({ tasks: [makeTask(), other] });
		expect(updateTask(state, makeTask({ id: "missing" }), LATER)).toEqual({
			ok: false,
			error: "Task not found.",
		});
		expect(updateTask(state, makeTask({ title: "" }), LATER)).toEqual({
			ok: false,
			error: "Task title is required.",
		});
		const result = updateTask(
			state,
			makeTask({ title: " New ", dependsOn: ["task-2"] }),
			LATER,
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.tasks[0]).toMatchObject({
			title: "New",
			dependsOn: ["task-2"],
			updatedAt: LATER,
		});
		expect(result.value.tasks[1]).toBe(other);
	});
});

describe("toggleTaskDependency", () => {
	test("adds a dependency and updates the task timestamp", () => {
		const dependency = makeTask({ id: "a" });
		const dependent = makeTask({ id: "b" });
		const state = makeState({ tasks: [dependency, dependent] });
		const result = toggleTaskDependency(state, "b", "a", LATER);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.tasks[1]).toMatchObject({
			dependsOn: ["a"],
			updatedAt: LATER,
		});
		expect(result.value.tasks[0]).toBe(dependency);
	});

	test("removes an existing dependency and updates the timestamp", () => {
		const dependency = makeTask({ id: "a" });
		const dependent = makeTask({ id: "b", dependsOn: ["a"] });
		const state = makeState({ tasks: [dependency, dependent] });
		const result = toggleTaskDependency(state, "b", "a", LATER);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.tasks[1]).toMatchObject({
			dependsOn: [],
			updatedAt: LATER,
		});
		expect(result.value.tasks[0]).toBe(dependency);
	});

	test("rejects missing tasks, self dependencies, and cycles", () => {
		const state = makeState({
			tasks: [makeTask({ id: "a" }), makeTask({ id: "b", dependsOn: ["a"] })],
		});
		expect(toggleTaskDependency(state, "missing", "a", LATER)).toEqual({
			ok: false,
			error: "Task not found.",
		});
		expect(toggleTaskDependency(state, "a", "a", LATER)).toEqual({
			ok: false,
			error: "A task cannot depend on itself.",
		});
		expect(toggleTaskDependency(state, "a", "b", LATER)).toEqual({
			ok: false,
			error: "Dependencies must not form a cycle.",
		});
		expect(toggleTaskDependency(state, "a", "missing", LATER)).toEqual({
			ok: false,
			error: "Dependency not found.",
		});
	});
});

describe("setTaskStatus", () => {
	function sample() {
		return makeState({
			tasks: [
				makeTask({ id: "a" }),
				makeTask({ id: "b", dependsOn: ["a"] }),
				makeTask({ id: "done", status: "done", completedAt: NOW }),
			],
		});
	}

	test("completes and reopens tasks", () => {
		const state = sample();
		const completed = setTaskStatus(
			state,
			{ taskId: "a", status: "done" },
			NOW,
		);
		expect(completed.ok).toBe(true);
		if (!completed.ok) return;
		expect(completed.value.tasks[0]).toMatchObject({
			status: "done",
			completedAt: NOW,
			updatedAt: NOW,
		});
		expect(completed.value.tasks[1]).toBe(state.tasks[1]);

		const reopened = setTaskStatus(
			state,
			{ taskId: "done", status: "todo" },
			NOW,
		);
		expect(reopened.ok).toBe(true);
		if (reopened.ok) {
			expect(reopened.value.tasks[2]).toMatchObject({
				status: "todo",
				updatedAt: NOW,
			});
			expect(reopened.value.tasks[2]).not.toHaveProperty("completedAt");
		}

		const unlocked = setTaskStatus(
			makeState({
				tasks: [
					makeTask({ id: "dep", status: "done" }),
					makeTask({ id: "next", dependsOn: ["dep"] }),
				],
			}),
			{ taskId: "next", status: "done" },
			NOW,
		);
		expect(unlocked.ok).toBe(true);
	});

	test("reselecting the current status is a no-op", () => {
		const state = sample();
		const same = setTaskStatus(state, { taskId: "a", status: "todo" }, NOW);
		expect(same.ok).toBe(true);
		if (same.ok) expect(same.value).toBe(state);
		const sameDone = setTaskStatus(
			state,
			{ taskId: "done", status: "done" },
			NOW,
		);
		expect(sameDone.ok).toBe(true);
		if (sameDone.ok) expect(sameDone.value).toBe(state);
	});

	test("rejects missing and locked tasks", () => {
		const state = sample();
		expect(
			setTaskStatus(state, { taskId: "missing", status: "done" }, NOW),
		).toEqual({ ok: false, error: "Task not found." });
		expect(setTaskStatus(state, { taskId: "b", status: "done" }, NOW)).toEqual({
			ok: false,
			error: "Task is locked.",
		});
	});
});

describe("setTasksStatus", () => {
	test("updates several tasks and reports the first error", () => {
		const state = makeState({
			tasks: [
				makeTask({ id: "a" }),
				makeTask({ id: "b" }),
				makeTask({ id: "blocked", dependsOn: ["a"] }),
			],
		});
		const result = setTasksStatus(state, ["a", "b"], "done", LATER);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.tasks[0]).toMatchObject({
			status: "done",
			completedAt: LATER,
		});
		expect(result.value.tasks[1]).toMatchObject({
			status: "done",
			completedAt: LATER,
		});
		expect(result.value.tasks[2]).toBe(state.tasks[2]);

		expect(setTasksStatus(state, ["missing"], "done", LATER)).toEqual({
			ok: false,
			error: "Task not found.",
		});
		expect(setTasksStatus(state, ["blocked", "a"], "done", LATER)).toEqual({
			ok: false,
			error: "Task is locked.",
		});
	});
});

describe("deleteTasks", () => {
	test("removes several tasks and cleans dependency references", () => {
		const state = makeState({
			tasks: [
				makeTask({ id: "a" }),
				makeTask({ id: "b", dependsOn: ["a"] }),
				makeTask({ id: "c" }),
			],
		});
		const next = deleteTasks(state, ["a", "missing", "c"]);
		expect(next.tasks.map((task) => task.id)).toEqual(["b"]);
		expect(next.tasks[0]!.dependsOn).toEqual([]);
	});
});

describe("reorderTask", () => {
	test("moves a task to the target's position", () => {
		const state = makeState({
			tasks: [
				makeTask({ id: "a" }),
				makeTask({ id: "b" }),
				makeTask({ id: "c" }),
			],
		});
		expect(reorderTask(state, "a", "c").tasks.map((task) => task.id)).toEqual([
			"b",
			"c",
			"a",
		]);
		expect(reorderTask(state, "c", "a").tasks.map((task) => task.id)).toEqual([
			"c",
			"a",
			"b",
		]);
	});

	test("ignores missing tasks and no-op moves", () => {
		const state = makeState({
			tasks: [makeTask({ id: "a" }), makeTask({ id: "b" })],
		});
		expect(reorderTask(state, "missing", "a")).toBe(state);
		expect(reorderTask(state, "a", "missing")).toBe(state);
		expect(reorderTask(state, "a", "a")).toBe(state);
	});
});

describe("deleteTask", () => {
	test("ignores missing tasks", () => {
		const state = makeState({ tasks: [makeTask()] });
		expect(deleteTask(state, "missing")).toBe(state);
	});

	test("removes a task and cleans dependency references", () => {
		const removed = makeTask({ id: "removed" });
		const dependent = makeTask({ id: "dependent", dependsOn: ["removed"] });
		const unaffected = makeTask({ id: "unaffected" });
		const state = makeState({ tasks: [removed, dependent, unaffected] });
		const next = deleteTask(state, "removed");
		expect(next.tasks.map((task) => task.id)).toEqual([
			"dependent",
			"unaffected",
		]);
		expect(next.tasks[0]!.dependsOn).toEqual([]);
		expect(next.tasks[1]).toBe(unaffected);
	});
});
