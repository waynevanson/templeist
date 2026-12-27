import { describe, expect, test } from "vitest";
import {
	makeChecklist,
	makeChecklistItem,
	makeDagTemplate,
	makeQueueTemplate,
	makeTemplate,
	NOW,
} from "../test/fixtures";
import {
	applyChecklistItemAction,
	checklistProgress,
	deriveAvailability,
	instantiateChecklist,
	runStatus,
	syncChecklistFromTemplate,
	validateTemplate,
} from "./checklists";

describe("validateTemplate", () => {
	test("accepts valid templates in every mode", () => {
		expect(validateTemplate(makeTemplate()).ok).toBe(true);
		expect(validateTemplate(makeQueueTemplate()).ok).toBe(true);
		expect(validateTemplate(makeDagTemplate()).ok).toBe(true);
		expect(
			validateTemplate(
				makeTemplate({
					id: "t",
					name: "T",
					items: makeTemplate().items.map((i) => ({ ...i, dependsOn: [] })),
				}),
			).ok,
		).toBe(true);
	});

	test("rejects missing/blank names and empty items", () => {
		expect(validateTemplate(makeTemplate({ name: "  " }))).toEqual({
			ok: false,
			error: "Template name is required.",
		});
		expect(validateTemplate(makeTemplate({ items: [] }))).toEqual({
			ok: false,
			error: "Add at least one item.",
		});
		expect(
			validateTemplate(
				makeTemplate({
					items: [
						{
							id: "i",
							title: " ",
							description: "",
							dependsOn: [],
							stageId: "stage-1",
						},
					],
				}),
			),
		).toEqual({
			ok: false,
			error: "Every item needs a title.",
		});
	});

	test("rejects duplicate item ids and invalid estimates", () => {
		const item = makeTemplate().items[0]!;
		expect(
			validateTemplate(
				makeTemplate({ items: [item, { ...item, title: "Other" }] }),
			),
		).toEqual({
			ok: false,
			error: "Item ids must be unique.",
		});
		expect(
			validateTemplate(
				makeTemplate({ items: [{ ...item, estimateMinutes: 0 }] }),
			),
		).toEqual({
			ok: false,
			error: "Estimate must be a positive whole number.",
		});
	});

	test("validates stages mode references", () => {
		const base = makeTemplate();
		expect(
			validateTemplate({
				...base,
				stages: [],
				items: base.items.map((i) => ({ ...i, stageId: undefined })),
			}),
		).toEqual({
			ok: false,
			error: "Add at least one stage.",
		});
		expect(
			validateTemplate({ ...base, stages: [{ id: "stage-1", name: " " }] }),
		).toEqual({
			ok: false,
			error: "Every stage needs a name.",
		});
		expect(
			validateTemplate({
				...base,
				stages: [...base.stages, { id: "stage-1", name: "Dup" }],
			}),
		).toEqual({
			ok: false,
			error: "Stage ids must be unique.",
		});
		expect(
			validateTemplate({
				...base,
				items: base.items.map((i) => ({ ...i, stageId: undefined })),
			}),
		).toEqual({
			ok: false,
			error: "Every item must belong to a stage.",
		});
		expect(
			validateTemplate({
				...base,
				items: base.items.map((i) => ({ ...i, stageId: "missing" })),
			}),
		).toEqual({
			ok: false,
			error: "Item refers to a missing stage.",
		});
		expect(
			validateTemplate({
				...base,
				items: base.items.map((i, n) =>
					n === 0 ? { ...i, dependsOn: ["item-2"] } : i,
				),
			}),
		).toEqual({
			ok: false,
			error: "Dependencies are only allowed in DAG mode.",
		});
	});

	test("validates queue mode", () => {
		const queue = makeQueueTemplate();
		expect(
			validateTemplate({ ...queue, stages: [{ id: "s", name: "S" }] }),
		).toEqual({
			ok: false,
			error: "Stages are only allowed in stages mode.",
		});
		expect(
			validateTemplate({
				...queue,
				items: queue.items.map((i, n) =>
					n === 0 ? { ...i, stageId: "s" } : i,
				),
			}),
		).toEqual({
			ok: false,
			error: "Stage assignment is only allowed in stages mode.",
		});
		expect(
			validateTemplate({
				...queue,
				items: queue.items.map((i, n) =>
					n === 1 ? { ...i, dependsOn: ["q-1"] } : i,
				),
			}),
		).toEqual({
			ok: false,
			error: "Dependencies are only allowed in DAG mode.",
		});
	});

	test("validates DAG mode", () => {
		const dag = makeDagTemplate();
		expect(
			validateTemplate({ ...dag, stages: [{ id: "s", name: "S" }] }),
		).toEqual({
			ok: false,
			error: "Stages are only allowed in stages mode.",
		});
		expect(
			validateTemplate({
				...dag,
				items: dag.items.map((i, n) => (n === 0 ? { ...i, stageId: "s" } : i)),
			}),
		).toEqual({
			ok: false,
			error: "Stage assignment is only allowed in stages mode.",
		});
		expect(
			validateTemplate({
				...dag,
				items: dag.items.map((i, n) =>
					n === 0 ? { ...i, dependsOn: ["missing"] } : i,
				),
			}),
		).toEqual({
			ok: false,
			error: "Dependency refers to a missing item.",
		});
		expect(
			validateTemplate({
				...dag,
				items: dag.items.map((i, n) =>
					n === 0 ? { ...i, dependsOn: ["d-1"] } : i,
				),
			}),
		).toEqual({
			ok: false,
			error: "An item cannot depend on itself.",
		});
		expect(
			validateTemplate({
				...dag,
				items: [
					{ id: "a", title: "A", description: "", dependsOn: ["b"] },
					{ id: "b", title: "B", description: "", dependsOn: ["a"] },
				],
			}),
		).toEqual({ ok: false, error: "Dependencies must not form a cycle." });
	});

	test("validates recurrence", () => {
		const template = makeTemplate();
		expect(
			validateTemplate({
				...template,
				recurrence: {
					frequency: "daily",
					startDate: "nope",
					timeOfDay: "09:00",
				},
			}),
		).toEqual({
			ok: false,
			error: "Schedule start date is invalid.",
		});
		expect(
			validateTemplate({
				...template,
				recurrence: {
					frequency: "daily",
					startDate: "2026-01-01",
					timeOfDay: "9am",
				},
			}),
		).toEqual({
			ok: false,
			error: "Schedule time is invalid.",
		});
		expect(
			validateTemplate({
				...template,
				recurrence: {
					frequency: "weekly",
					startDate: "2026-01-01",
					timeOfDay: "09:30",
				},
			}).ok,
		).toBe(true);
	});
});

describe("instantiate and sync", () => {
	test("instantiates a checklist with optional fields", () => {
		const template = makeTemplate({
			items: [
				{
					id: "a",
					title: "A",
					description: "Desc",
					estimateMinutes: 15,
					stageId: "stage-1",
					dependsOn: [],
				},
			],
			stages: [{ id: "stage-1", name: "One" }],
		});
		const checklist = instantiateChecklist(template);
		expect(checklist).toMatchObject({
			templateId: "tpl-1",
			frozen: false,
			sequenceMode: "stages",
		});
		expect(checklist.items[0]).toEqual({
			id: "a",
			title: "A",
			description: "Desc",
			estimateMinutes: 15,
			stageId: "stage-1",
			dependsOn: [],
			status: "todo",
			notes: "",
		});
		expect(
			instantiateChecklist(
				makeQueueTemplate({
					items: [{ id: "q", title: "Q", description: "", dependsOn: [] }],
				}),
			).items[0],
		).toEqual({
			id: "q",
			title: "Q",
			description: "",
			dependsOn: [],
			status: "todo",
			notes: "",
		});
	});

	test("syncs unfrozen linked checklists and preserves notes", () => {
		const checklist = makeChecklist({
			items: [
				makeChecklistItem({
					id: "item-1",
					notes: "keep me",
					stageId: "stage-1",
				}),
				makeChecklistItem({
					id: "removed",
					notes: "drop me",
					stageId: "stage-1",
				}),
			],
		});
		const template = makeTemplate({
			name: "Updated",
			items: [
				{
					id: "item-1",
					title: "New title",
					description: "",
					dependsOn: [],
					stageId: "stage-1",
				},
				{
					id: "item-new",
					title: "New item",
					description: "",
					dependsOn: [],
					stageId: "stage-1",
					estimateMinutes: 5,
				},
			],
			stages: [{ id: "stage-1", name: "Only" }],
		});
		const synced = syncChecklistFromTemplate(checklist, template);
		expect(synced.templateName).toBe("Updated");
		expect(synced.items.map((i) => i.id)).toEqual(["item-1", "item-new"]);
		expect(synced.items[0]!.title).toBe("New title");
		expect(synced.items[0]!.notes).toBe("keep me");
		expect(synced.items[1]!.notes).toBe("");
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
	test("stages mode unlocks the first unresolved stage", () => {
		const checklist = makeChecklist();
		expect(deriveAvailability(checklist)).toEqual({
			"item-1": "ready",
			"item-2": "ready",
			"item-3": "locked",
		});
		const firstDone = makeChecklist({
			items: [
				makeChecklistItem({ id: "item-1", stageId: "stage-1", status: "done" }),
				makeChecklistItem({
					id: "item-2",
					stageId: "stage-1",
					status: "in_progress",
				}),
				makeChecklistItem({ id: "item-3", stageId: "stage-2" }),
			],
		});
		expect(deriveAvailability(firstDone)).toEqual({
			"item-1": "locked",
			"item-2": "locked",
			"item-3": "locked",
		});
		const stageOneComplete = makeChecklist({
			items: [
				makeChecklistItem({ id: "item-1", stageId: "stage-1", status: "done" }),
				makeChecklistItem({
					id: "item-2",
					stageId: "stage-1",
					status: "skipped",
				}),
				makeChecklistItem({ id: "item-3", stageId: "stage-2" }),
			],
		});
		expect(deriveAvailability(stageOneComplete)).toEqual({
			"item-1": "locked",
			"item-2": "locked",
			"item-3": "ready",
		});
		const allDone = makeChecklist({
			items: [
				makeChecklistItem({ id: "item-1", stageId: "stage-1", status: "done" }),
				makeChecklistItem({ id: "item-2", stageId: "stage-1", status: "done" }),
				makeChecklistItem({ id: "item-3", stageId: "stage-2", status: "done" }),
			],
		});
		expect(deriveAvailability(allDone)).toEqual({
			"item-1": "locked",
			"item-2": "locked",
			"item-3": "locked",
		});
	});

	test("queue mode unlocks one item at a time", () => {
		const checklist = makeChecklist({
			sequenceMode: "queue",
			stages: [],
			items: [
				makeChecklistItem({ id: "q-1" }),
				makeChecklistItem({ id: "q-2" }),
				makeChecklistItem({ id: "q-3" }),
			],
		});
		expect(deriveAvailability(checklist)).toEqual({
			"q-1": "ready",
			"q-2": "locked",
			"q-3": "locked",
		});
		const active = makeChecklist({
			sequenceMode: "queue",
			stages: [],
			items: [
				makeChecklistItem({ id: "q-1", status: "in_progress" }),
				makeChecklistItem({ id: "q-2" }),
			],
		});
		expect(deriveAvailability(active)).toEqual({
			"q-1": "locked",
			"q-2": "locked",
		});
		const allDone = makeChecklist({
			sequenceMode: "queue",
			stages: [],
			items: [makeChecklistItem({ id: "q-1", status: "done" })],
		});
		expect(deriveAvailability(allDone)).toEqual({ "q-1": "locked" });
		const second = makeChecklist({
			sequenceMode: "queue",
			stages: [],
			items: [
				makeChecklistItem({ id: "q-1", status: "skipped" }),
				makeChecklistItem({ id: "q-2" }),
			],
		});
		expect(deriveAvailability(second)).toEqual({
			"q-1": "locked",
			"q-2": "ready",
		});
	});

	test("dag mode unlocks items whose dependencies are resolved", () => {
		const checklist = instantiateChecklist(makeDagTemplate());
		expect(deriveAvailability(checklist)).toEqual({
			"d-1": "ready",
			"d-2": "locked",
			"d-3": "locked",
			"d-4": "locked",
		});
		const rootDone = {
			...checklist,
			items: checklist.items.map((i) =>
				i.id === "d-1" ? { ...i, status: "done" as const } : i,
			),
		};
		expect(deriveAvailability(rootDone)).toEqual({
			"d-1": "locked",
			"d-2": "ready",
			"d-3": "ready",
			"d-4": "locked",
		});
		const branchesDone = {
			...checklist,
			items: checklist.items.map((i) =>
				i.id === "d-2" || i.id === "d-3"
					? { ...i, status: "done" as const }
					: i.id === "d-1"
						? { ...i, status: "done" as const }
						: i,
			),
		};
		expect(deriveAvailability(branchesDone)["d-4"]).toBe("ready");
		const activeRoot = {
			...checklist,
			items: checklist.items.map((i) =>
				i.id === "d-1" ? { ...i, status: "in_progress" as const } : i,
			),
		};
		expect(deriveAvailability(activeRoot)["d-2"]).toBe("locked");
	});
});

describe("progress and status", () => {
	test("counts resolved items and detects completion", () => {
		const checklist = makeChecklist();
		expect(checklistProgress(checklist)).toEqual({ total: 3, resolved: 0 });
		expect(runStatus(checklist)).toBe("active");
		const done = {
			...checklist,
			items: checklist.items.map((i) => ({
				...i,
				status: i.id === "item-3" ? ("done" as const) : ("skipped" as const),
			})),
		};
		expect(checklistProgress(done)).toEqual({ total: 3, resolved: 3 });
		expect(runStatus(done)).toBe("completed");
	});
});

describe("applyChecklistItemAction", () => {
	test("starts, pauses, completes, and skips items with valid transitions", () => {
		const checklist = makeChecklist();
		const started = applyChecklistItemAction(
			checklist,
			{ type: "start", itemId: "item-1" },
			NOW,
		);
		expect(started.ok).toBe(true);
		if (!started.ok) return;
		expect(started.value.frozen).toBe(true);
		expect(started.value.items[0]).toMatchObject({
			status: "in_progress",
			startedAt: NOW,
		});
		const paused = applyChecklistItemAction(
			started.value,
			{ type: "pause", itemId: "item-1" },
			NOW,
		);
		expect(paused.ok && paused.value.items[0]?.status).toBe("todo");
		if (paused.ok) expect(paused.value.items[0]?.startedAt).toBeUndefined();

		const directDone = applyChecklistItemAction(
			checklist,
			{ type: "complete", itemId: "item-1" },
			NOW,
		);
		expect(directDone.ok && directDone.value.items[0]).toMatchObject({
			status: "done",
			completedAt: NOW,
		});
		if (directDone.ok)
			expect(directDone.value.items[0]?.startedAt).toBeUndefined();

		const completed = applyChecklistItemAction(
			started.value,
			{ type: "complete", itemId: "item-1" },
			NOW,
		);
		expect(completed.ok && completed.value.items[0]).toMatchObject({
			status: "done",
			completedAt: NOW,
		});
		if (completed.ok)
			expect(completed.value.items[0]?.startedAt).toBeUndefined();

		const skipped = applyChecklistItemAction(
			started.value,
			{ type: "skip", itemId: "item-1" },
			NOW,
		);
		expect(skipped.ok && skipped.value.items[0]).toMatchObject({
			status: "skipped",
			completedAt: NOW,
		});
		if (skipped.ok) expect(skipped.value.items[0]?.startedAt).toBeUndefined();

		const skipDirect = applyChecklistItemAction(
			checklist,
			{ type: "skip", itemId: "item-2" },
			NOW,
		);
		expect(skipDirect.ok && skipDirect.value.items[1]?.status).toBe("skipped");
		const untouched =
			started.ok &&
			applyChecklistItemAction(
				started.value,
				{ type: "pause", itemId: "item-1" },
				NOW,
			);
		expect(untouched).toBeTruthy();
		const earlierFrozen = applyChecklistItemAction(
			{ ...checklist, frozen: false },
			{ type: "pause", itemId: "item-1" },
			NOW,
		);
		expect(earlierFrozen.ok).toBe(false);
	});

	test("rejects invalid actions", () => {
		const checklist = makeChecklist();
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "start", itemId: "missing" },
				NOW,
			),
		).toEqual({
			ok: false,
			error: "Item not found.",
		});
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "start", itemId: "item-3" },
				NOW,
			),
		).toEqual({
			ok: false,
			error: "Item is locked.",
		});
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "complete", itemId: "item-3" },
				NOW,
			),
		).toEqual({
			ok: false,
			error: "Item is locked.",
		});
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "skip", itemId: "item-3" },
				NOW,
			),
		).toEqual({
			ok: false,
			error: "Item is locked.",
		});
		expect(
			applyChecklistItemAction(
				checklist,
				{ type: "pause", itemId: "item-1" },
				NOW,
			),
		).toEqual({
			ok: false,
			error: "Only in-progress items can be paused.",
		});
		const active = makeChecklist({
			items: [
				makeChecklistItem({
					id: "item-1",
					status: "in_progress",
					stageId: "stage-1",
				}),
				makeChecklistItem({ id: "item-2", stageId: "stage-1" }),
				makeChecklistItem({ id: "item-3", stageId: "stage-2" }),
			],
		});
		expect(
			applyChecklistItemAction(
				active,
				{ type: "start", itemId: "item-1" },
				NOW,
			),
		).toEqual({
			ok: false,
			error: "Only todo items can be started.",
		});
		const done = makeChecklist({
			items: [
				makeChecklistItem({ id: "item-1", status: "done", stageId: "stage-1" }),
				makeChecklistItem({ id: "item-2", stageId: "stage-1" }),
				makeChecklistItem({ id: "item-3", stageId: "stage-2" }),
			],
		});
		expect(
			applyChecklistItemAction(
				done,
				{ type: "complete", itemId: "item-1" },
				NOW,
			),
		).toEqual({
			ok: false,
			error: "Item is already resolved.",
		});
		expect(
			applyChecklistItemAction(done, { type: "skip", itemId: "item-1" }, NOW),
		).toEqual({
			ok: false,
			error: "Item is already resolved.",
		});
	});

	test("pause preserves the frozen flag", () => {
		const checklist = makeChecklist({
			frozen: true,
			items: [
				makeChecklistItem({
					id: "item-1",
					status: "in_progress",
					stageId: "stage-1",
				}),
				makeChecklistItem({ id: "item-2", stageId: "stage-1" }),
				makeChecklistItem({ id: "item-3", stageId: "stage-2" }),
			],
		});
		const paused = applyChecklistItemAction(
			checklist,
			{ type: "pause", itemId: "item-1" },
			NOW,
		);
		expect(paused.ok && paused.value.frozen).toBe(true);
	});
});
