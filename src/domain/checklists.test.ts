import { describe, expect, test } from "vitest";
import {
	makeChecklist,
	makeChecklistItem,
	makeDagTemplate,
	makeTemplate,
	makeTemplateItem,
	NOW,
} from "../test/fixtures";
import {
	applyChecklistItemAction,
	checklistProgress,
	deriveAvailability,
	instantiateChecklist,
	isTerminalStatus,
	runStatus,
	syncChecklistFromTemplate,
	validateTemplate,
} from "./checklists";

describe("isTerminalStatus", () => {
	test("treats done and skipped as terminal", () => {
		expect(isTerminalStatus("done")).toBe(true);
		expect(isTerminalStatus("skipped")).toBe(true);
		expect(isTerminalStatus("todo")).toBe(false);
		expect(isTerminalStatus("in_progress")).toBe(false);
	});
});

describe("validateTemplate", () => {
	test("accepts a valid DAG template", () => {
		expect(validateTemplate(makeTemplate()).ok).toBe(true);
		expect(validateTemplate(makeDagTemplate()).ok).toBe(true);
	});

	test("rejects missing/blank names and empty items", () => {
		expect(validateTemplate(makeTemplate({ name: " " }))).toEqual({
			ok: false,
			error: "Template name is required.",
		});
		expect(validateTemplate(makeTemplate({ items: [] }))).toEqual({
			ok: false,
			error: "Add at least one item.",
		});
	});

	test("rejects blank titles and duplicate item ids", () => {
		expect(
			validateTemplate(
				makeTemplate({
					items: [
						makeTemplateItem({ id: "a", title: "A" }),
						makeTemplateItem({ id: "b", title: "" }),
					],
				}),
			),
		).toEqual({ ok: false, error: "Every item needs a title." });
		expect(
			validateTemplate(
				makeTemplate({
					items: [
						makeTemplateItem({ id: "a", title: "A" }),
						makeTemplateItem({ id: "a", title: "B" }),
					],
				}),
			),
		).toEqual({ ok: false, error: "Item ids must be unique." });
	});

	test("validates DAG dependencies for missing links, self-links, and cycles", () => {
		expect(
			validateTemplate(
				makeTemplate({
					items: [makeTemplateItem({ id: "a", dependsOn: ["missing"] })],
				}),
			),
		).toEqual({
			ok: false,
			error: "Dependency refers to a missing item.",
		});
		expect(
			validateTemplate(
				makeTemplate({
					items: [makeTemplateItem({ id: "a", dependsOn: ["a"] })],
				}),
			),
		).toEqual({ ok: false, error: "An item cannot depend on itself." });
		expect(
			validateTemplate(
				makeTemplate({
					items: [
						makeTemplateItem({ id: "a", dependsOn: ["b"] }),
						makeTemplateItem({ id: "b", dependsOn: ["a"] }),
					],
				}),
			),
		).toEqual({ ok: false, error: "Dependencies must not form a cycle." });
	});
});

describe("instantiateChecklist and syncChecklistFromTemplate", () => {
	test("instantiates a checklist with independent item copies", () => {
		const template = makeTemplate({
			items: [
				makeTemplateItem({
					id: "a",
					title: "A",
					description: "Desc",
					dependsOn: ["b"],
				}),
				makeTemplateItem({ id: "b", title: "B" }),
			],
		});
		const checklist = instantiateChecklist(template);
		expect(checklist).toEqual({
			templateId: "tpl-1",
			templateName: "Release",
			frozen: false,
			items: [
				{
					id: "a",
					title: "A",
					description: "Desc",
					dependsOn: ["b"],
					status: "todo",
					notes: "",
				},
				{
					id: "b",
					title: "B",
					description: "",
					dependsOn: [],
					status: "todo",
					notes: "",
				},
			],
		});
		template.items[0]!.title = "Mutated";
		template.items[0]!.dependsOn.push("x");
		expect(checklist.items[0]!.title).toBe("A");
		expect(checklist.items[0]!.dependsOn).toEqual(["b"]);
	});

	test("syncs live checklists and preserves notes by item id", () => {
		const checklist = makeChecklist({
			items: [
				makeChecklistItem({ id: "a", notes: "Keep me" }),
				makeChecklistItem({ id: "old", notes: "Removed" }),
			],
		});
		const template = makeTemplate({
			name: "Renamed",
			items: [
				makeTemplateItem({ id: "a", title: "A2", dependsOn: ["b"] }),
				makeTemplateItem({ id: "b", title: "B2" }),
			],
		});
		const synced = syncChecklistFromTemplate(checklist, template);
		expect(synced.templateName).toBe("Renamed");
		expect(synced.items).toEqual([
			{
				id: "a",
				title: "A2",
				description: "",
				dependsOn: ["b"],
				status: "todo",
				notes: "Keep me",
			},
			{
				id: "b",
				title: "B2",
				description: "",
				dependsOn: [],
				status: "todo",
				notes: "",
			},
		]);
		expect(synced.frozen).toBe(false);
	});

	test("does not sync frozen or unrelated checklists", () => {
		const frozen = makeChecklist({ frozen: true });
		expect(syncChecklistFromTemplate(frozen, makeTemplate())).toBe(frozen);
		const unrelated = makeChecklist({ templateId: "other" });
		expect(syncChecklistFromTemplate(unrelated, makeTemplate())).toBe(
			unrelated,
		);
	});
});

describe("deriveAvailability", () => {
	test("unlocks items whose dependencies are all terminal", () => {
		const checklist = makeChecklist({
			items: [
				makeChecklistItem({ id: "root" }),
				makeChecklistItem({ id: "child", dependsOn: ["root"] }),
				makeChecklistItem({ id: "join", dependsOn: ["done", "skip"] }),
				makeChecklistItem({ id: "done", status: "done" }),
				makeChecklistItem({ id: "skip", status: "skipped" }),
				makeChecklistItem({
					id: "active",
					status: "in_progress",
					dependsOn: ["done"],
				}),
				makeChecklistItem({
					id: "blocked",
					dependsOn: ["root", "done"],
				}),
			],
		});
		expect(deriveAvailability(checklist)).toEqual({
			root: "ready",
			child: "locked",
			join: "ready",
			done: "locked",
			skip: "locked",
			active: "locked",
			blocked: "locked",
		});
	});

	test("unlocks a child once its dependency resolves", () => {
		const checklist = makeChecklist({
			items: [
				makeChecklistItem({ id: "root", status: "done" }),
				makeChecklistItem({ id: "child", dependsOn: ["root"] }),
			],
		});
		expect(deriveAvailability(checklist)).toEqual({
			root: "locked",
			child: "ready",
		});
	});
});

describe("progress and status", () => {
	test("counts resolved items and detects completion", () => {
		const checklist = makeChecklist({
			items: [
				makeChecklistItem({ id: "a", status: "done" }),
				makeChecklistItem({ id: "b", status: "skipped" }),
				makeChecklistItem({ id: "c" }),
			],
		});
		expect(checklistProgress(checklist)).toEqual({ total: 3, resolved: 2 });
		expect(runStatus(checklist)).toBe("active");
		const completed = makeChecklist({
			items: [
				makeChecklistItem({ id: "a", status: "done" }),
				makeChecklistItem({ id: "b", status: "skipped" }),
			],
		});
		expect(runStatus(completed)).toBe("completed");
	});
});

describe("applyChecklistItemAction", () => {
	function sample() {
		return makeChecklist({
			items: [
				makeChecklistItem({ id: "a", status: "todo" }),
				makeChecklistItem({ id: "b", status: "todo", dependsOn: ["a"] }),
				makeChecklistItem({ id: "done", status: "done" }),
				makeChecklistItem({ id: "active", status: "in_progress" }),
				makeChecklistItem({ id: "skipped", status: "skipped" }),
			],
		});
	}

	test("starts, pauses, completes, and skips valid transitions", () => {
		const checklist = sample();
		const started = applyChecklistItemAction(
			checklist,
			{ type: "start", itemId: "a" },
			NOW,
		);
		expect(started.ok).toBe(true);
		if (!started.ok) return;
		expect(started.value.items[0]).toMatchObject({
			id: "a",
			status: "in_progress",
			startedAt: NOW,
		});
		expect(started.value.frozen).toBe(true);
		expect(started.value.items[1]).toBe(checklist.items[1]);

		const paused = applyChecklistItemAction(
			started.value,
			{ type: "pause", itemId: "a" },
			NOW,
		);
		expect(paused.ok).toBe(true);
		if (!paused.ok) return;
		expect(paused.value.items[0]).toMatchObject({ id: "a", status: "todo" });
		expect(paused.value.items[0]).not.toHaveProperty("startedAt");
		expect(paused.value.frozen).toBe(true);

		const completed = applyChecklistItemAction(
			started.value,
			{ type: "complete", itemId: "a" },
			NOW,
		);
		expect(completed.ok).toBe(true);
		if (completed.ok) {
			expect(completed.value.items[0]).toMatchObject({
				status: "done",
				completedAt: NOW,
			});
			expect(completed.value.items[0]).not.toHaveProperty("startedAt");
		}

		const skipped = applyChecklistItemAction(
			started.value,
			{ type: "skip", itemId: "a" },
			NOW,
		);
		expect(skipped.ok).toBe(true);
		if (skipped.ok) {
			expect(skipped.value.items[0]).toMatchObject({
				status: "skipped",
				completedAt: NOW,
			});
		}

		const directComplete = applyChecklistItemAction(
			checklist,
			{ type: "complete", itemId: "a" },
			NOW,
		);
		expect(directComplete.ok).toBe(true);
		if (directComplete.ok) {
			expect(directComplete.value.items[0]!.status).toBe("done");
			expect(directComplete.value.frozen).toBe(true);
		}

		const directSkip = applyChecklistItemAction(
			checklist,
			{ type: "skip", itemId: "a" },
			NOW,
		);
		expect(directSkip.ok).toBe(true);
		if (directSkip.ok) {
			expect(directSkip.value.items[0]!.status).toBe("skipped");
		}

		const completedActive = applyChecklistItemAction(
			checklist,
			{ type: "complete", itemId: "active" },
			NOW,
		);
		expect(completedActive.ok).toBe(true);
		const skippedActive = applyChecklistItemAction(
			checklist,
			{ type: "skip", itemId: "active" },
			NOW,
		);
		expect(skippedActive.ok).toBe(true);

		const pausedActive = applyChecklistItemAction(
			checklist,
			{ type: "pause", itemId: "active" },
			NOW,
		);
		expect(pausedActive.ok).toBe(true);
		if (pausedActive.ok) {
			expect(pausedActive.value.items[3]).toMatchObject({
				status: "todo",
				id: "active",
			});
		}
	});

	test("rejects invalid actions", () => {
		const checklist = sample();
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "start", itemId: "missing" },
				NOW,
			),
		).toEqual({ ok: false, error: "Item not found." });
		expect(
			applyChecklistItemAction(checklist, { type: "start", itemId: "b" }, NOW),
		).toEqual({ ok: false, error: "Item is locked." });
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "start", itemId: "done" },
				NOW,
			),
		).toEqual({ ok: false, error: "Only todo items can be started." });
		expect(
			applyChecklistItemAction(checklist, { type: "pause", itemId: "a" }, NOW),
		).toEqual({
			ok: false,
			error: "Only in-progress items can be paused.",
		});
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "complete", itemId: "b" },
				NOW,
			),
		).toEqual({ ok: false, error: "Item is locked." });
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "complete", itemId: "done" },
				NOW,
			),
		).toEqual({ ok: false, error: "Item is already resolved." });
		expect(
			applyChecklistItemAction(checklist, { type: "skip", itemId: "b" }, NOW),
		).toEqual({ ok: false, error: "Item is locked." });
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "skip", itemId: "skipped" },
				NOW,
			),
		).toEqual({ ok: false, error: "Item is already resolved." });
	});

	test("pause preserves the frozen flag", () => {
		const frozen = makeChecklist({
			frozen: true,
			items: [makeChecklistItem({ id: "a", status: "in_progress" })],
		});
		const paused = applyChecklistItemAction(
			frozen,
			{ type: "pause", itemId: "a" },
			NOW,
		);
		expect(paused.ok && paused.value.frozen).toBe(true);
	});
});
