import { describe, expect, test } from "vitest";
import { change, input, renderApp } from "../test/app-test-utils";
import {
	makeChecklist,
	makeChecklistItem,
	makeProject,
	makeRun,
	makeState,
} from "../test/fixtures";

function runsState() {
	return makeState({
		projects: [
			makeProject({ id: "proj-1", name: "Home" }),
			makeProject({ id: "proj-2", name: "Work" }),
		],
		templates: [],
		runs: [
			makeRun({
				id: "run-1",
				name: "Release run",
				projectId: "proj-1",
				tags: ["release"],
				createdAt: "2026-12-27T10:00:00.000Z",
			}),
			makeRun({
				id: "run-2",
				name: "Daily reset",
				projectId: "proj-2",
				tags: ["routine"],
				createdAt: "2026-12-26T10:00:00.000Z",
				checklist: makeChecklist({
					templateName: "Daily",
					items: [
						makeChecklistItem({ id: "c-1", status: "done" }),
						makeChecklistItem({ id: "c-2", status: "skipped" }),
					],
				}),
			}),
		],
	});
}

describe("RunsPage", () => {
	test("renders runs with status, progress, and template names", () => {
		const { getByRole } = renderApp({ path: "/runs", state: runsState() });

		const activeLink = getByRole("link", { name: "Release run" });
		expect(activeLink).toHaveAttribute("href", "/runs/run-1");
		const activeItem = activeLink.closest("li")!;
		expect(activeItem).toHaveTextContent("Release · 0 / 3 completed");
		expect(activeItem).toHaveTextContent("Active");

		const doneLink = getByRole("link", { name: "Daily reset" });
		expect(doneLink).toHaveAttribute("href", "/runs/run-2");
		const doneItem = doneLink.closest("li")!;
		expect(doneItem).toHaveTextContent("Daily · 2 / 2 completed");
		expect(doneItem).toHaveTextContent("Completed");

		expect(getByRole("option", { name: "Home" })).toBeInTheDocument();
		expect(getByRole("option", { name: "Work" })).toBeInTheDocument();
		expect(getByRole("option", { name: "release" })).toBeInTheDocument();
		expect(getByRole("option", { name: "routine" })).toBeInTheDocument();
	});

	test("filters runs by query, project, tag, and status", () => {
		const { getByLabelText, getByText, queryByRole } = renderApp({
			path: "/runs",
			state: runsState(),
		});

		const runNames = () =>
			Array.from(
				document.querySelectorAll<HTMLAnchorElement>('a[href^="/runs/"]'),
			).map((link) => link.textContent);

		const search = getByLabelText("Search runs");
		input(search, "daily");
		expect(runNames()).toEqual(["Daily reset"]);
		input(search, "");
		expect(runNames()).toEqual(["Release run", "Daily reset"]);

		const projectFilter = getByLabelText("Filter runs by project");
		change(projectFilter, "proj-1");
		expect(runNames()).toEqual(["Release run"]);
		change(projectFilter, "");
		expect(runNames()).toHaveLength(2);

		const tagFilter = getByLabelText("Filter runs by tag");
		change(tagFilter, "routine");
		expect(runNames()).toEqual(["Daily reset"]);
		change(tagFilter, "");
		expect(runNames()).toHaveLength(2);

		const statusFilter = getByLabelText("Filter runs by status");
		change(statusFilter, "completed");
		expect(runNames()).toEqual(["Daily reset"]);
		change(statusFilter, "active");
		expect(runNames()).toEqual(["Release run"]);
		change(statusFilter, "all");
		expect(runNames()).toHaveLength(2);

		input(search, "missing");
		expect(getByText("No runs match your filters.")).toBeInTheDocument();
		expect(
			queryByRole("link", { name: "Release run" }),
		).not.toBeInTheDocument();
	});
});
