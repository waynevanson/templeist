import { expect, test } from "vitest";
import { NOW, seqIds } from "../test/fixtures";
import { validateTemplate } from "./checklists";
import { createSampleTemplates } from "./samples";

test("createSampleTemplates provides valid DAG-only samples", () => {
	const templates = createSampleTemplates(NOW, seqIds("sample"));
	expect(templates.map((template) => template.name)).toEqual([
		"Release a version",
		"Daily reset",
		"Launch a website",
	]);
	for (const template of templates) {
		expect(validateTemplate(template).ok).toBe(true);
		expect(template).not.toHaveProperty("tags");
		expect(template).not.toHaveProperty("sequenceMode");
		expect(template).not.toHaveProperty("stages");
		expect(template).not.toHaveProperty("recurrence");
	}
	const ids = new Set<string>();
	for (const template of templates) {
		ids.add(template.id);
		for (const item of template.items) ids.add(item.id);
	}
	expect(ids.size).toBe(7 + 4 + 6);

	const release = templates[0]!;
	expect(release.items.map((item) => item.title)).toEqual([
		"Update changelog",
		"Run test suite",
		"Bump version",
		"Build artifacts",
		"Smoke test",
		"Tag and publish",
	]);
	expect(release.items[3]!.dependsOn).toEqual([
		release.items[0]!.id,
		release.items[1]!.id,
		release.items[2]!.id,
	]);
	expect(release.items[4]!.dependsOn).toEqual([release.items[3]!.id]);
	expect(release.items[5]!.dependsOn).toEqual([release.items[4]!.id]);
	expect(release.items.every((item) => !("estimateMinutes" in item))).toBe(
		true,
	);

	const daily = templates[1]!;
	expect(daily.items[0]!.dependsOn).toEqual([]);
	expect(daily.items[1]!.dependsOn).toEqual([daily.items[0]!.id]);
	expect(daily.items[2]!.dependsOn).toEqual([daily.items[1]!.id]);

	const launch = templates[2]!;
	expect(launch.items.at(-1)!.dependsOn).toHaveLength(2);
});
