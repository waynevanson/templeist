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
	setTaskStatus,
	setTasksStatus,
	toggleTaskDependency,
	updateTask,
	validateTask,
	withTaskFields,
} from "./tasks";

const LATER = "2026-12-28T00:00:00.000Z";

describe("buildTask and withTaskFields", () => {
	test("builds a trimmed task", () => {
		expect(
			buildTask({ title: "  Do it ", notes: "Notes" }, NOW, "task-1"),
		).toEqual({
			id: "task-1",
			title: "Do it",
			notes: "Notes",
			status: "todo",
			dependsOn: [],
			createdAt: NOW,
			updatedAt: NOW,
		});
	});

	test("withTaskFields updates title, notes, and dependencies", () => {
		const task = makeTask({ notes: "Old", dependsOn: ["a"] });
		const next = withTaskFields(task, {
			title: "New title",
			notes: "New notes",
			dependsOn: ["b"],
		});
		expect(next).toMatchObject({
			id: "task-1",
			title: "New title",
			notes: "New notes",
			dependsOn: ["b"],
			createdAt: NOW,
		});
		next.dependsOn.push("c");
		expect(task.dependsOn).toEqual(["a"]);
	});
});

describe("isTerminalStatus and dependenciesDone", () => {
	test("identifies terminal statuses", () => {
		expect(isTerminalStatus("done")).toBe(true);
		expect(isTerminalStatus("todo")).toBe(false);
		expect(isTerminalStatus("in_progress")).toBe(false);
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
			makeTask({ title: " New ", notes: "N", dependsOn: ["task-2"] }),
			LATER,
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.tasks[0]).toMatchObject({
			title: "New",
			notes: "N",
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
				makeTask({ id: "active", status: "in_progress", startedAt: NOW }),
			],
		});
	}

	test("moves tasks between ready, started, and completed", () => {
		const state = sample();
		const started = setTaskStatus(
			state,
			{ taskId: "a", status: "in_progress" },
			NOW,
		);
		expect(started.ok).toBe(true);
		if (!started.ok) return;
		expect(started.value.tasks[0]).toMatchObject({
			status: "in_progress",
			startedAt: NOW,
			updatedAt: NOW,
		});
		expect(started.value.tasks[1]).toBe(state.tasks[1]);

		const completed = setTaskStatus(
			started.value,
			{ taskId: "a", status: "done" },
			NOW,
		);
		expect(completed.ok).toBe(true);
		if (completed.ok) {
			expect(completed.value.tasks[0]).toMatchObject({
				status: "done",
				completedAt: NOW,
			});
			expect(completed.value.tasks[0]).not.toHaveProperty("startedAt");
		}

		const directComplete = setTaskStatus(
			state,
			{ taskId: "a", status: "done" },
			NOW,
		);
		expect(directComplete.ok).toBe(true);
		if (directComplete.ok) {
			expect(directComplete.value.tasks[0]).toMatchObject({
				status: "done",
				completedAt: NOW,
			});
			expect(directComplete.value.tasks[0]).not.toHaveProperty("startedAt");
		}

		const completedActive = setTaskStatus(
			state,
			{ taskId: "active", status: "done" },
			NOW,
		);
		expect(completedActive.ok).toBe(true);
		if (completedActive.ok) {
			expect(completedActive.value.tasks[3]).toMatchObject({
				status: "done",
				completedAt: NOW,
			});
			expect(completedActive.value.tasks[3]).not.toHaveProperty("startedAt");
		}

		const restarted = setTaskStatus(
			state,
			{ taskId: "done", status: "in_progress" },
			NOW,
		);
		expect(restarted.ok).toBe(true);
		if (restarted.ok) {
			expect(restarted.value.tasks[2]).toMatchObject({
				status: "in_progress",
				startedAt: NOW,
				updatedAt: NOW,
			});
			expect(restarted.value.tasks[2]).not.toHaveProperty("completedAt");
		}

		const resetDone = setTaskStatus(
			state,
			{ taskId: "done", status: "todo" },
			NOW,
		);
		expect(resetDone.ok).toBe(true);
		if (resetDone.ok) {
			expect(resetDone.value.tasks[2]).toMatchObject({
				status: "todo",
				updatedAt: NOW,
			});
			expect(resetDone.value.tasks[2]).not.toHaveProperty("completedAt");
		}

		const resetActive = setTaskStatus(
			state,
			{ taskId: "active", status: "todo" },
			NOW,
		);
		expect(resetActive.ok).toBe(true);
		if (resetActive.ok) {
			expect(resetActive.value.tasks[3]).toMatchObject({
				status: "todo",
				updatedAt: NOW,
			});
			expect(resetActive.value.tasks[3]).not.toHaveProperty("startedAt");
		}

		const unlocked = setTaskStatus(
			makeState({
				tasks: [
					makeTask({ id: "dep", status: "done" }),
					makeTask({ id: "next", dependsOn: ["dep"] }),
				],
			}),
			{ taskId: "next", status: "in_progress" },
			NOW,
		);
		expect(unlocked.ok).toBe(true);
	});

	test("allows completing a started task even when a dependency reopens", () => {
		const state = makeState({
			tasks: [
				makeTask({ id: "dep" }),
				makeTask({
					id: "active",
					status: "in_progress",
					dependsOn: ["dep"],
					startedAt: NOW,
				}),
			],
		});
		const result = setTaskStatus(
			state,
			{ taskId: "active", status: "done" },
			NOW,
		);
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.value.tasks[1]).toMatchObject({
				status: "done",
				completedAt: NOW,
			});
		}
	});

	test("reselecting the current status is a no-op", () => {
		const state = sample();
		const same = setTaskStatus(state, { taskId: "a", status: "todo" }, NOW);
		expect(same.ok).toBe(true);
		if (same.ok) expect(same.value).toBe(state);
		const sameActive = setTaskStatus(
			state,
			{ taskId: "active", status: "in_progress" },
			NOW,
		);
		expect(sameActive.ok).toBe(true);
		if (sameActive.ok) expect(sameActive.value).toBe(state);
	});

	test("rejects missing and locked tasks", () => {
		const state = sample();
		expect(
			setTaskStatus(state, { taskId: "missing", status: "done" }, NOW),
		).toEqual({ ok: false, error: "Task not found." });
		expect(
			setTaskStatus(state, { taskId: "b", status: "in_progress" }, NOW),
		).toEqual({ ok: false, error: "Task is locked." });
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
		expect(
			setTasksStatus(state, ["a", "blocked"], "in_progress", LATER),
		).toEqual({ ok: false, error: "Task is locked." });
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
