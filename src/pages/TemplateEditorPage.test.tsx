import { fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test } from "vitest";
import { formatLocalDate } from "../domain/validation";
import {
	change,
	check,
	click,
	input,
	renderApp,
	settle,
	storedState,
	submit,
} from "../test/app-test-utils";
import { makeProject, makeState, makeTemplate } from "../test/fixtures";

function editorState() {
	return makeState({
		projects: [makeProject({ id: "proj-1", name: "Home" })],
		templates: [
			makeTemplate({
				id: "tpl-1",
				name: "Release",
				description: "Release checklist",
				tags: ["old"],
				projectId: "proj-1",
			}),
		],
	});
}

function stageFieldset(container: HTMLElement, stageName: string): HTMLElement {
	const fieldset = Array.from(container.querySelectorAll("fieldset")).find(
		(candidate) => {
			const inputElement = candidate.querySelector<HTMLInputElement>(
				'input[aria-label="Stage name"]',
			);
			return inputElement?.value === stageName;
		},
	);
	if (!fieldset) throw new Error(`No stage ${stageName}`);
	return fieldset;
}

function itemRow(container: HTMLElement, title: string): HTMLElement {
	const row = Array.from(container.querySelectorAll("li")).find((candidate) => {
		const inputElement = candidate.querySelector<HTMLInputElement>(
			'input[aria-label="Item title"]',
		);
		return inputElement?.value === title;
	});
	if (!row) throw new Error(`No item ${title}`);
	return row;
}

function itemTitles(container: HTMLElement): string[] {
	return within(container)
		.getAllByLabelText("Item title")
		.map((element) => (element as HTMLInputElement).value);
}

function stageNames(container: HTMLElement): string[] {
	return within(container)
		.queryAllByLabelText("Stage name")
		.map((element) => (element as HTMLInputElement).value);
}

function drag(source: HTMLElement, target: HTMLElement): void {
	fireEvent.dragStart(source);
	flush();
	fireEvent.dragOver(target);
	flush();
	fireEvent.drop(target);
	flush();
}

describe("TemplateEditorPage", () => {
	test("shows a not-found fallback for unknown templates", () => {
		const { getByRole } = renderApp({
			path: "/templates/missing",
			state: editorState(),
		});
		expect(
			getByRole("heading", { name: "Template not found" }),
		).toBeInTheDocument();
		expect(getByRole("link", { name: "Back to templates" })).toHaveAttribute(
			"href",
			"/templates",
		);
	});

	test("creates a new template with validation errors and navigation", async () => {
		const { getByRole, getByLabelText, queryByRole, container } = renderApp({
			path: "/templates/new",
			state: editorState(),
		});

		expect(getByRole("heading", { name: "New template" })).toBeInTheDocument();
		expect(getByRole("link", { name: "Back to templates" })).toHaveAttribute(
			"href",
			"/templates",
		);
		expect(getByRole("link", { name: "Cancel" })).toHaveAttribute(
			"href",
			"/templates",
		);
		expect(getByLabelText("Template name")).toHaveValue("");
		expect(getByLabelText("Template description")).toHaveValue("");
		expect(getByLabelText("Template project")).toHaveValue("");
		expect(getByLabelText("Template tags")).toHaveValue("");
		expect(getByLabelText("Sequence mode")).toHaveValue("stages");
		expect(stageNames(container)).toEqual(["Stage 1"]);
		expect(itemTitles(container)).toEqual([""]);

		const form = getByLabelText("Template name").closest("form")!;
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Template name is required.");

		input(getByLabelText("Template name"), "Fresh template");
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Every item needs a title.");

		input(getByLabelText("Template description"), "New description");
		change(getByLabelText("Template project"), "proj-1");
		input(getByLabelText("Template tags"), "alpha, beta");
		const row = itemRow(container, "");
		input(within(row).getByLabelText("Item title"), "First step");
		input(within(row).getByLabelText("Item description"), "Do it");
		input(within(row).getByLabelText("Item estimate"), "10");
		input(within(row).getByLabelText("Item estimate"), "");
		input(within(row).getByLabelText("Item estimate"), "15");
		expect(within(row).getByLabelText("Item estimate")).toHaveValue(15);

		submit(form);
		await settle();

		expect(getByRole("heading", { name: "Templates" })).toBeInTheDocument();
		expect(getByRole("link", { name: "Fresh template" })).toBeInTheDocument();
		expect(queryByRole("alert")).not.toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.templates.at(-1)!;
		expect(saved).toMatchObject({
			name: "Fresh template",
			description: "New description",
			projectId: "proj-1",
			tags: ["alpha", "beta"],
			sequenceMode: "stages",
			stages: [{ id: expect.any(String), name: "Stage 1" }],
			items: [
				{
					id: expect.any(String),
					title: "First step",
					description: "Do it",
					estimateMinutes: 15,
					dependsOn: [],
					stageId: saved.stages[0]!.id,
				},
			],
		});
	});

	test("renames, reorders, adds, and removes stages and items", async () => {
		const { getByLabelText, getByRole, container } = renderApp({
			path: "/templates/tpl-1",
			state: editorState(),
		});

		expect(getByRole("heading", { name: "Edit template" })).toBeInTheDocument();
		expect(getByLabelText("Template name")).toHaveValue("Release");
		expect(getByLabelText("Template description")).toHaveValue(
			"Release checklist",
		);
		expect(getByLabelText("Template project")).toHaveValue("proj-1");
		expect(getByLabelText("Template tags")).toHaveValue("old");
		expect(stageNames(container)).toEqual(["Stage 1", "Stage 2"]);

		input(getByLabelText("Template name"), "Release v2");
		input(getByLabelText("Template description"), "Updated description");
		input(getByLabelText("Template tags"), "one, two");
		change(getByLabelText("Template project"), "");
		change(getByLabelText("Template project"), "proj-1");

		const firstStage = stageFieldset(container, "Stage 1");
		input(within(firstStage).getByLabelText("Stage name"), "Prepare");
		expect(stageNames(container)).toEqual(["Prepare", "Stage 2"]);

		click(
			within(stageFieldset(container, "Prepare")).getByRole("button", {
				name: "Move stage down",
			}),
		);
		expect(stageNames(container)).toEqual(["Stage 2", "Prepare"]);
		click(
			within(stageFieldset(container, "Prepare")).getByRole("button", {
				name: "Move stage up",
			}),
		);
		expect(stageNames(container)).toEqual(["Prepare", "Stage 2"]);

		click(
			within(stageFieldset(container, "Prepare")).getByRole("button", {
				name: "Move stage up",
			}),
		);
		click(
			within(stageFieldset(container, "Stage 2")).getByRole("button", {
				name: "Move stage down",
			}),
		);
		expect(stageNames(container)).toEqual(["Prepare", "Stage 2"]);

		click(getByRole("button", { name: "Add stage" }));
		expect(stageNames(container)).toEqual(["Prepare", "Stage 2", "Stage 3"]);
		click(
			within(stageFieldset(container, "Stage 3")).getByRole("button", {
				name: "Remove stage",
			}),
		);
		expect(stageNames(container)).toEqual(["Prepare", "Stage 2"]);

		const stage2 = stageFieldset(container, "Stage 2");
		click(within(stage2).getByRole("button", { name: "Add item" }));
		expect(itemTitles(stage2)).toEqual(["Third", ""]);
		const addedRow = within(stage2)
			.getAllByLabelText("Item title")
			.at(-1)!
			.closest("li")!;
		input(within(addedRow).getByLabelText("Item title"), "Fourth");

		const prepare = stageFieldset(container, "Prepare");
		const firstRow = itemRow(prepare, "First");
		input(within(firstRow).getByLabelText("Item title"), "First edited");
		input(
			within(firstRow).getByLabelText("Item description"),
			"First description",
		);
		input(within(firstRow).getByLabelText("Item estimate"), "12");
		input(within(firstRow).getByLabelText("Item estimate"), "");
		input(within(firstRow).getByLabelText("Item estimate"), "8");
		expect(
			within(itemRow(prepare, "First edited")).getByLabelText("Item estimate"),
		).toHaveValue(8);

		click(
			within(itemRow(prepare, "First edited")).getByRole("button", {
				name: "Move down",
			}),
		);
		expect(itemTitles(prepare)).toEqual(["Second", "First edited"]);
		click(
			within(itemRow(prepare, "First edited")).getByRole("button", {
				name: "Move up",
			}),
		);
		expect(itemTitles(prepare)).toEqual(["First edited", "Second"]);

		click(
			within(itemRow(prepare, "First edited")).getByRole("button", {
				name: "Move up",
			}),
		);
		click(
			within(itemRow(prepare, "Second")).getByRole("button", {
				name: "Move down",
			}),
		);
		expect(itemTitles(prepare)).toEqual(["First edited", "Second"]);

		click(
			within(itemRow(prepare, "Second")).getByRole("button", {
				name: "Remove",
			}),
		);
		expect(itemTitles(prepare)).toEqual(["First edited"]);

		submit(getByLabelText("Template name").closest("form")!);
		await settle();
		expect(getByRole("heading", { name: "Templates" })).toBeInTheDocument();
		expect(getByRole("link", { name: "Release v2" })).toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.templates[0]!;
		expect(saved).toMatchObject({
			name: "Release v2",
			description: "Updated description",
			projectId: "proj-1",
			tags: ["one", "two"],
		});
		expect(saved.stages.map((stage) => stage.name)).toEqual([
			"Prepare",
			"Stage 2",
		]);
		expect(saved.items.map((item) => item.title)).toEqual([
			"First edited",
			"Third",
			"Fourth",
		]);
		expect(saved.items[0]).toMatchObject({
			description: "First description",
			estimateMinutes: 8,
			stageId: saved.stages[0]!.id,
		});
		expect(saved.items[1]!.stageId).toBe(saved.stages[1]!.id);
		expect(saved.items[2]).toMatchObject({
			title: "Fourth",
			stageId: saved.stages[1]!.id,
		});
	});

	test("switches to DAG mode, edits dependencies, and reorders with drag and drop", async () => {
		const { getByLabelText, getByRole, container } = renderApp({
			path: "/templates/tpl-1",
			state: editorState(),
		});

		change(getByLabelText("Sequence mode"), "dag");
		expect(getByLabelText("Sequence mode")).toHaveValue("dag");
		expect(stageNames(container)).toEqual([]);
		expect(itemTitles(container)).toEqual(["First", "Second", "Third"]);

		const firstRow = itemRow(container, "First");
		expect(
			within(firstRow).queryByRole("checkbox", { name: "First" }),
		).not.toBeInTheDocument();
		const dependsOnSecond = within(firstRow).getByRole("checkbox", {
			name: "Second",
		});
		expect(dependsOnSecond).not.toBeChecked();
		check(dependsOnSecond, true);
		expect(dependsOnSecond).toBeChecked();
		check(dependsOnSecond, false);
		expect(dependsOnSecond).not.toBeChecked();

		drag(itemRow(container, "Third"), itemRow(container, "First"));
		expect(itemTitles(container)).toEqual(["Third", "First", "Second"]);

		click(
			within(itemRow(container, "Third")).getByRole("button", {
				name: "Move down",
			}),
		);
		expect(itemTitles(container)).toEqual(["First", "Third", "Second"]);
		click(
			within(itemRow(container, "Third")).getByRole("button", {
				name: "Move up",
			}),
		);
		expect(itemTitles(container)).toEqual(["Third", "First", "Second"]);

		fireEvent.drop(itemRow(container, "Second"));
		flush();
		expect(itemTitles(container)).toEqual(["Third", "First", "Second"]);

		click(getByRole("button", { name: "Add item" }));
		const newRow = within(container)
			.getAllByLabelText("Item title")
			.at(-1)!
			.closest("li")!;
		input(within(newRow).getByLabelText("Item title"), "Fourth");
		expect(itemTitles(container)).toEqual([
			"Third",
			"First",
			"Second",
			"Fourth",
		]);

		submit(getByLabelText("Template name").closest("form")!);
		await settle();
		expect(getByRole("heading", { name: "Templates" })).toBeInTheDocument();
		expect(getByRole("link", { name: "Release" })).toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.templates[0]!;
		expect(saved.sequenceMode).toBe("dag");
		expect(saved.stages).toEqual([]);
		expect(saved.items.map((item) => item.title)).toEqual([
			"Third",
			"First",
			"Second",
			"Fourth",
		]);
		expect(saved.items.every((item) => item.stageId === undefined)).toBe(true);
	});

	test("switches between stages, queue, and DAG modes", async () => {
		const { getByLabelText, getByRole, container, queryByLabelText } =
			renderApp({
				path: "/templates/tpl-1",
				state: editorState(),
			});

		change(getByLabelText("Sequence mode"), "queue");
		expect(itemTitles(container)).toEqual(["First", "Second", "Third"]);
		expect(queryByLabelText("Stage name")).not.toBeInTheDocument();
		expect(container.querySelector("legend")).not.toBeInTheDocument();

		change(getByLabelText("Sequence mode"), "dag");
		expect(container.querySelectorAll("legend")).toHaveLength(3);

		change(getByLabelText("Sequence mode"), "stages");
		expect(stageNames(container)).toEqual(["Stage 1"]);
		const stage = stageFieldset(container, "Stage 1");
		expect(itemTitles(stage)).toEqual(["First", "Second", "Third"]);
		expect(container.querySelector("legend")).not.toBeInTheDocument();

		submit(getByLabelText("Template name").closest("form")!);
		await settle();
		expect(getByRole("heading", { name: "Templates" })).toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.templates[0]!;
		expect(saved.sequenceMode).toBe("stages");
		expect(saved.stages.map((item) => item.name)).toEqual(["Stage 1"]);
		expect(
			saved.items.every((item) => item.stageId === saved.stages[0]!.id),
		).toBe(true);
		expect(saved.items.every((item) => item.dependsOn.length === 0)).toBe(true);
	});

	test("configures recurrence rules and saves them", async () => {
		const { getByLabelText, getByRole, queryByLabelText } = renderApp({
			path: "/templates/tpl-1",
			state: editorState(),
		});

		const repeat = getByLabelText("Repeat this template");
		expect(repeat).not.toBeChecked();
		expect(queryByLabelText("Repeat frequency")).not.toBeInTheDocument();

		check(repeat, true);
		expect(repeat).toBeChecked();
		const today = formatLocalDate(new Date());
		expect(getByLabelText("Repeat frequency")).toHaveValue("daily");
		expect(getByLabelText("Repeat start date")).toHaveValue(today);
		expect(getByLabelText("Repeat time")).toHaveValue("09:00");

		change(getByLabelText("Repeat frequency"), "weekly");
		input(getByLabelText("Repeat start date"), "2026-01-15");
		input(getByLabelText("Repeat time"), "14:30");
		expect(getByLabelText("Repeat frequency")).toHaveValue("weekly");
		expect(getByLabelText("Repeat start date")).toHaveValue("2026-01-15");
		expect(getByLabelText("Repeat time")).toHaveValue("14:30");

		check(repeat, false);
		expect(repeat).not.toBeChecked();
		expect(queryByLabelText("Repeat frequency")).not.toBeInTheDocument();

		check(repeat, true);
		expect(getByLabelText("Repeat frequency")).toHaveValue("daily");
		expect(getByLabelText("Repeat start date")).toHaveValue(today);
		expect(getByLabelText("Repeat time")).toHaveValue("09:00");

		change(getByLabelText("Repeat frequency"), "monthly");
		input(getByLabelText("Repeat start date"), "2026-02-20");
		input(getByLabelText("Repeat time"), "07:45");

		submit(getByLabelText("Template name").closest("form")!);
		await settle();
		expect(getByRole("heading", { name: "Templates" })).toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.templates[0]!.recurrence).toEqual({
			frequency: "monthly",
			startDate: "2026-02-20",
			timeOfDay: "07:45",
		});
	});

	test("shows validation errors for existing templates and recovers", async () => {
		const { getByLabelText, getByRole, queryByRole } = renderApp({
			path: "/templates/tpl-1",
			state: editorState(),
		});

		const form = getByLabelText("Template name").closest("form")!;
		input(getByLabelText("Template name"), "   ");
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Template name is required.");
		expect(getByRole("heading", { name: "Edit template" })).toBeInTheDocument();

		input(getByLabelText("Template name"), "Renamed");
		submit(form);
		await settle();
		expect(getByRole("heading", { name: "Templates" })).toBeInTheDocument();
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Renamed" })).toBeInTheDocument();
	});
});
