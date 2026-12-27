import { describe, expect, test } from "vitest";
import { change, input, renderApp, submit } from "../test/app-test-utils";
import {
	makeChecklist,
	makeChecklistItem,
	makeProject,
	makeState,
	makeTask,
} from "../test/fixtures";

function tasksState() {
	return makeState({
		projects: [
			makeProject({ id: "proj-1", name: "Home" }),
			makeProject({ id: "proj-2", name: "Work" }),
		],
		tasks: [
			makeTask({
				id: "task-1",
				title: "Overdue task",
				description: "Pay the bills",
				notes: "Monthly",
				status: "todo",
				projectId: "proj-1",
				tags: ["urgent"],
				dueDate: "2000-01-01",
				estimateMinutes: 30,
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
				status: "in_progress",
				projectId: "proj-2",
				tags: ["later"],
				createdAt: "2026-12-26T10:00:00.000Z",
				updatedAt: "2026-12-26T10:00:00.000Z",
			}),
			makeTask({
				id: "task-3",
				title: "Done task",
				status: "done",
				tags: ["urgent"],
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

	test("renders task metadata and filters by query, project, tag, and status", () => {
		const { getByRole, getByLabelText, getByText, queryByRole, queryByText } =
			renderApp({ path: "/tasks", state: tasksState() });

		const overdueLink = getByRole("link", { name: "Overdue task" });
		expect(overdueLink).toHaveAttribute("href", "/tasks/task-1");
		const overdueRow = overdueLink.closest("li")!;
		expect(overdueRow).toHaveTextContent("To do");
		expect(overdueRow).toHaveTextContent("Due 2000-01-01");
		expect(overdueRow).toHaveTextContent("30 min");
		expect(overdueRow).toHaveTextContent("Checklist 2 / 3");

		const activeRow = getByRole("link", { name: "Active task" }).closest("li")!;
		expect(activeRow).toHaveTextContent("In progress");
		expect(activeRow).not.toHaveTextContent("Due ");
		expect(activeRow).not.toHaveTextContent("min");
		expect(activeRow).not.toHaveTextContent("Checklist");
		expect(
			getByRole("link", { name: "Done task" }).closest("li"),
		).toHaveTextContent("Done");

		expect(getByRole("option", { name: "urgent" })).toBeInTheDocument();
		expect(getByRole("option", { name: "later" })).toBeInTheDocument();
		expect(getByRole("option", { name: "Home" })).toBeInTheDocument();
		expect(getByRole("option", { name: "Work" })).toBeInTheDocument();

		const linkNames = () =>
			Array.from(
				document.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);

		const search = getByLabelText("Search tasks");
		input(search, "Active");
		expect(linkNames()).toEqual(["Active task"]);
		input(search, "");
		expect(linkNames()).toEqual(["Overdue task", "Active task", "Done task"]);

		const projectFilter = getByLabelText("Filter tasks by project");
		change(projectFilter, "proj-1");
		expect(linkNames()).toEqual(["Overdue task"]);
		change(projectFilter, "");
		expect(linkNames()).toHaveLength(3);

		const tagFilter = getByLabelText("Filter tasks by tag");
		change(tagFilter, "later");
		expect(linkNames()).toEqual(["Active task"]);
		change(tagFilter, "");
		expect(linkNames()).toHaveLength(3);

		const statusFilter = getByLabelText("Filter tasks by status");
		change(statusFilter, "done");
		expect(linkNames()).toEqual(["Done task"]);
		change(statusFilter, "in_progress");
		expect(linkNames()).toEqual(["Active task"]);
		change(statusFilter, "all");
		expect(linkNames()).toHaveLength(3);

		input(search, "nothing matches this");
		expect(getByText("No tasks match your filters.")).toBeInTheDocument();
		expect(
			queryByRole("link", { name: "Overdue task" }),
		).not.toBeInTheDocument();
		expect(queryByText("Overdue task")).not.toBeInTheDocument();
	});
});
