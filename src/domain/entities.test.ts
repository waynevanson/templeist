import { describe, expect, test } from "vitest";
import {
	makeRun,
	makeState,
	makeTask,
	makeTemplate,
	NOW,
} from "../test/fixtures";

import {
	applyRunChecklistAction,
	deleteRun,
	startRun,
	updateRunMeta,
} from "./runs";
import {
	addTask,
	applyTaskChecklistAction,
	attachTaskChecklist,
	buildTask,
	deleteTask,
	detachTaskChecklist,
	setTaskStatus,
	updateTask,
	validateTask,
	withTaskFields,
} from "./tasks";

const LATER = "2026-12-28T00:00:00.000Z";

describe("tasks", () => {
	test("buildTask builds a trimmed task with notes", () => {
		expect(
			buildTask({ title: "  Do it ", notes: "Notes" }, NOW, "task-1"),
		).toEqual({
			id: "task-1",
			title: "Do it",
			status: "todo",
			notes: "Notes",
			createdAt: NOW,
			updatedAt: NOW,
		});
	});

	test("withTaskFields updates title and notes", () => {
		const task = makeTask({ notes: "Old notes" });
		const next = withTaskFields(task, {
			title: "New title",
			notes: "New notes",
		});
		expect(next).toMatchObject({
			id: "task-1",
			title: "New title",
			notes: "New notes",
			createdAt: NOW,
		});
	});

	test("validateTask requires a title", () => {
		expect(validateTask(makeTask({ title: " " }))).toEqual({
			ok: false,
			error: "Task title is required.",
		});
		expect(validateTask(makeTask({ title: "Valid" })).ok).toBe(true);
	});

	test("addTask validates, normalizes, and rejects duplicates", () => {
		const task = makeTask({ title: "  T " });
		const added = addTask(makeState(), task);
		expect(added.ok && added.value.tasks[0]).toMatchObject({ title: "T" });
		expect(addTask(makeState({ tasks: [task] }), task)).toEqual({
			ok: false,
			error: "A task with this id already exists.",
		});
		expect(addTask(makeState(), makeTask({ title: "" }))).toEqual({
			ok: false,
			error: "Task title is required.",
		});
	});

	test("updateTask validates and updates", () => {
		const state = makeState({ tasks: [makeTask()] });
		expect(updateTask(state, makeTask({ id: "missing" }), LATER)).toEqual({
			ok: false,
			error: "Task not found.",
		});
		expect(updateTask(state, makeTask({ title: "" }), LATER)).toEqual({
			ok: false,
			error: "Task title is required.",
		});
		const result = updateTask(state, makeTask({ title: " New " }), LATER);
		expect(result.ok && result.value.tasks[0]).toMatchObject({
			title: "New",
			updatedAt: LATER,
		});
	});

	test("setTaskStatus sets and clears completedAt", () => {
		const state = makeState({ tasks: [makeTask()] });
		expect(setTaskStatus(state, "missing", "done", LATER)).toEqual({
			ok: false,
			error: "Task not found.",
		});
		const done = setTaskStatus(state, "task-1", "done", LATER);
		expect(done.ok && done.value.tasks[0]).toMatchObject({
			status: "done",
			completedAt: LATER,
		});
		if (!done.ok) return;
		const reopened = setTaskStatus(done.value, "task-1", "todo", NOW);
		expect(reopened.ok && reopened.value.tasks[0]!.completedAt).toBeUndefined();
		expect(reopened.ok && reopened.value.tasks[0]!.status).toBe("todo");
	});

	test("deleteTask removes or ignores missing", () => {
		const state = makeState({ tasks: [makeTask()] });
		expect(deleteTask(state, "missing")).toBe(state);
		expect(deleteTask(state, "task-1").tasks).toEqual([]);
	});

	test("attachTaskChecklist and detachTaskChecklist", () => {
		const template = makeTemplate();
		const state = makeState({ templates: [template], tasks: [makeTask()] });
		expect(attachTaskChecklist(state, "task-1", "missing", LATER)).toEqual({
			ok: false,
			error: "Template not found.",
		});
		expect(attachTaskChecklist(state, "missing", "tpl-1", LATER)).toEqual({
			ok: false,
			error: "Task not found.",
		});
		const attached = attachTaskChecklist(state, "task-1", "tpl-1", LATER);
		expect(attached.ok).toBe(true);
		if (!attached.ok) return;
		expect(attached.value.tasks[0]!.checklist).toMatchObject({
			templateId: "tpl-1",
			frozen: false,
			items: [
				{ id: "item-1", status: "todo" },
				{ id: "item-2" },
				{ id: "item-3" },
			],
		});
		expect(attached.value.tasks[0]!.updatedAt).toBe(LATER);

		expect(detachTaskChecklist(state, "missing", LATER)).toEqual({
			ok: false,
			error: "Task not found.",
		});
		expect(detachTaskChecklist(state, "task-1", LATER)).toEqual({
			ok: false,
			error: "Task has no checklist.",
		});
		const detached = detachTaskChecklist(attached.value, "task-1", LATER);
		expect(detached.ok && detached.value.tasks[0]).not.toHaveProperty(
			"checklist",
		);
	});

	test("applyTaskChecklistAction validates and applies", () => {
		const template = makeTemplate();
		const state = makeState({ templates: [template], tasks: [makeTask()] });
		expect(
			applyTaskChecklistAction(
				state,
				"missing",
				{ type: "start", itemId: "item-1" },
				LATER,
			),
		).toEqual({
			ok: false,
			error: "Task not found.",
		});
		expect(
			applyTaskChecklistAction(
				state,
				"task-1",
				{ type: "start", itemId: "item-1" },
				LATER,
			),
		).toEqual({
			ok: false,
			error: "Task has no checklist.",
		});
		const attached = attachTaskChecklist(state, "task-1", "tpl-1", LATER);
		if (!attached.ok) throw new Error("attach failed");
		const invalid = applyTaskChecklistAction(
			attached.value,
			"task-1",
			{ type: "start", itemId: "missing" },
			LATER,
		);
		expect(invalid).toEqual({ ok: false, error: "Item not found." });
		const started = applyTaskChecklistAction(
			attached.value,
			"task-1",
			{ type: "start", itemId: "item-1" },
			LATER,
		);
		expect(
			started.ok && started.value.tasks[0]!.checklist!.items[0],
		).toMatchObject({
			status: "in_progress",
			startedAt: LATER,
		});
		expect(started.ok && started.value.tasks[0]!.checklist!.frozen).toBe(true);
		expect(started.ok && started.value.tasks[0]!.updatedAt).toBe(LATER);
	});
});

describe("runs", () => {
	test("startRun instantiates a checklist from a template", () => {
		const template = makeTemplate();
		const state = makeState({ templates: [template] });
		expect(startRun(state, "missing", "r-1", NOW)).toEqual({
			ok: false,
			error: "Template not found.",
		});
		const started = startRun(state, "tpl-1", "r-1", NOW);
		expect(started.ok).toBe(true);
		if (!started.ok) return;
		expect(started.value.runs[0]).toMatchObject({
			id: "r-1",
			name: "Release",
			tags: [],
			createdAt: NOW,
		});
		expect(started.value.runs[0]!.checklist).toMatchObject({
			templateId: "tpl-1",
			frozen: false,
		});
	});

	test("updateRunMeta validates and updates optional fields", () => {
		const state = makeState({
			runs: [makeRun({ dueDate: "2026-12-31" })],
		});
		expect(updateRunMeta(state, "run-1", { name: " ", tags: [] })).toEqual({
			ok: false,
			error: "Run name is required.",
		});
		expect(
			updateRunMeta(state, "run-1", { name: "X", tags: [], dueDate: "bad" }),
		).toEqual({
			ok: false,
			error: "Due date is invalid.",
		});
		expect(updateRunMeta(state, "missing", { name: "X", tags: [] })).toEqual({
			ok: false,
			error: "Run not found.",
		});
		const updated = updateRunMeta(state, "run-1", {
			name: "  New run ",
			tags: ["A", "a"],
			dueDate: "2027-01-01",
		});
		expect(updated.ok && updated.value.runs[0]).toMatchObject({
			name: "New run",
			tags: ["a"],
			dueDate: "2027-01-01",
		});
		const cleared = updateRunMeta(state, "run-1", { name: "Run", tags: [] });
		expect(cleared.ok).toBe(true);
		if (cleared.ok) {
			expect(cleared.value.runs[0]).not.toHaveProperty("dueDate");
		}
	});

	test("deleteRun removes or ignores missing", () => {
		const state = makeState({ runs: [makeRun()] });
		expect(deleteRun(state, "missing")).toBe(state);
		expect(deleteRun(state, "run-1").runs).toEqual([]);
	});

	test("applyRunChecklistAction validates and applies", () => {
		const state = makeState({ runs: [makeRun()] });
		expect(
			applyRunChecklistAction(
				state,
				"missing",
				{ type: "start", itemId: "item-1" },
				LATER,
			),
		).toEqual({
			ok: false,
			error: "Run not found.",
		});
		expect(
			applyRunChecklistAction(
				state,
				"run-1",
				{ type: "start", itemId: "missing" },
				LATER,
			),
		).toEqual({
			ok: false,
			error: "Item not found.",
		});
		const started = applyRunChecklistAction(
			state,
			"run-1",
			{ type: "start", itemId: "item-1" },
			LATER,
		);
		expect(
			started.ok && started.value.runs[0]!.checklist.items[0],
		).toMatchObject({
			status: "in_progress",
			startedAt: LATER,
		});
		expect(started.ok && started.value.runs[0]!.checklist.frozen).toBe(true);
		expect(started.ok && started.value.runs[0]!.checklist).not.toBe(
			state.runs[0]!.checklist,
		);
		expect(
			started.ok && started.value.runs[0]!.checklist.items[1]!.status,
		).toBe("todo");
	});
});
