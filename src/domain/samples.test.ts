import { expect, test } from "vitest";
import { NOW, seqIds } from "../test/fixtures";
import { validateTemplate } from "./checklists";
import { createSampleTemplates } from "./samples";

test("createSampleTemplates provides one valid sample per sequence mode", () => {
	const templates = createSampleTemplates(NOW, seqIds("sample"));
	expect(templates.map((template) => template.sequenceMode)).toEqual([
		"stages",
		"queue",
		"dag",
	]);
	for (const template of templates) {
		expect(validateTemplate(template).ok).toBe(true);
	}
	const ids = new Set<string>();
	for (const template of templates) {
		ids.add(template.id);
		for (const stage of template.stages) ids.add(stage.id);
		for (const item of template.items) ids.add(item.id);
	}
	expect(ids.size).toBe(3 + 3 + 6 + 3 + 5);
	const release = templates[0]!;
	expect(release.stages.map((stage) => stage.name)).toEqual([
		"Prepare",
		"Verify",
		"Publish",
	]);
	expect(
		release.items.every(
			(item) =>
				item.stageId !== undefined && item.estimateMinutes !== undefined,
		),
	).toBe(true);
	const queue = templates[1]!;
	expect(queue.items.every((item) => item.stageId === undefined)).toBe(true);
	const launch = templates[2]!;
	expect(launch.items.at(-1)!.dependsOn).toHaveLength(2);
});
