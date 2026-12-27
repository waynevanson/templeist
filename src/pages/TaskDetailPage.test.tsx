import { within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test } from "vitest";
import {
	check,
	click,
	input,
	renderApp,
	settle,
	storedState,
	submit,
} from "../test/app-test-utils";
import { makeState, makeTask, NOW } from "../test/fixtures";

function detailState() {
	return makeState({
		tasks: [
			makeTask({
				id: "task-1",
				title: "Full task",
				notes: "Task notes",
				status: "todo",
			}),
			makeTask({
				id: "task-2",
				title: "Bare task",
				status: "done",
				completedAt: NOW,
			}),
			makeTask({
				id: "task-3",
				title: "Blocked task",
				status: "todo",
				dependsOn: ["task-1"],
			}),
			makeTask({ id: "task-4", title: "Skippable", status: "todo" }),
			makeTask({ id: "child-1", title: "Child one", parentId: "task-1" }),
			makeTask({
				id: "child-2",
				title: "Child two",
				parentId: "task-1",
				dependsOn: ["child-1"],
			}),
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

function rowFor(title: string): HTMLElement {
	const row = Array.from(document.querySelectorAll("li")).find((item) =>
		item.textContent?.includes(title),
	);
	if (!row) throw new Error(`No row for ${title}`);
	return row;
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

	test("renders task fields, dependencies, and checklist items", () => {
		const { getByRole, getByLabelText, queryByLabelText, queryByText } =
			renderApp({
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
		expect(bar).toHaveTextContent("Status: Ready");
		expect(within(bar).getByRole("button", { name: "Start" })).toBeEnabled();
		expect(within(bar).getByRole("button", { name: "Pause" })).toBeDisabled();
		expect(within(bar).getByRole("button", { name: "Complete" })).toBeEnabled();
		expect(within(bar).getByRole("button", { name: "Skip" })).toBeEnabled();

		expect(getByRole("checkbox", { name: "Bare task" })).not.toBeChecked();
		expect(getByRole("checkbox", { name: "Blocked task" })).not.toBeChecked();
		expect(getByRole("checkbox", { name: "Skippable" })).not.toBeChecked();
		expect(queryByLabelText("Child one")).not.toBeInTheDocument();

		expect(queryByText("No checklist items yet.")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Child one" })).toHaveAttribute(
			"href",
			"/tasks/child-1",
		);
		expect(rowFor("Child one")).toHaveTextContent("Ready");
		expect(rowFor("Child two")).toHaveTextContent("Locked");
	});

	test("renders a terminal task with an empty checklist", () => {
		const { getByLabelText, queryByText, getByRole, getByText } = renderApp({
			path: "/tasks/task-2",
			state: detailState(),
		});

		expect(getByLabelText("Task title")).toHaveValue("Bare task");
		expect(getByLabelText("Task notes")).toHaveValue("");
		expect(getByText("No checklist items yet.")).toBeInTheDocument();
		expect(queryByText("Child one")).not.toBeInTheDocument();

		const bar = statusBar();
		expect(bar).toHaveTextContent("Status: Done");
		for (const name of ["Start", "Pause", "Complete", "Skip"]) {
			expect(within(bar).getByRole("button", { name })).toBeDisabled();
		}
		expect(getByRole("link", { name: "Back to tasks" })).toHaveAttribute(
			"href",
			"/tasks",
		);
	});

	test("shows locked state for blocked tasks", () => {
		const { getByRole } = renderApp({
			path: "/tasks/task-3",
			state: detailState(),
		});
		expect(getByRole("checkbox", { name: "Full task" })).toBeChecked();
		const bar = statusBar();
		expect(bar).toHaveTextContent("Status: Locked");
		expect(within(bar).getByRole("button", { name: "Start" })).toBeDisabled();
		expect(within(bar).getByRole("button", { name: "Pause" })).toBeDisabled();
		expect(
			within(bar).getByRole("button", { name: "Complete" }),
		).toBeDisabled();
		expect(within(bar).getByRole("button", { name: "Skip" })).toBeDisabled();
	});

	test("moves a task through start, pause, and complete", () => {
		renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});
		const bar = statusBar();

		click(within(bar).getByRole("button", { name: "Start" }));
		expect(bar).toHaveTextContent("Status: In progress");
		expect(within(bar).getByRole("button", { name: "Start" })).toBeDisabled();
		expect(within(bar).getByRole("button", { name: "Pause" })).toBeEnabled();

		click(within(bar).getByRole("button", { name: "Pause" }));
		expect(bar).toHaveTextContent("Status: Ready");

		click(within(bar).getByRole("button", { name: "Complete" }));
		expect(bar).toHaveTextContent("Status: Done");
		for (const name of ["Start", "Pause", "Complete", "Skip"]) {
			expect(within(bar).getByRole("button", { name })).toBeDisabled();
		}
	});

	test("skips a task from the status bar", () => {
		renderApp({
			path: "/tasks/task-4",
			state: detailState(),
		});
		const bar = statusBar();
		click(within(bar).getByRole("button", { name: "Skip" }));
		expect(bar).toHaveTextContent("Status: Skipped");
		expect(within(bar).getByRole("button", { name: "Start" })).toBeDisabled();
	});

	test("runs child checklist actions and unlocks dependents", () => {
		renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		expect(rowFor("Child two")).toHaveTextContent("Locked");
		click(
			within(rowFor("Child one")).getByRole("button", { name: "Complete" }),
		);
		expect(rowFor("Child one")).toHaveTextContent("Done");
		expect(rowFor("Child two")).toHaveTextContent("Ready");

		click(within(rowFor("Child two")).getByRole("button", { name: "Start" }));
		expect(rowFor("Child two")).toHaveTextContent("In progress");
	});

	test("adds checklist items with validation", () => {
		const { getByLabelText, getByRole, queryByRole, queryByText } = renderApp({
			path: "/tasks/task-2",
			state: detailState(),
		});
		expect(queryByText("No checklist items yet.")).toBeInTheDocument();

		const itemInput = getByLabelText("New checklist item title");
		const form = itemInput.closest("form")!;
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Task title is required.");

		input(itemInput, "Sub item");
		submit(form);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(itemInput).toHaveValue("");
		expect(queryByText("No checklist items yet.")).not.toBeInTheDocument();
		expect(rowFor("Sub item")).toHaveTextContent("Ready");

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.tasks.find(
			(task) => task.title === "Sub item",
		)!;
		expect(saved.parentId).toBe("task-2");
	});

	test("saves title, notes, and dependencies with validation", () => {
		const { getByLabelText, getByRole, queryByRole } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		const titleInput = getByLabelText("Task title");
		const form = titleInput.closest("form")!;
		input(titleInput, "Edited task");
		input(getByLabelText("Task notes"), "Edited notes");
		const bareDependency = getByRole("checkbox", { name: "Bare task" });
		const blockedDependency = getByRole("checkbox", { name: "Blocked task" });
		check(bareDependency, true);
		check(blockedDependency, true);
		check(blockedDependency, false);
		check(blockedDependency, true);
		submit(form);
		expect(getByRole("alert")).toHaveTextContent(
			"Dependencies must not form a cycle.",
		);

		check(blockedDependency, false);
		submit(form);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(getByRole("heading", { name: "Edited task" })).toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.tasks.find((task) => task.id === "task-1")!;
		expect(saved).toMatchObject({
			title: "Edited task",
			notes: "Edited notes",
			dependsOn: ["task-2"],
		});
	});

	test("deletes a task and its checklist after confirmation", async () => {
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
		expect(queryByText("Child one")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Bare task" })).toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.tasks;
		expect(saved.map((task) => task.id)).toEqual([
			"task-2",
			"task-3",
			"task-4",
		]);
		expect(saved.find((task) => task.id === "task-3")!.dependsOn).toEqual([]);
	});
});
