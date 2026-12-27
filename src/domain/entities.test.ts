import { describe, expect, test } from "vitest";
import { makeState, makeTask, NOW } from "../test/fixtures";
import {
	addTask,
	applyTaskAction,
	buildTask,
	deleteTask,
	deriveAvailability,
	isTerminalStatus,
	updateTask,
	validateTask,
	withTaskFields,
} from "./tasks";

const LATER = "2026-12-28T00:00:00.000Z";

describe("buildTask and withTaskFields", () => {
	test("builds a trimmed task with and without a parent", () => {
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
		expect(
			buildTask(
				{ title: "Child", notes: "", parentId: "parent-1" },
				NOW,
				"child-1",
			),
		).toMatchObject({ id: "child-1", parentId: "parent-1", title: "Child" });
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

describe("isTerminalStatus and deriveAvailability", () => {
	test("identifies terminal statuses", () => {
		expect(isTerminalStatus("done")).toBe(true);
		expect(isTerminalStatus("skipped")).toBe(true);
		expect(isTerminalStatus("todo")).toBe(false);
		expect(isTerminalStatus("in_progress")).toBe(false);
	});

	test("marks only ready todo tasks as ready", () => {
		const tasks = [
			makeTask({ id: "root" }),
			makeTask({ id: "child", dependsOn: ["root"] }),
			makeTask({ id: "join", dependsOn: ["done", "skip"] }),
			makeTask({ id: "done", status: "done" }),
			makeTask({ id: "skip", status: "skipped" }),
			makeTask({ id: "active", status: "in_progress" }),
		];
		expect(deriveAvailability(tasks)).toEqual({
			root: "ready",
			child: "locked",
			join: "ready",
			done: "locked",
			skip: "locked",
			active: "locked",
		});
	});

	test("unlocks a dependent task once its dependency resolves", () => {
		const tasks = [
			makeTask({ id: "root", status: "done" }),
			makeTask({ id: "child", dependsOn: ["root"] }),
			makeTask({ id: "grandchild", dependsOn: ["child"] }),
		];
		expect(deriveAvailability(tasks)).toEqual({
			root: "locked",
			child: "ready",
			grandchild: "locked",
		});
	});
});

describe("validateTask", () => {
	test("requires a title", () => {
		expect(validateTask(makeState(), makeTask({ title: " " }))).toEqual({
			ok: false,
			error: "Task title is required.",
		});
	});

	test("validates parent links", () => {
		expect(
			validateTask(makeState(), makeTask({ id: "task-1", parentId: "task-1" })),
		).toEqual({ ok: false, error: "A task cannot be its own parent." });
		expect(
			validateTask(makeState(), makeTask({ parentId: "missing" })),
		).toEqual({ ok: false, error: "Parent task not found." });
		const parent = makeTask({ id: "parent" });
		expect(
			validateTask(
				makeState({ tasks: [parent] }),
				makeTask({ id: "child", parentId: "parent" }),
			).ok,
		).toBe(true);
	});

	test("validates dependency references and cycles", () => {
		expect(
			validateTask(makeState(), makeTask({ dependsOn: ["task-1"] })),
		).toEqual({ ok: false, error: "A task cannot depend on itself." });
		expect(
			validateTask(makeState(), makeTask({ dependsOn: ["missing"] })),
		).toEqual({ ok: false, error: "Dependency not found." });
		const child = makeTask({ id: "child", parentId: "parent" });
		expect(
			validateTask(
				makeState({ tasks: [child] }),
				makeTask({ dependsOn: ["child"] }),
			),
		).toEqual({
			ok: false,
			error: "Dependencies must be in the same checklist.",
		});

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

describe("applyTaskAction", () => {
	function sample() {
		return makeState({
			tasks: [
				makeTask({ id: "a" }),
				makeTask({ id: "b", dependsOn: ["a"] }),
				makeTask({ id: "done", status: "done" }),
				makeTask({ id: "active", status: "in_progress" }),
				makeTask({ id: "skipped", status: "skipped" }),
			],
		});
	}

	test("starts, pauses, completes, and skips valid transitions", () => {
		const state = sample();
		const started = applyTaskAction(state, { type: "start", taskId: "a" }, NOW);
		expect(started.ok).toBe(true);
		if (!started.ok) return;
		expect(started.value.tasks[0]).toMatchObject({
			status: "in_progress",
			startedAt: NOW,
			updatedAt: NOW,
		});
		expect(started.value.tasks[1]).toBe(state.tasks[1]);

		const paused = applyTaskAction(
			started.value,
			{ type: "pause", taskId: "a" },
			LATER,
		);
		expect(paused.ok).toBe(true);
		if (!paused.ok) return;
		expect(paused.value.tasks[0]).toMatchObject({ status: "todo" });
		expect(paused.value.tasks[0]).not.toHaveProperty("startedAt");

		const completed = applyTaskAction(
			started.value,
			{ type: "complete", taskId: "a" },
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

		const skipped = applyTaskAction(
			started.value,
			{ type: "skip", taskId: "a" },
			NOW,
		);
		expect(skipped.ok).toBe(true);
		if (skipped.ok) {
			expect(skipped.value.tasks[0]).toMatchObject({
				status: "skipped",
				completedAt: NOW,
			});
			expect(skipped.value.tasks[0]).not.toHaveProperty("startedAt");
		}

		const directComplete = applyTaskAction(
			state,
			{ type: "complete", taskId: "a" },
			NOW,
		);
		expect(directComplete.ok).toBe(true);
		if (directComplete.ok) {
			expect(directComplete.value.tasks[0]!.status).toBe("done");
		}
		const directSkip = applyTaskAction(
			state,
			{ type: "skip", taskId: "a" },
			NOW,
		);
		expect(directSkip.ok).toBe(true);
		if (directSkip.ok) {
			expect(directSkip.value.tasks[0]!.status).toBe("skipped");
		}

		const completedActive = applyTaskAction(
			state,
			{ type: "complete", taskId: "active" },
			NOW,
		);
		expect(completedActive.ok).toBe(true);
		if (completedActive.ok) {
			expect(completedActive.value.tasks[3]).toMatchObject({
				status: "done",
				completedAt: NOW,
			});
		}
		const skippedActive = applyTaskAction(
			state,
			{ type: "skip", taskId: "active" },
			NOW,
		);
		expect(skippedActive.ok).toBe(true);
		if (skippedActive.ok) {
			expect(skippedActive.value.tasks[3]!.status).toBe("skipped");
		}
		const pausedActive = applyTaskAction(
			state,
			{ type: "pause", taskId: "active" },
			NOW,
		);
		expect(pausedActive.ok).toBe(true);
		if (pausedActive.ok) {
			expect(pausedActive.value.tasks[3]).toMatchObject({
				id: "active",
				status: "todo",
			});
		}

		const resolvedDep = makeState({
			tasks: [
				makeTask({ id: "dep", status: "done" }),
				makeTask({ id: "next", dependsOn: ["dep"] }),
			],
		});
		const startedNext = applyTaskAction(
			resolvedDep,
			{ type: "start", taskId: "next" },
			NOW,
		);
		expect(startedNext.ok).toBe(true);
	});

	test("rejects invalid transitions", () => {
		const state = sample();
		expect(
			applyTaskAction(state, { type: "start", taskId: "missing" }, NOW),
		).toEqual({ ok: false, error: "Task not found." });
		expect(applyTaskAction(state, { type: "start", taskId: "b" }, NOW)).toEqual(
			{ ok: false, error: "Task is locked." },
		);
		expect(
			applyTaskAction(state, { type: "start", taskId: "done" }, NOW),
		).toEqual({ ok: false, error: "Only todo tasks can be started." });
		expect(applyTaskAction(state, { type: "pause", taskId: "a" }, NOW)).toEqual(
			{
				ok: false,
				error: "Only in-progress tasks can be paused.",
			},
		);
		expect(
			applyTaskAction(state, { type: "complete", taskId: "b" }, NOW),
		).toEqual({ ok: false, error: "Task is locked." });
		expect(
			applyTaskAction(state, { type: "complete", taskId: "done" }, NOW),
		).toEqual({ ok: false, error: "Task is already resolved." });
		expect(
			applyTaskAction(state, { type: "complete", taskId: "skipped" }, NOW),
		).toEqual({ ok: false, error: "Task is already resolved." });
		expect(applyTaskAction(state, { type: "skip", taskId: "b" }, NOW)).toEqual({
			ok: false,
			error: "Task is locked.",
		});
		expect(
			applyTaskAction(state, { type: "skip", taskId: "done" }, NOW),
		).toEqual({ ok: false, error: "Task is already resolved." });
	});
});

describe("deleteTask", () => {
	test("ignores missing tasks", () => {
		const state = makeState({ tasks: [makeTask()] });
		expect(deleteTask(state, "missing")).toBe(state);
	});

	test("removes descendants recursively and cleans dependency references", () => {
		const parent = makeTask({ id: "parent" });
		const child = makeTask({ id: "child", parentId: "parent" });
		const grandchild = makeTask({ id: "grandchild", parentId: "child" });
		const dependent = makeTask({ id: "dependent", dependsOn: ["child"] });
		const unaffected = makeTask({ id: "unaffected" });
		const state = makeState({
			tasks: [parent, child, grandchild, dependent, unaffected],
		});
		const next = deleteTask(state, "parent");
		expect(next.tasks.map((task) => task.id)).toEqual([
			"dependent",
			"unaffected",
		]);
		expect(next.tasks[0]!.dependsOn).toEqual([]);
		expect(next.tasks[1]).toBe(unaffected);
	});

	test("deleting a checklist item keeps its parent", () => {
		const parent = makeTask({ id: "parent" });
		const child = makeTask({ id: "child", parentId: "parent" });
		const state = makeState({ tasks: [parent, child] });
		expect(deleteTask(state, "child").tasks.map((task) => task.id)).toEqual([
			"parent",
		]);
	});
});
