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
import { makeState, makeTask, makeTemplate } from "../test/fixtures";

function detailState() {
	return makeState({
		templates: [makeTemplate({ id: "tpl-1", name: "Release" })],
		tasks: [
			makeTask({
				id: "task-1",
				title: "Full task",
				notes: "Task notes",
				status: "todo",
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

	test("renders a task with title and notes only", () => {
		const { getByRole, getByLabelText, queryByLabelText } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		expect(getByRole("heading", { name: "Full task" })).toBeInTheDocument();
		expect(getByLabelText("Task title")).toHaveValue("Full task");
		expect(getByLabelText("Task notes")).toHaveValue("Task notes");
		for (const label of [
			"Task description",
			"Task tags",
			"Task due date",
			"Task estimate",
		]) {
			expect(queryByLabelText(label)).not.toBeInTheDocument();
		}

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

	test("renders a done task with empty notes", () => {
		const { getByLabelText, getByRole } = renderApp({
			path: "/tasks/task-2",
			state: detailState(),
		});

		expect(getByLabelText("Task title")).toHaveValue("Bare task");
		expect(getByLabelText("Task notes")).toHaveValue("");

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

	test("saves edited title and notes", () => {
		const { getByLabelText, getByRole } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		const titleInput = getByLabelText("Task title");
		input(titleInput, "Edited task");
		input(getByLabelText("Task notes"), "Edited notes");
		submit(titleInput.closest("form")!);

		expect(getByRole("heading", { name: "Edited task" })).toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.tasks[0]!;
		expect(saved).toMatchObject({
			id: "task-1",
			title: "Edited task",
			notes: "Edited notes",
		});
		expect(saved).not.toHaveProperty("description");
		expect(saved).not.toHaveProperty("tags");
		expect(saved).not.toHaveProperty("dueDate");
		expect(saved).not.toHaveProperty("estimateMinutes");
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
