import { fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test } from "vitest";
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
				projectId: "proj-1",
			}),
		],
	});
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
		.queryAllByLabelText("Item title")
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
		const {
			getByRole,
			getByLabelText,
			queryByRole,
			queryByLabelText,
			container,
		} = renderApp({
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
		expect(itemTitles(container)).toEqual([""]);
		expect(queryByLabelText("Template tags")).not.toBeInTheDocument();
		expect(queryByLabelText("Sequence mode")).not.toBeInTheDocument();
		expect(queryByLabelText("Repeat this template")).not.toBeInTheDocument();
		expect(queryByLabelText("Item estimate")).not.toBeInTheDocument();
		expect(queryByLabelText("Stage name")).not.toBeInTheDocument();

		const form = getByLabelText("Template name").closest("form")!;
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Template name is required.");

		input(getByLabelText("Template name"), "Fresh template");
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Every item needs a title.");

		input(getByLabelText("Template description"), "New description");
		change(getByLabelText("Template project"), "proj-1");
		const firstRow = itemRow(container, "");
		input(within(firstRow).getByLabelText("Item title"), "First step");
		input(within(firstRow).getByLabelText("Item description"), "Do it");

		click(getByRole("button", { name: "Add item" }));
		const secondRow = within(container)
			.getAllByLabelText("Item title")
			.at(-1)!
			.closest("li")!;
		input(within(secondRow).getByLabelText("Item title"), "Second step");
		const dependency = within(secondRow).getByRole("checkbox", {
			name: "First step",
		});
		expect(dependency).not.toBeChecked();
		check(dependency, true);
		expect(dependency).toBeChecked();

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
			items: [
				{
					id: expect.any(String),
					title: "First step",
					description: "Do it",
					dependsOn: [],
				},
				{
					id: expect.any(String),
					title: "Second step",
					description: "",
					dependsOn: [saved.items[0]!.id],
				},
			],
		});
		expect(saved).not.toHaveProperty("tags");
		expect(saved).not.toHaveProperty("sequenceMode");
		expect(saved).not.toHaveProperty("stages");
		expect(saved).not.toHaveProperty("recurrence");
		expect(saved.items.every((item) => !("estimateMinutes" in item))).toBe(
			true,
		);
	});

	test("edits existing items, dependencies, order, and drag and drop", async () => {
		const { getByLabelText, getByRole, queryByLabelText, container } =
			renderApp({
				path: "/templates/tpl-1",
				state: editorState(),
			});

		expect(getByRole("heading", { name: "Edit template" })).toBeInTheDocument();
		expect(getByLabelText("Template name")).toHaveValue("Release");
		expect(getByLabelText("Template description")).toHaveValue(
			"Release checklist",
		);
		expect(getByLabelText("Template project")).toHaveValue("proj-1");
		expect(itemTitles(container)).toEqual(["First", "Second", "Third"]);
		expect(queryByLabelText("Item estimate")).not.toBeInTheDocument();

		input(getByLabelText("Template name"), "Release v2");
		input(getByLabelText("Template description"), "Updated description");
		change(getByLabelText("Template project"), "");
		change(getByLabelText("Template project"), "proj-1");

		const firstRow = itemRow(container, "First");
		input(within(firstRow).getByLabelText("Item title"), "First edited");
		input(
			within(firstRow).getByLabelText("Item description"),
			"First description",
		);
		expect(
			within(firstRow).queryByRole("checkbox", { name: "First edited" }),
		).not.toBeInTheDocument();
		const dependsOnSecond = within(firstRow).getByRole("checkbox", {
			name: "Second",
		});
		check(dependsOnSecond, true);
		expect(dependsOnSecond).toBeChecked();
		check(dependsOnSecond, false);
		expect(dependsOnSecond).not.toBeChecked();

		click(
			within(itemRow(container, "First edited")).getByRole("button", {
				name: "Move down",
			}),
		);
		expect(itemTitles(container)).toEqual(["Second", "First edited", "Third"]);
		click(
			within(itemRow(container, "First edited")).getByRole("button", {
				name: "Move up",
			}),
		);
		expect(itemTitles(container)).toEqual(["First edited", "Second", "Third"]);

		click(
			within(itemRow(container, "First edited")).getByRole("button", {
				name: "Move up",
			}),
		);
		click(
			within(itemRow(container, "Third")).getByRole("button", {
				name: "Move down",
			}),
		);
		expect(itemTitles(container)).toEqual(["First edited", "Second", "Third"]);

		drag(itemRow(container, "Third"), itemRow(container, "First edited"));
		expect(itemTitles(container)).toEqual(["Third", "First edited", "Second"]);

		click(
			within(itemRow(container, "Third")).getByRole("button", {
				name: "Move down",
			}),
		);
		expect(itemTitles(container)).toEqual(["First edited", "Third", "Second"]);
		click(
			within(itemRow(container, "Third")).getByRole("button", {
				name: "Move up",
			}),
		);
		expect(itemTitles(container)).toEqual(["Third", "First edited", "Second"]);

		fireEvent.drop(itemRow(container, "Second"));
		flush();
		expect(itemTitles(container)).toEqual(["Third", "First edited", "Second"]);

		click(
			within(itemRow(container, "Second")).getByRole("button", {
				name: "Remove",
			}),
		);
		expect(itemTitles(container)).toEqual(["Third", "First edited"]);

		click(getByRole("button", { name: "Add item" }));
		const addedRow = within(container)
			.getAllByLabelText("Item title")
			.at(-1)!
			.closest("li")!;
		input(within(addedRow).getByLabelText("Item title"), "Fourth");
		expect(
			within(addedRow).getByRole("checkbox", { name: "Third" }),
		).not.toBeChecked();
		check(within(addedRow).getByRole("checkbox", { name: "Third" }), true);
		expect(
			within(addedRow).getByRole("checkbox", { name: "Third" }),
		).toBeChecked();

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
		});
		expect(saved.items.map((item) => item.title)).toEqual([
			"Third",
			"First edited",
			"Fourth",
		]);
		expect(saved.items[0]).toMatchObject({ id: "item-3", dependsOn: [] });
		expect(saved.items[1]).toMatchObject({
			id: "item-1",
			description: "First description",
			dependsOn: [],
		});
		expect(saved.items[2]).toMatchObject({
			title: "Fourth",
			dependsOn: ["item-3"],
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
