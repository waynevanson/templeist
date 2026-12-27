import { describe, expect, test } from "vitest";
import {
	makeChecklist,
	makeDagTemplate,
	makeRun,
	makeState,
	makeTask,
	makeTemplate,
	makeTemplateItem,
	NOW,
	seqIds,
} from "../test/fixtures";
import { instantiateChecklist } from "./checklists";
import {
	addTemplate,
	addTemplateItem,
	createEmptyTemplate,
	deleteTemplate,
	moveTemplateItem,
	removeTemplateItem,
	replaceTemplateItem,
	setTemplateProject,
	updateTemplate,
} from "./templates";

describe("createEmptyTemplate", () => {
	test("creates a template with one empty item", () => {
		const template = createEmptyTemplate(NOW, seqIds("e"));
		expect(template).toEqual({
			id: "e-2",
			name: "",
			description: "",
			items: [{ id: "e-1", title: "", description: "", dependsOn: [] }],
			createdAt: NOW,
			updatedAt: NOW,
		});
	});
});

describe("addTemplate / updateTemplate / deleteTemplate", () => {
	test("addTemplate validates and rejects duplicate ids", () => {
		const template = makeTemplate();
		expect(addTemplate(makeState(), template)).toEqual({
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
	test("moveTemplateItem validates and reorders with clamping", () => {
		const template = makeTemplate();
		expect(moveTemplateItem(template, "missing", 0)).toBe(template);
		expect(
			moveTemplateItem(template, "item-1", 1).items.map((i) => i.id),
		).toEqual(["item-2", "item-1", "item-3"]);
		expect(
			moveTemplateItem(template, "item-1", 99).items.map((i) => i.id),
		).toEqual(["item-2", "item-3", "item-1"]);
		expect(
			moveTemplateItem(template, "item-2", -5).items.map((i) => i.id),
		).toEqual(["item-2", "item-1", "item-3"]);
		const dag = makeDagTemplate();
		expect(moveTemplateItem(dag, "d-1", 3).items.map((i) => i.id)).toEqual([
			"d-2",
			"d-3",
			"d-4",
			"d-1",
		]);
	});

	test("addTemplateItem appends and resets dependencies", () => {
		const template = makeTemplate();
		const next = addTemplateItem(
			template,
			makeTemplateItem({ id: "item-4", title: "Four", dependsOn: ["item-1"] }),
		);
		expect(next.items.at(-1)).toEqual({
			id: "item-4",
			title: "Four",
			description: "",
			dependsOn: [],
		});
	});

	test("removeTemplateItem removes dependent references", () => {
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
		expect(next.items[1]!.dependsOn).not.toBe(replacement.dependsOn);
		expect(next.items[0]).toBe(template.items[0]);
	});

	test("setTemplateProject sets and clears projectId", () => {
		const template = makeTemplate();
		const withProject = setTemplateProject(template, "p1");
		expect(withProject.projectId).toBe("p1");
		expect(setTemplateProject(withProject, "")).not.toHaveProperty("projectId");
	});

	test("instantiateChecklist snapshot is independent of the template", () => {
		const template = makeTemplate();
		const checklist = instantiateChecklist(template);
		template.items[0]!.title = "Mutated";
		expect(checklist.items[0]!.title).toBe("First");
	});
});
