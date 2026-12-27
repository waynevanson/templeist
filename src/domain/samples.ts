import type { ChecklistTemplate, TemplateItem } from "./types";

function sampleItem(
	id: string,
	title: string,
	description: string,
	dependsOn: string[] = [],
): TemplateItem {
	return { id, title, description, dependsOn };
}

export function createSampleTemplates(
	now: string,
	nextId: () => string,
): ChecklistTemplate[] {
	const changelogId = nextId();
	const testsId = nextId();
	const bumpId = nextId();
	const buildId = nextId();
	const smokeId = nextId();
	const publishId = nextId();

	const release: ChecklistTemplate = {
		id: nextId(),
		name: "Release a version",
		description: "A dependency graph for shipping a release.",
		items: [
			sampleItem(
				changelogId,
				"Update changelog",
				"Summarize user-facing changes.",
			),
			sampleItem(testsId, "Run test suite", "All tests must pass."),
			sampleItem(bumpId, "Bump version", "Update the version number."),
			sampleItem(
				buildId,
				"Build artifacts",
				"Produce the distribution files.",
				[changelogId, testsId, bumpId],
			),
			sampleItem(smokeId, "Smoke test", "Check the built app manually.", [
				buildId,
			]),
			sampleItem(publishId, "Tag and publish", "Create the tag and publish.", [
				smokeId,
			]),
		],
		createdAt: now,
		updatedAt: now,
	};

	const inboxId = nextId();
	const prioritiesId = nextId();
	const blockId = nextId();

	const queue: ChecklistTemplate = {
		id: nextId(),
		name: "Daily reset",
		description: "A short ordered routine to start the day.",
		items: [
			sampleItem(inboxId, "Clear inbox", "Process new messages."),
			sampleItem(
				prioritiesId,
				"Pick three priorities",
				"Choose the day’s focus.",
				[inboxId],
			),
			sampleItem(blockId, "Plan the first block", "Schedule deep work.", [
				prioritiesId,
			]),
		],
		createdAt: now,
		updatedAt: now,
	};

	const designId = nextId();
	const buildSiteId = nextId();
	const contentId = nextId();
	const launchId = nextId();
	const announceId = nextId();
	const design = sampleItem(
		designId,
		"Design the page",
		"Sketch layout and content.",
	);
	const build = sampleItem(
		buildSiteId,
		"Build the page",
		"Implement the design.",
		[designId],
	);
	const content = sampleItem(
		contentId,
		"Draft launch copy",
		"Write the announcement.",
	);
	const launch = sampleItem(launchId, "Deploy site", "Publish to production.", [
		buildSiteId,
	]);
	const announce = sampleItem(
		announceId,
		"Announce launch",
		"Share with the audience.",
		[contentId, launchId],
	);

	const launchTemplate: ChecklistTemplate = {
		id: nextId(),
		name: "Launch a website",
		description: "A dependency graph with parallel branches.",
		items: [design, build, content, launch, announce],
		createdAt: now,
		updatedAt: now,
	};

	return [release, queue, launchTemplate];
}
