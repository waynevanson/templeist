import { fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import { serializeTemplate } from "../domain/transfer";
import {
	change,
	chooseFile,
	click,
	input,
	renderApp,
	settle,
	storedState,
} from "../test/app-test-utils";
import {
	makeProject,
	makeState,
	makeTemplate,
	makeTemplateItem,
} from "../test/fixtures";

function templatesState() {
	return makeState({
		projects: [
			makeProject({ id: "proj-1", name: "Home" }),
			makeProject({ id: "proj-2", name: "Work" }),
		],
		templates: [
			makeTemplate({
				id: "tpl-1",
				name: "Release",
				description: "Release checklist",
				projectId: "proj-1",
			}),
			makeTemplate({
				id: "tpl-daily",
				name: "Daily",
				description: "Daily checklist",
				projectId: "proj-2",
				items: [
					makeTemplateItem({ id: "d-1", title: "One" }),
					makeTemplateItem({ id: "d-2", title: "Two", dependsOn: ["d-1"] }),
				],
			}),
			makeTemplate({
				id: "tpl-launch",
				name: "Launch",
				description: "Launch checklist",
				projectId: "proj-1",
			}),
			makeTemplate({
				id: "tpl-single",
				name: "Single",
				description: "Single checklist",
				items: [makeTemplateItem({ id: "only-1", title: "Only item" })],
			}),
		],
	});
}

function rowFor(
	getByRole: (role: string, options?: object) => HTMLElement,
	name: string,
): HTMLElement {
	return getByRole("link", { name }).closest("li")!;
}

describe("TemplatesPage", () => {
	test("renders templates with descriptions and item counts", () => {
		const { getByRole, getByLabelText, getByText } = renderApp({
			path: "/templates",
			state: templatesState(),
		});

		expect(getByRole("link", { name: "New template" })).toHaveAttribute(
			"href",
			"/templates/new",
		);

		const releaseRow = rowFor(getByRole, "Release");
		expect(releaseRow).toHaveTextContent("Release checklist");
		expect(releaseRow).toHaveTextContent("3 items");
		expect(releaseRow).not.toHaveTextContent("Stages");
		expect(
			within(releaseRow).getByRole("link", { name: "Edit" }),
		).toHaveAttribute("href", "/templates/tpl-1");

		expect(rowFor(getByRole, "Daily")).toHaveTextContent("2 items");
		expect(rowFor(getByRole, "Launch")).toHaveTextContent("3 items");
		expect(rowFor(getByRole, "Single")).toHaveTextContent("1 item");
		expect(rowFor(getByRole, "Single")).not.toHaveTextContent("items");

		expect(getByText("All projects")).toBeInTheDocument();
		expect(getByRole("option", { name: "Home" })).toBeInTheDocument();
		expect(getByRole("option", { name: "Work" })).toBeInTheDocument();
		expect(() => getByLabelText("Filter templates by tag")).toThrow();
		expect(() => getByLabelText("Template tags")).toThrow();
	});

	test("filters templates by query and project", () => {
		const { getByLabelText, getByText, queryByRole } = renderApp({
			path: "/templates",
			state: templatesState(),
		});

		const templateNames = () =>
			Array.from(
				document.querySelectorAll<HTMLAnchorElement>(
					'a[href^="/templates/"]:not([href="/templates/new"])',
				),
			)
				.map((link) => link.textContent)
				.filter((name) => name !== "Edit");

		const search = getByLabelText("Search templates");
		input(search, "daily checklist");
		expect(templateNames()).toEqual(["Daily"]);
		input(search, "");
		expect(templateNames()).toEqual(["Daily", "Launch", "Release", "Single"]);

		const projectFilter = getByLabelText("Filter templates by project");
		change(projectFilter, "proj-1");
		expect(templateNames()).toEqual(["Launch", "Release"]);
		change(projectFilter, "");
		expect(templateNames()).toHaveLength(4);

		input(search, "zzz");
		expect(
			getByText("No templates yet, or none match your filters."),
		).toBeInTheDocument();
		expect(queryByRole("link", { name: "Release" })).not.toBeInTheDocument();
	});

	test("loads sample templates", () => {
		const { getByRole, getByText } = renderApp({ path: "/templates" });

		expect(
			getByText("No templates yet, or none match your filters."),
		).toBeInTheDocument();
		click(getByRole("button", { name: "Load sample templates" }));
		expect(getByText("Release a version")).toBeInTheDocument();
	});

	test("imports template files and reports errors", async () => {
		const { getByRole, getByLabelText, queryByRole } = renderApp({
			path: "/templates",
			state: templatesState(),
		});
		const fileInput = getByLabelText(
			"Import template file",
		) as HTMLInputElement;

		const raw = serializeTemplate(
			makeTemplate({
				id: "source-id",
				name: "Imported",
				description: "Imported description",
			}),
		);
		await chooseFile(
			fileInput,
			new File([raw], "template.json", { type: "application/json" }),
		);
		expect(getByRole("status")).toHaveTextContent("Imported “Imported”.");
		expect(getByRole("link", { name: "Imported" })).toBeInTheDocument();
		expect(fileInput.value).toBe("");

		await chooseFile(
			fileInput,
			new File(["{ broken"], "broken.json", { type: "application/json" }),
		);
		expect(getByRole("status")).toHaveTextContent(
			"This file is not valid JSON.",
		);
		expect(queryByRole("link", { name: "{ broken" })).not.toBeInTheDocument();

		fireEvent.change(fileInput);
		expect(getByRole("status")).toHaveTextContent(
			"This file is not valid JSON.",
		);
	});

	test("starts a run from a template and navigates to it", async () => {
		const { getByRole, queryByRole } = renderApp({
			path: "/templates",
			state: templatesState(),
		});

		click(
			within(rowFor(getByRole, "Release")).getByRole("button", {
				name: "Start run",
			}),
		);
		await settle();

		expect(getByRole("heading", { name: "Release" })).toBeInTheDocument();
		expect(document.body).toHaveTextContent("From template “Release”");
		expect(document.body).toHaveTextContent("0 / 3 completed");
		expect(
			queryByRole("heading", { name: "Templates" }),
		).not.toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!;
		expect(saved.runs).toHaveLength(1);
		expect(saved.runs[0]).toMatchObject({ name: "Release", tags: [] });
		expect(saved.runs[0]!.checklist).toMatchObject({
			templateId: "tpl-1",
			frozen: false,
		});
	});

	test("exports a template file", async () => {
		const createObjectURL = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:template");
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
		const downloads: string[] = [];
		vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
			this: HTMLAnchorElement,
		) {
			downloads.push(this.download);
		});

		const { getByRole } = renderApp({
			path: "/templates",
			state: templatesState(),
		});

		click(
			within(rowFor(getByRole, "Daily")).getByRole("button", {
				name: "Export",
			}),
		);
		expect(createObjectURL).toHaveBeenCalledTimes(1);
		expect(downloads).toEqual(["daily.templeist.json"]);
		const blob = createObjectURL.mock.calls[0]![0] as Blob;
		const exported = JSON.parse(await blob.text()) as {
			kind: string;
			template: { name: string };
		};
		expect(exported.kind).toBe("templeist.template");
		expect(exported.template.name).toBe("Daily");
	});

	test("deletes a template after confirmation", () => {
		const { getByRole, queryByRole, queryByText } = renderApp({
			path: "/templates",
			state: templatesState(),
		});

		click(
			within(rowFor(getByRole, "Launch")).getByRole("button", {
				name: "Delete",
			}),
		);
		let dialog = getByRole("dialog", { name: "Delete template" });
		expect(dialog).toHaveTextContent("Delete template “Launch”?");
		click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Launch" })).toBeInTheDocument();

		click(
			within(rowFor(getByRole, "Launch")).getByRole("button", {
				name: "Delete",
			}),
		);
		dialog = getByRole("dialog", { name: "Delete template" });
		click(within(dialog).getByRole("button", { name: "Delete template" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(queryByText("Launch checklist")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Release" })).toBeInTheDocument();
	});
});
