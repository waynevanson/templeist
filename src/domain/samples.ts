import type { ChecklistTemplate, TemplateItem } from "./types";

function sampleItem(
	id: string,
	title: string,
	description: string,
	estimateMinutes: number,
	stageId?: string,
): TemplateItem {
	const item: TemplateItem = {
		id,
		title,
		description,
		estimateMinutes,
		dependsOn: [],
	};
	if (stageId !== undefined) item.stageId = stageId;
	return item;
}

export function createSampleTemplates(
	now: string,
	nextId: () => string,
): ChecklistTemplate[] {
	const prepStage = nextId();
	const verifyStage = nextId();
	const publishStage = nextId();

	const release: ChecklistTemplate = {
		id: nextId(),
		name: "Release a version",
		description: "A staged checklist for shipping a release.",
		tags: ["release", "engineering"],
		sequenceMode: "stages",
		stages: [
			{ id: prepStage, name: "Prepare" },
			{ id: verifyStage, name: "Verify" },
			{ id: publishStage, name: "Publish" },
		],
		items: [
			sampleItem(
				nextId(),
				"Update changelog",
				"Summarize user-facing changes.",
				20,
				prepStage,
			),
			sampleItem(
				nextId(),
				"Run test suite",
				"All tests must pass.",
				15,
				prepStage,
			),
			sampleItem(
				nextId(),
				"Bump version",
				"Update the version number.",
				5,
				prepStage,
			),
			sampleItem(
				nextId(),
				"Build artifacts",
				"Produce the distribution files.",
				10,
				verifyStage,
			),
			sampleItem(
				nextId(),
				"Smoke test",
				"Check the built app manually.",
				15,
				verifyStage,
			),
			sampleItem(
				nextId(),
				"Tag and publish",
				"Create the tag and publish.",
				10,
				publishStage,
			),
		],
		createdAt: now,
		updatedAt: now,
	};

	const queue: ChecklistTemplate = {
		id: nextId(),
		name: "Daily reset",
		description: "A short ordered routine to start the day.",
		tags: ["routine"],
		sequenceMode: "queue",
		stages: [],
		items: [
			sampleItem(nextId(), "Clear inbox", "Process new messages.", 10),
			sampleItem(
				nextId(),
				"Pick three priorities",
				"Choose the day’s focus.",
				5,
			),
			sampleItem(nextId(), "Plan the first block", "Schedule deep work.", 10),
		],
		createdAt: now,
		updatedAt: now,
	};

	const designId = nextId();
	const buildId = nextId();
	const contentId = nextId();
	const launchId = nextId();
	const announceId = nextId();
	const design = sampleItem(
		designId,
		"Design the page",
		"Sketch layout and content.",
		60,
	);
	const build = sampleItem(
		buildId,
		"Build the page",
		"Implement the design.",
		120,
	);
	build.dependsOn = [designId];
	const content = sampleItem(
		contentId,
		"Draft launch copy",
		"Write the announcement.",
		30,
	);
	const launch = sampleItem(
		launchId,
		"Deploy site",
		"Publish to production.",
		20,
	);
	launch.dependsOn = [buildId];
	const announce = sampleItem(
		announceId,
		"Announce launch",
		"Share with the audience.",
		15,
	);
	announce.dependsOn = [contentId, launchId];

	const launchTemplate: ChecklistTemplate = {
		id: nextId(),
		name: "Launch a website",
		description: "A dependency graph with parallel branches.",
		tags: ["marketing", "engineering"],
		sequenceMode: "dag",
		stages: [],
		items: [design, build, content, launch, announce],
		createdAt: now,
		updatedAt: now,
	};

	return [release, queue, launchTemplate];
}
