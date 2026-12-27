import { within } from "@solidjs/testing-library";
import { describe, expect, test } from "vitest";
import {
	change,
	click,
	input,
	renderApp,
	submit,
} from "../test/app-test-utils";
import { makeState, makeTask } from "../test/fixtures";

function tasksState() {
	return makeState({
		tasks: [
			makeTask({
				id: "task-1",
				title: "First task",
				notes: "Pay the bills",
				status: "todo",
				createdAt: "2026-12-27T10:00:00.000Z",
			}),
			makeTask({
				id: "task-2",
				title: "Active task",
				notes: "Call supplier",
				status: "in_progress",
			}),
			makeTask({
				id: "task-3",
				title: "Done task",
				status: "done",
			}),
			makeTask({
				id: "task-4",
				title: "Skipped task",
				status: "skipped",
			}),
			makeTask({
				id: "task-5",
				title: "Blocked task",
				status: "todo",
				dependsOn: ["task-1"],
			}),
			makeTask({
				id: "child-1",
				title: "Child item",
				parentId: "task-1",
			}),
		],
	});
}

function rowFor(container: HTMLElement, title: string): HTMLElement {
	const row = within(container)
		.getAllByRole("listitem")
		.find((item) => item.textContent?.includes(title));
	if (!row) throw new Error(`No row for ${title}`);
	return row;
}

describe("TasksPage", () => {
	test("creates tasks and surfaces validation errors", () => {
		const { getByRole, getByLabelText, queryByRole, getByText } = renderApp({
			path: "/tasks",
		});

		const titleInput = getByLabelText("New task title");
		const form = titleInput.closest("form")!;

		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Task title is required.");

		input(titleInput, "Write tests");
		submit(form);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(titleInput).toHaveValue("");
		expect(getByText("Write tests")).toBeInTheDocument();
	});

	test("renders tasks and filters by query and status", () => {
		const { getByRole, getByLabelText, getByText, queryByRole, container } =
			renderApp({
				path: "/tasks",
				state: tasksState(),
			});

		expect(getByRole("link", { name: "Child item" })).toHaveAttribute(
			"href",
			"/tasks/child-1",
		);
		expect(rowFor(container, "Child item")).toHaveTextContent("Ready");
		expect(rowFor(container, "First task")).toHaveTextContent("Ready");
		expect(rowFor(container, "Active task")).toHaveTextContent("In progress");
		expect(rowFor(container, "Done task")).toHaveTextContent("Done");
		expect(rowFor(container, "Skipped task")).toHaveTextContent("Skipped");
		expect(rowFor(container, "Blocked task")).toHaveTextContent("Locked");
		expect(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Start",
			}),
		).toBeDisabled();

		click(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Complete",
			}),
		);
		expect(rowFor(container, "First task")).toHaveTextContent("Done");
		expect(rowFor(container, "Blocked task")).toHaveTextContent("Ready");

		click(
			within(rowFor(container, "Active task")).getByRole("button", {
				name: "Pause",
			}),
		);
		expect(rowFor(container, "Active task")).toHaveTextContent("Ready");

		const linkNames = () =>
			Array.from(
				container.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);

		const search = getByLabelText("Search tasks");
		input(search, "supplier");
		expect(linkNames()).toEqual(["Active task"]);
		input(search, "First");
		expect(linkNames()).toEqual(["First task"]);
		input(search, "child");
		expect(linkNames()).toEqual(["Child item"]);
		input(search, "");
		expect(linkNames()).toHaveLength(6);

		const statusFilter = getByLabelText("Filter tasks by status");
		change(statusFilter, "done");
		expect(linkNames()).toEqual(["First task", "Done task"]);
		change(statusFilter, "skipped");
		expect(linkNames()).toEqual(["Skipped task"]);
		change(statusFilter, "in_progress");
		expect(linkNames()).toEqual([]);
		change(statusFilter, "all");
		expect(linkNames()).toHaveLength(6);

		input(search, "nothing matches this");
		expect(getByText("No tasks match your filters.")).toBeInTheDocument();
		expect(queryByRole("link", { name: "First task" })).not.toBeInTheDocument();
	});
});
