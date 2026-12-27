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
	makeDagTemplate,
	makeProject,
	makeQueueTemplate,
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
				tags: ["release", "engineering"],
				projectId: "proj-1",
			}),
			makeQueueTemplate({
				id: "tpl-queue",
				name: "Queue",
				description: "Queue checklist",
				tags: [],
				projectId: "proj-2",
			}),
			makeDagTemplate({
				id: "tpl-dag",
				name: "DAG",
				description: "DAG checklist",
				tags: ["release"],
			}),
			makeTemplate({
				id: "tpl-single",
				name: "Single",
				description: "Single checklist",
				sequenceMode: "queue",
				stages: [],
				items: [makeTemplateItem({ id: "only-1", title: "Only item" })],
			}),
		],
	});
}

function rowFor(
	getByRole: (role: string, options?: object) => HTMLElement,
	name: string,
) {
	return getByRole("link", { name }).closest("li")!;
}

describe("TemplatesPage", () => {
	test("renders templates with mode, item count, and tags", () => {
		const { getByRole, getByText } = renderApp({
			path: "/templates",
			state: templatesState(),
		});

		expect(getByRole("link", { name: "New template" })).toHaveAttribute(
			"href",
			"/templates/new",
		);

		const releaseRow = rowFor(getByRole, "Release");
		expect(releaseRow).toHaveTextContent("Release checklist");
		expect(releaseRow).toHaveTextContent(
			"Stages · 3 items · release, engineering",
		);
		expect(
			within(releaseRow).getByRole("link", { name: "Edit" }),
		).toHaveAttribute("href", "/templates/tpl-1");

		expect(rowFor(getByRole, "Queue")).toHaveTextContent("Queue · 2 items");
		expect(rowFor(getByRole, "DAG")).toHaveTextContent(
			"DAG · 4 items · release",
		);
		expect(rowFor(getByRole, "Single")).toHaveTextContent("Queue · 1 item");
		expect(rowFor(getByRole, "Single")).not.toHaveTextContent("items");

		expect(getByText("All projects")).toBeInTheDocument();
		expect(getByRole("option", { name: "Home" })).toBeInTheDocument();
		expect(getByRole("option", { name: "Work" })).toBeInTheDocument();
		expect(getByRole("option", { name: "release" })).toBeInTheDocument();
		expect(getByRole("option", { name: "engineering" })).toBeInTheDocument();
	});

	test("filters templates by query, project, and tag", () => {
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
		input(search, "queue checklist");
		expect(templateNames()).toEqual(["Queue"]);
		input(search, "");
		expect(templateNames()).toHaveLength(4);

		const projectFilter = getByLabelText("Filter templates by project");
		change(projectFilter, "proj-1");
		expect(templateNames()).toEqual(["Release"]);
		change(projectFilter, "");
		expect(templateNames()).toHaveLength(4);

		const tagFilter = getByLabelText("Filter templates by tag");
		change(tagFilter, "release");
		expect(templateNames()).toEqual(["DAG", "Release"]);
		change(tagFilter, "");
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
				tags: ["imported"],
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
		expect(saved.runs[0]).toMatchObject({ name: "Release" });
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
			within(rowFor(getByRole, "Queue")).getByRole("button", {
				name: "Export",
			}),
		);
		expect(createObjectURL).toHaveBeenCalledTimes(1);
		expect(downloads).toEqual(["queue.templeist.json"]);
		const blob = createObjectURL.mock.calls[0]![0] as Blob;
		const exported = JSON.parse(await blob.text()) as {
			kind: string;
			template: { name: string };
		};
		expect(exported.kind).toBe("templeist.template");
		expect(exported.template.name).toBe("Queue");
	});

	test("deletes a template after confirmation", () => {
		const { getByRole, queryByRole, queryByText } = renderApp({
			path: "/templates",
			state: templatesState(),
		});

		click(
			within(rowFor(getByRole, "DAG")).getByRole("button", { name: "Delete" }),
		);
		let dialog = getByRole("dialog", { name: "Delete template" });
		expect(dialog).toHaveTextContent("Delete template “DAG”?");
		click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "DAG" })).toBeInTheDocument();

		click(
			within(rowFor(getByRole, "DAG")).getByRole("button", { name: "Delete" }),
		);
		dialog = getByRole("dialog", { name: "Delete template" });
		click(within(dialog).getByRole("button", { name: "Delete template" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(queryByText("DAG")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Release" })).toBeInTheDocument();
	});
});
