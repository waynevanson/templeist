import { describe, expect, test } from "vitest";
import { change, input, renderApp, submit } from "../test/app-test-utils";
import {
	makeChecklist,
	makeChecklistItem,
	makeState,
	makeTask,
} from "../test/fixtures";

function tasksState() {
	return makeState({
		tasks: [
			makeTask({
				id: "task-1",
				title: "First task",
				notes: "Pay the bills",
				status: "todo",
				checklist: makeChecklist({
					items: [
						makeChecklistItem({ id: "c-1", status: "done" }),
						makeChecklistItem({ id: "c-2", status: "skipped" }),
						makeChecklistItem({ id: "c-3", status: "todo" }),
					],
				}),
			}),
			makeTask({
				id: "task-2",
				title: "Active task",
				notes: "Call supplier",
				status: "in_progress",
				createdAt: "2026-12-26T10:00:00.000Z",
				updatedAt: "2026-12-26T10:00:00.000Z",
			}),
			makeTask({
				id: "task-3",
				title: "Done task",
				status: "done",
				createdAt: "2026-12-25T10:00:00.000Z",
				updatedAt: "2026-12-25T10:00:00.000Z",
			}),
		],
	});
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

	test("renders task metadata and filters by query and status", () => {
		const { getByRole, getByLabelText, getByText, queryByRole } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});

		const firstLink = getByRole("link", { name: "First task" });
		expect(firstLink).toHaveAttribute("href", "/tasks/task-1");
		const firstRow = firstLink.closest("li")!;
		expect(firstRow).toHaveTextContent("To do");
		expect(firstRow).toHaveTextContent("Checklist 2 / 3");
		expect(firstRow).not.toHaveTextContent("min");
		expect(firstRow).not.toHaveTextContent("Due");

		const activeRow = getByRole("link", { name: "Active task" }).closest("li")!;
		expect(activeRow).toHaveTextContent("In progress");
		expect(activeRow).not.toHaveTextContent("Checklist");
		expect(
			getByRole("link", { name: "Done task" }).closest("li"),
		).toHaveTextContent("Done");
		expect(() => getByLabelText("Filter tasks by tag")).toThrow();

		const linkNames = () =>
			Array.from(
				document.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);

		const search = getByLabelText("Search tasks");
		input(search, "supplier");
		expect(linkNames()).toEqual(["Active task"]);
		input(search, "Active");
		expect(linkNames()).toEqual(["Active task"]);
		input(search, "");
		expect(linkNames()).toEqual(["First task", "Active task", "Done task"]);

		const statusFilter = getByLabelText("Filter tasks by status");
		change(statusFilter, "done");
		expect(linkNames()).toEqual(["Done task"]);
		change(statusFilter, "in_progress");
		expect(linkNames()).toEqual(["Active task"]);
		change(statusFilter, "all");
		expect(linkNames()).toHaveLength(3);

		input(search, "nothing matches this");
		expect(getByText("No tasks match your filters.")).toBeInTheDocument();
		expect(queryByRole("link", { name: "First task" })).not.toBeInTheDocument();
	});
});
