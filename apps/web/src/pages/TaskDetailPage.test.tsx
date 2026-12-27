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
			makeTask({ id: "task-4", title: "Other task", status: "todo" }),
		],
	});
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

	test("renders task fields and dependencies", () => {
		const {
			getByRole,
			getByLabelText,
			getByText,
			queryByRole,
			queryByLabelText,
		} = renderApp({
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

		const group = getByRole("group", { name: "Status" });
		expect(
			within(group).getByRole("button", { name: "Ready" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(group).getByRole("button", { name: "Started" }),
		).toBeEnabled();
		expect(
			within(group).getByRole("button", { name: "Completed" }),
		).toBeEnabled();

		expect(getByRole("checkbox", { name: "Bare task" })).not.toBeChecked();
		expect(getByRole("checkbox", { name: "Blocked task" })).not.toBeChecked();
		expect(getByRole("checkbox", { name: "Other task" })).not.toBeChecked();
		expect(queryByLabelText("Full task")).not.toBeInTheDocument();

		const search = getByLabelText("Search dependencies");
		input(search, "bare");
		expect(getByRole("checkbox", { name: "Bare task" })).toBeInTheDocument();
		expect(
			queryByRole("checkbox", { name: "Blocked task" }),
		).not.toBeInTheDocument();
		input(search, "nothing matches");
		expect(queryByRole("checkbox")).not.toBeInTheDocument();
		expect(getByText("No tasks match.")).toBeInTheDocument();
		input(search, "");
		expect(getByRole("checkbox", { name: "Other task" })).toBeInTheDocument();
	});

	test("renders a terminal task", () => {
		const { getByLabelText, getByRole } = renderApp({
			path: "/tasks/task-2",
			state: detailState(),
		});

		expect(getByLabelText("Task title")).toHaveValue("Bare task");
		expect(getByLabelText("Task notes")).toHaveValue("");

		const group = getByRole("group", { name: "Status" });
		expect(
			within(group).getByRole("button", { name: "Completed" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(within(group).getByRole("button", { name: "Ready" })).toBeEnabled();
		expect(
			within(group).getByRole("button", { name: "Started" }),
		).toBeEnabled();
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
		const group = getByRole("group", { name: "Status" });
		expect(
			within(group).getByRole("button", { name: "Ready" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(group).getByRole("button", { name: "Started" }),
		).toBeDisabled();
		expect(
			within(group).getByRole("button", { name: "Completed" }),
		).toBeDisabled();
	});

	test("moves a task through ready, started, and completed", () => {
		const { getByRole } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});
		const group = getByRole("group", { name: "Status" });

		click(within(group).getByRole("button", { name: "Started" }));
		expect(
			within(group).getByRole("button", { name: "Started" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(group).getByRole("button", { name: "Completed" }),
		).toHaveAttribute("aria-pressed", "false");

		click(within(group).getByRole("button", { name: "Completed" }));
		expect(
			within(group).getByRole("button", { name: "Completed" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(group).getByRole("button", { name: "Started" }),
		).toHaveAttribute("aria-pressed", "false");

		click(within(group).getByRole("button", { name: "Ready" }));
		expect(
			within(group).getByRole("button", { name: "Ready" }),
		).toHaveAttribute("aria-pressed", "true");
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

	test("deletes a task after confirmation", async () => {
		const { getByRole, queryByRole, queryByText } = renderApp({
			path: "/tasks/task-1",
			state: detailState(),
		});

		click(getByRole("button", { name: "Delete task" }));
		let dialog = getByRole("dialog", { name: "Delete task" });
		expect(dialog).toHaveTextContent("This removes the task.");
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
		const saved = storedState()!.tasks;
		expect(saved.map((task) => task.id)).toEqual([
			"task-2",
			"task-3",
			"task-4",
		]);
		expect(saved.find((task) => task.id === "task-3")!.dependsOn).toEqual([]);
	});
});
