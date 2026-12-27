import { describe, expect, test } from "vitest";
import {
	makeChecklist,
	makeDagTemplate,
	makeQueueTemplate,
	makeRun,
	makeState,
	makeTask,
	makeTemplate,
	NOW,
	seqIds,
} from "../test/fixtures";
import { instantiateChecklist } from "./checklists";
import {
	addStage,
	addTemplate,
	addTemplateItem,
	createEmptyTemplate,
	deleteTemplate,
	moveStage,
	moveTemplateItem,
	removeStage,
	removeTemplateItem,
	renameStage,
	replaceTemplateItem,
	setTemplateProject,
	setTemplateRecurrence,
	setTemplateSequenceMode,
	updateTemplate,
	withEstimate,
} from "./templates";

describe("createEmptyTemplate", () => {
	test("creates a stages template with one stage and item", () => {
		const template = createEmptyTemplate(NOW, seqIds("e"));
		expect(template).toMatchObject({
			id: "e-3",
			name: "",
			sequenceMode: "stages",
			stages: [{ id: "e-1", name: "Stage 1" }],
			items: [
				{
					id: "e-2",
					title: "",
					description: "",
					dependsOn: [],
					stageId: "e-1",
				},
			],
			createdAt: NOW,
			updatedAt: NOW,
		});
	});
});

describe("addTemplate / updateTemplate / deleteTemplate", () => {
	test("addTemplate validates and rejects duplicate ids", () => {
		const template = makeTemplate();
		const added = addTemplate(makeState(), template);
		expect(added).toEqual({
			ok: true,
			value: makeState({ templates: [template] }),
		});
		expect(addTemplate(makeState({ templates: [template] }), template)).toEqual(
			{
				ok: false,
				error: "A template with this id already exists.",
			},
		);
		expect(addTemplate(makeState(), makeTemplate({ name: " " }))).toEqual({
			ok: false,
			error: "Template name is required.",
		});
	});

	test("updateTemplate validates existence and syncs linked checklists", () => {
		const original = makeTemplate();
		const run = makeRun({
			id: "run-linked",
			checklist: makeChecklist({ frozen: false }),
		});
		const frozenRun = makeRun({
			id: "run-frozen",
			checklist: makeChecklist({ frozen: true, items: [] }),
		});
		const taskWithChecklist = makeTask({
			id: "task-linked",
			checklist: makeChecklist({ frozen: false }),
		});
		const taskWithoutChecklist = makeTask({ id: "task-plain" });
		const state = makeState({
			templates: [original],
			runs: [run, frozenRun],
			tasks: [taskWithChecklist, taskWithoutChecklist],
		});
		const next = {
			...original,
			name: "Renamed",
			items: [{ ...original.items[0]!, title: "Changed" }],
		};
		const result = updateTemplate(state, next, "2026-12-28T00:00:00.000Z");
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.templates[0]).toMatchObject({
			name: "Renamed",
			updatedAt: "2026-12-28T00:00:00.000Z",
		});
		expect(result.value.runs[0]!.checklist.templateName).toBe("Renamed");
		expect(result.value.runs[0]!.checklist.items[0]!.title).toBe("Changed");
		expect(result.value.runs[1]!.checklist).toBe(frozenRun.checklist);
		expect(result.value.tasks[0]!.checklist!.templateName).toBe("Renamed");
		expect(result.value.tasks[1]).toBe(taskWithoutChecklist);

		expect(updateTemplate(state, { ...original, id: "missing" }, NOW)).toEqual({
			ok: false,
			error: "Template not found.",
		});
		expect(updateTemplate(state, { ...original, name: "" }, NOW)).toEqual({
			ok: false,
			error: "Template name is required.",
		});
	});

	test("deleteTemplate unlinks and freezes linked checklists", () => {
		const template = makeTemplate();
		const other = makeTemplate({ id: "other" });
		const linkedRun = makeRun({ id: "linked-run" });
		const otherRun = makeRun({
			id: "other-run",
			checklist: makeChecklist({ templateId: "other" }),
		});
		const linkedTask = makeTask({
			id: "linked-task",
			checklist: makeChecklist(),
		});
		const otherTask = makeTask({
			id: "other-task",
			checklist: makeChecklist({ templateId: "other" }),
		});
		const plainTask = makeTask({ id: "plain-task" });
		const state = makeState({
			templates: [template, other],
			runs: [linkedRun, otherRun],
			tasks: [linkedTask, otherTask, plainTask],
		});
		expect(deleteTemplate(state, "missing")).toBe(state);
		const next = deleteTemplate(state, template.id);
		expect(next.templates.map((t) => t.id)).toEqual(["other"]);
		expect(next.runs[0]!.checklist.frozen).toBe(true);
		expect(next.runs[1]).toBe(otherRun);
		expect(next.tasks[0]!.checklist!.frozen).toBe(true);
		expect(next.tasks[1]).toBe(otherTask);
		expect(next.tasks[2]).toBe(plainTask);
	});
});

describe("template structure helpers", () => {
	test("moveStage moves stages and bounds checks", () => {
		const template = makeTemplate();
		expect(moveStage(template, "missing", 1)).toBe(template);
		expect(moveStage(template, "stage-1", -1)).toBe(template);
		expect(moveStage(template, "stage-2", 1)).toBe(template);
		const moved = moveStage(template, "stage-1", 1);
		expect(moved.stages.map((s) => s.id)).toEqual(["stage-2", "stage-1"]);
		expect(moveStage(moved, "stage-1", -1).stages.map((s) => s.id)).toEqual([
			"stage-1",
			"stage-2",
		]);
	});

	test("moveTemplateItem validates and reorders in stages mode", () => {
		const template = makeTemplate();
		expect(moveTemplateItem(template, "missing", "stage-1", 0)).toBe(template);
		expect(moveTemplateItem(template, "item-1", undefined, 0)).toBe(template);
		expect(moveTemplateItem(template, "item-1", "nope", 0)).toBe(template);

		const within = moveTemplateItem(template, "item-1", "stage-1", 1);
		expect(within.items.map((i) => i.id)).toEqual([
			"item-2",
			"item-1",
			"item-3",
		]);

		const across = moveTemplateItem(template, "item-1", "stage-2", 99);
		expect(across.items.map((i) => i.id)).toEqual([
			"item-2",
			"item-3",
			"item-1",
		]);
		expect(across.items.find((i) => i.id === "item-1")!.stageId).toBe(
			"stage-2",
		);

		const clampedLow = moveTemplateItem(template, "item-2", "stage-1", -5);
		expect(clampedLow.items.map((i) => i.id)).toEqual([
			"item-2",
			"item-1",
			"item-3",
		]);

		const emptyStage = {
			...template,
			stages: [...template.stages, { id: "stage-3", name: "Stage 3" }],
		};
		const intoEmpty = moveTemplateItem(emptyStage, "item-1", "stage-3", 0);
		expect(intoEmpty.items.at(-1)!.id).toBe("item-1");
		expect(intoEmpty.items.at(-1)!.stageId).toBe("stage-3");
	});

	test("moveTemplateItem reorders queue and dag items", () => {
		const queue = makeQueueTemplate();
		const moved = moveTemplateItem(queue, "q-1", undefined, 1);
		expect(moved.items.map((i) => i.id)).toEqual(["q-2", "q-1"]);
		expect(
			moveTemplateItem(queue, "q-2", undefined, -1).items.map((i) => i.id),
		).toEqual(["q-2", "q-1"]);
		expect(
			moveTemplateItem(queue, "q-2", undefined, 99).items.map((i) => i.id),
		).toEqual(["q-1", "q-2"]);
		const dag = makeDagTemplate();
		expect(
			moveTemplateItem(dag, "d-1", undefined, 3).items.map((i) => i.id),
		).toEqual(["d-2", "d-3", "d-4", "d-1"]);
	});

	test("addStage / removeStage", () => {
		const template = makeTemplate();
		const added = addStage(template, { id: "stage-3", name: "Stage 3" });
		expect(added.stages.map((s) => s.id)).toEqual([
			"stage-1",
			"stage-2",
			"stage-3",
		]);
		const removed = removeStage(added, "stage-2");
		expect(removed.stages.map((s) => s.id)).toEqual(["stage-1", "stage-3"]);
		expect(removed.items.map((i) => i.id)).toEqual(["item-1", "item-2"]);
	});

	test("addTemplateItem assigns stage only when given", () => {
		const template = makeQueueTemplate();
		const withStage = addTemplateItem(
			template,
			{ id: "q-3", title: "Three", description: "", dependsOn: ["q-1"] },
			"stage-1",
		);
		expect(withStage.items.at(-1)).toMatchObject({
			id: "q-3",
			stageId: "stage-1",
			dependsOn: [],
		});
		const withoutStage = addTemplateItem(
			template,
			{ id: "q-4", title: "Four", description: "", dependsOn: ["q-1"] },
			undefined,
		);
		expect(withoutStage.items.at(-1)).not.toHaveProperty("stageId");
		expect(withoutStage.items.at(-1)!.dependsOn).toEqual([]);
	});

	test("removeTemplateItem removes dependents references", () => {
		const dag = makeDagTemplate();
		const removed = removeTemplateItem(dag, "d-2");
		expect(removed.items.map((i) => i.id)).toEqual(["d-1", "d-3", "d-4"]);
		expect(removed.items.find((i) => i.id === "d-4")!.dependsOn).toEqual([
			"d-3",
		]);
		expect(removed.items.find((i) => i.id === "d-1")!.dependsOn).toEqual([]);
	});

	test("replaceTemplateItem replaces only the matching item", () => {
		const template = makeDagTemplate();
		const replacement = {
			...template.items[1]!,
			title: "Renamed",
			dependsOn: ["d-1"],
		};
		const next = replaceTemplateItem(template, replacement);
		expect(next.items[1]).toEqual(replacement);
		expect(next.items[1]).not.toBe(replacement);
		expect(next.items[0]).toBe(template.items[0]);
	});

	test("renameStage renames only the matching stage", () => {
		const template = makeTemplate();
		const next = renameStage(template, "stage-2", "Renamed");
		expect(next.stages).toEqual([
			{ id: "stage-1", name: "Stage 1" },
			{ id: "stage-2", name: "Renamed" },
		]);
	});

	test("setTemplateSequenceMode converts between modes", () => {
		const queue = makeQueueTemplate({
			items: [
				{ id: "q-1", title: "One", description: "", dependsOn: ["x"] },
				{ id: "q-2", title: "Two", description: "", dependsOn: [] },
			],
		});
		const toStages = setTemplateSequenceMode(queue, "stages", seqIds("s"));
		expect(toStages.sequenceMode).toBe("stages");
		expect(toStages.stages).toEqual([{ id: "s-1", name: "Stage 1" }]);
		expect(
			toStages.items.every(
				(i) => i.stageId === "s-1" && i.dependsOn.length === 0,
			),
		).toBe(true);

		const stagesToStages = setTemplateSequenceMode(
			makeTemplate(),
			"stages",
			seqIds("unused"),
		);
		expect(stagesToStages.stages).toHaveLength(2);
		expect(stagesToStages.items[0]!.stageId).toBe("stage-1");

		const toQueue = setTemplateSequenceMode(
			makeTemplate(),
			"queue",
			seqIds("unused"),
		);
		expect(toQueue.sequenceMode).toBe("queue");
		expect(toQueue.stages).toEqual([]);
		expect(
			toQueue.items.every((i) => !("stageId" in i) && i.dependsOn.length === 0),
		).toBe(true);

		const toDag = setTemplateSequenceMode(
			makeTemplate(),
			"dag",
			seqIds("unused"),
		);
		expect(toDag.sequenceMode).toBe("dag");
		expect(toDag.stages).toEqual([]);
		expect(toDag.items.every((i) => !("stageId" in i))).toBe(true);
	});

	test("field helpers handle add, update, and clear", () => {
		const item = { id: "i", title: "T", description: "", dependsOn: [] };
		const estimated = withEstimate(item, 10);
		expect(estimated.estimateMinutes).toBe(10);
		expect(withEstimate(estimated, undefined)).not.toHaveProperty(
			"estimateMinutes",
		);

		const template = makeTemplate();
		const rule = {
			frequency: "daily" as const,
			startDate: "2026-01-01",
			timeOfDay: "09:00",
		};
		expect(setTemplateRecurrence(template, rule).recurrence).toEqual(rule);
		expect(
			setTemplateRecurrence(setTemplateRecurrence(template, rule), undefined),
		).not.toHaveProperty("recurrence");

		expect(setTemplateProject(template, "p1").projectId).toBe("p1");
		const withProject = setTemplateProject(template, "p1");
		expect(setTemplateProject(withProject, "")).not.toHaveProperty("projectId");
	});

	test("instantiateChecklist snapshot is independent of the template", () => {
		const template = makeTemplate();
		const checklist = instantiateChecklist(template);
		template.items[0]!.title = "Mutated";
		expect(checklist.items[0]!.title).toBe("First");
	});
});
