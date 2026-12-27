import { within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test } from "vitest";
import {
	change,
	click,
	input,
	renderApp,
	settle,
	storedState,
	submit,
} from "../test/app-test-utils";
import {
	makeProject,
	makeState,
	makeTask,
	makeTemplate,
} from "../test/fixtures";

function detailState() {
	return makeState({
		projects: [makeProject({ id: "proj-1", name: "Home" })],
		templates: [makeTemplate({ id: "tpl-1", name: "Release" })],
		tasks: [
			makeTask({
				id: "task-1",
				title: "Full task",
				description: "Task description",
				notes: "Task notes",
				status: "todo",
				projectId: "proj-1",
				tags: ["alpha", "beta"],
				dueDate: "2099-01-02",
				estimateMinutes: 45,
			}),
			makeTask({ id: "task-2", title: "Bare task", status: "done" }),
		],
	});
}

function statusBar(): HTMLElement {
	const label = Array.from(document.querySelectorAll("span")).find((span) =>
		span.textContent?.startsWith("Status:"),
	);
	if (!label?.parentElement) throw new Error("Status bar not found");
	return label.parentElement;
}

describe("TaskDetailPage", () => {
	test("shows a not-found fallback for unknown tasks", () => {
		const { getByRole } = renderApp({
			path: "/tasks/missing",
			state: detailState(),
		});
		expect(
			getByRole("heading", { name: "Task not found" }),
		).toBeInTheDocument();
		expect(getByRole("link", { name: "Back to tasks" })).toHaveAttribute(
			"href",
			"/tasks",
		);
	});

	test("renders a task with all optional fields populated", () => {
		const { getByRole, getByLabelText } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		expect(getByRole("heading", { name: "Full task" })).toBeInTheDocument();
		expect(getByLabelText("Task title")).toHaveValue("Full task");
		expect(getByLabelText("Task description")).toHaveValue("Task description");
		expect(getByLabelText("Task notes")).toHaveValue("Task notes");
		expect(getByLabelText("Task project")).toHaveValue("proj-1");
		expect(getByLabelText("Task tags")).toHaveValue("alpha, beta");
		expect(getByLabelText("Task due date")).toHaveValue("2099-01-02");
		expect(getByLabelText("Task estimate")).toHaveValue(45);

		const bar = statusBar();
		expect(bar).toHaveTextContent("Status: To do");
		expect(within(bar).getByRole("button", { name: "Start" })).toBeEnabled();
		expect(within(bar).getByRole("button", { name: "Pause" })).toBeDisabled();
		expect(
			within(bar).getByRole("button", { name: "Mark done" }),
		).toBeEnabled();
		expect(within(bar).getByRole("button", { name: "Reopen" })).toBeDisabled();

		expect(getByLabelText("Checklist template")).toHaveValue("");
		expect(getByRole("button", { name: "Attach checklist" })).toBeDisabled();
		expect(document.body).toHaveTextContent("No checklist attached.");
	});

	test("renders a task with optional fields absent", () => {
		const { getByLabelText, getByRole } = renderApp({
			path: "/tasks/task-2",
			state: detailState(),
		});

		expect(getByLabelText("Task title")).toHaveValue("Bare task");
		expect(getByLabelText("Task description")).toHaveValue("");
		expect(getByLabelText("Task notes")).toHaveValue("");
		expect(getByLabelText("Task project")).toHaveValue("");
		expect(getByLabelText("Task tags")).toHaveValue("");
		expect(getByLabelText("Task due date")).toHaveValue("");
		expect(getByLabelText("Task estimate")).toHaveValue(null);

		const bar = statusBar();
		expect(bar).toHaveTextContent("Status: Done");
		expect(within(bar).getByRole("button", { name: "Start" })).toBeDisabled();
		expect(within(bar).getByRole("button", { name: "Pause" })).toBeDisabled();
		expect(
			within(bar).getByRole("button", { name: "Mark done" }),
		).toBeDisabled();
		expect(within(bar).getByRole("button", { name: "Reopen" })).toBeEnabled();
		expect(getByRole("link", { name: "Back to tasks" })).toHaveAttribute(
			"href",
			"/tasks",
		);
	});

	test("moves a task through its status transitions", () => {
		const { getByRole } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});
		const bar = statusBar();

		click(within(bar).getByRole("button", { name: "Start" }));
		expect(bar).toHaveTextContent("Status: In progress");
		expect(within(bar).getByRole("button", { name: "Start" })).toBeDisabled();
		expect(within(bar).getByRole("button", { name: "Pause" })).toBeEnabled();

		click(within(bar).getByRole("button", { name: "Pause" }));
		expect(bar).toHaveTextContent("Status: To do");

		click(within(bar).getByRole("button", { name: "Mark done" }));
		expect(bar).toHaveTextContent("Status: Done");
		expect(within(bar).getByRole("button", { name: "Reopen" })).toBeEnabled();

		click(within(bar).getByRole("button", { name: "Reopen" }));
		expect(bar).toHaveTextContent("Status: To do");
		expect(getByRole("heading", { name: "Full task" })).toBeInTheDocument();
	});

	test("saves edited fields and clears optional ones", () => {
		const { getByLabelText, getByRole } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		const titleInput = getByLabelText("Task title");
		const form = titleInput.closest("form")!;
		input(titleInput, "Edited task");
		input(getByLabelText("Task description"), "Edited description");
		input(getByLabelText("Task notes"), "Edited notes");
		change(getByLabelText("Task project"), "");
		input(getByLabelText("Task tags"), "gamma, delta, gamma");
		input(getByLabelText("Task due date"), "");
		input(getByLabelText("Task estimate"), "");
		submit(form);

		expect(getByRole("heading", { name: "Edited task" })).toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!;
		expect(saved.tasks[0]).toMatchObject({
			id: "task-1",
			title: "Edited task",
			description: "Edited description",
			notes: "Edited notes",
			tags: ["gamma", "delta"],
		});
		expect(saved.tasks[0]!.projectId).toBeUndefined();
		expect(saved.tasks[0]!.dueDate).toBeUndefined();
		expect(saved.tasks[0]!.estimateMinutes).toBeUndefined();
	});

	test("surfaces task validation errors and recovers", () => {
		const { getByLabelText, getByRole, queryByRole } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		const titleInput = getByLabelText("Task title");
		const form = titleInput.closest("form")!;
		input(titleInput, "   ");
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Task title is required.");

		input(titleInput, "Recovered task");
		submit(form);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(
			getByRole("heading", { name: "Recovered task" }),
		).toBeInTheDocument();
	});

	test("attaches, runs, and detaches a task checklist", () => {
		const { getByLabelText, getByRole, queryByRole } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		const templateSelect = getByLabelText("Checklist template");
		expect(getByRole("button", { name: "Attach checklist" })).toBeDisabled();
		expect(document.body).toHaveTextContent("No checklist attached.");

		change(templateSelect, "tpl-1");
		click(getByRole("button", { name: "Attach checklist" }));

		expect(document.body).not.toHaveTextContent("No checklist attached.");
		expect(document.body).toHaveTextContent("0 / 3 completed");
		expect(
			getByRole("button", { name: "Detach checklist" }),
		).toBeInTheDocument();

		const firstRow = () =>
			Array.from(document.querySelectorAll("li")).find((row) =>
				row.textContent?.includes("First"),
			)!;
		expect(firstRow()).toHaveTextContent("Ready");
		click(within(firstRow()).getByRole("button", { name: "Start" }));
		expect(firstRow()).toHaveTextContent("In progress");
		click(within(firstRow()).getByRole("button", { name: "Complete" }));
		expect(firstRow()).toHaveTextContent("Done");
		expect(document.body).toHaveTextContent("1 / 3 completed");

		click(getByRole("button", { name: "Detach checklist" }));
		expect(document.body).toHaveTextContent("No checklist attached.");
		expect(
			queryByRole("button", { name: "Detach checklist" }),
		).not.toBeInTheDocument();
	});

	test("deletes a task after confirmation and returns to the list", async () => {
		const { getByRole, queryByRole, queryByText } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		click(getByRole("button", { name: "Delete task" }));
		let dialog = getByRole("dialog", { name: "Delete task" });
		expect(dialog).toHaveTextContent(
			"This removes the task and its checklist.",
		);
		click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();

		click(getByRole("button", { name: "Delete task" }));
		dialog = getByRole("dialog", { name: "Delete task" });
		click(within(dialog).getByRole("button", { name: "Delete task" }));
		await settle();

		expect(getByRole("heading", { name: "Tasks" })).toBeInTheDocument();
		expect(queryByText("Full task")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Bare task" })).toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.tasks.map((task) => task.id)).toEqual(["task-2"]);
	});
});
