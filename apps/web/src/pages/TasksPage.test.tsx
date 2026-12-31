import { cleanup, fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { dragElement, renderApp, storedState } from "../test/app-test-utils";
import { makeState, makeTask } from "../test/fixtures";

const featureFlags = vi.hoisted(() => ({ joinMode: true, graphView: true }));

vi.mock("../lib/features", () => ({ featureFlags }));

afterEach(() => {
	featureFlags.joinMode = true;
	featureFlags.graphView = true;
});

function tasksState() {
	return makeState({
		tasks: [
			makeTask({
				id: "task-1",
				title: "First task",
				status: "todo",
				createdAt: "2026-12-27T10:00:00.000Z",
			}),
			makeTask({
				id: "task-2",
				title: "Active task",
			}),
			makeTask({
				id: "task-3",
				title: "Done task",
				status: "done",
			}),
			makeTask({
				id: "task-4",
				title: "Blocked task",
				status: "todo",
				dependsOn: ["task-1"],
			}),
			makeTask({
				id: "task-5",
				title: "Another task",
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

function taskTitles(root: HTMLElement): string[] {
	return Array.from(root.querySelectorAll<HTMLElement>("li")).map((row) => {
		const handle = row.querySelector<HTMLElement>(
			'button[aria-label^="Drag "]',
		);
		return handle!.getAttribute("aria-label")!.slice("Drag ".length);
	});
}

function hold(button: Element): void {
	fireEvent.pointerDown(button);
	vi.advanceTimersByTime(500);
	fireEvent.pointerUp(button);
	fireEvent.click(button);
	flush();
}

function enterJoinMode(container: HTMLElement): void {
	flush(() => fireEvent.click(within(container).getByRole("button", { name: "Join mode" })));
}

describe("TasksPage", () => {
	test("creates tasks and surfaces validation errors", () => {
		const { getByRole, getByLabelText, queryByRole, getByText } = renderApp({
			path: "/tasks",
		});

		const titleInput = getByLabelText("New task title");
		const form = titleInput.closest("form")!;

		flush(() => fireEvent.submit(form));
		expect(getByRole("alert")).toHaveTextContent("Task title is required.");

		flush(() => fireEvent.input(titleInput, { target: { value: "Write tests" } }));
		flush(() => fireEvent.submit(form));
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(titleInput).toHaveValue("");
		expect(getByText("Write tests")).toBeInTheDocument();
	});

	test("edits task titles inline", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		const row = rowFor(container, "First task");
		flush(() => fireEvent.click(within(row).getByRole("button", { name: "First task" })));
		const titleInput = within(row).getByRole("textbox", {
			name: "Task title",
		});
		flush(() => fireEvent.input(titleInput, { target: { value: "Renamed task" } }));
		fireEvent.keyDown(titleInput, { key: "Enter" });
		flush();
		expect(within(container).getByText("Renamed task")).toBeInTheDocument();
		expect(
			within(container).getByRole("button", { name: "Renamed task" }),
		).toHaveFocus();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(
			storedState()!.tasks.find((task) => task.id === "task-1")!.title,
		).toBe("Renamed task");
	});

	test("renders tasks and filters by query and status", () => {
		const { getByLabelText, getByRole, getByText, queryByText, container } =
			renderApp({
				path: "/tasks",
				state: tasksState(),
			});

		expect(getByText("Another task")).toBeInTheDocument();
		const doneCheckbox = (title: string) =>
			within(rowFor(container, title)).getByRole("checkbox", {
				name: "Done",
			});
		const blockedTitle = () =>
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Blocked task",
			});
		expect(doneCheckbox("Another task")).toHaveAttribute(
			"aria-checked",
			"false",
		);
		expect(doneCheckbox("Another task")).toBeEnabled();
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "false");
		expect(doneCheckbox("Active task")).toHaveAttribute(
			"aria-checked",
			"false",
		);
		expect(doneCheckbox("Done task")).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("Blocked task")).toHaveAttribute(
			"aria-checked",
			"false",
		);
		expect(doneCheckbox("Blocked task")).toBeDisabled();
		expect(
			within(blockedTitle()).getByTitle(
				"1 dependency required to be completed",
			),
		).toHaveTextContent("1");

		flush(() => fireEvent.click(doneCheckbox("First task")));
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("Blocked task")).toBeEnabled();
		expect(
			within(blockedTitle()).queryByTitle(/required to be completed/),
		).not.toBeInTheDocument();

		const titles = () => taskTitles(container);

		const search = getByLabelText("Search tasks");
		flush(() => fireEvent.input(search, { target: { value: "Active" } }));
		expect(titles()).toEqual(["Active task"]);
		flush(() => fireEvent.input(search, { target: { value: "First" } }));
		expect(titles()).toEqual(["First task"]);
		flush(() => fireEvent.input(search, { target: { value: "another" } }));
		expect(titles()).toEqual(["Another task"]);
		flush(() => fireEvent.input(search, { target: { value: "" } }));
		expect(titles()).toHaveLength(5);

		const statusFilter = () =>
			getByRole("button", { name: /Filter tasks by status/ });
		expect(statusFilter()).toHaveAccessibleName("Filter tasks by status: All");
		flush(() => fireEvent.click(statusFilter()));
		expect(titles()).toEqual(["Active task", "Blocked task", "Another task"]);
		expect(statusFilter()).toHaveAccessibleName(
			"Filter tasks by status: Ready",
		);
		flush(() => fireEvent.click(statusFilter()));
		expect(titles()).toEqual(["First task", "Done task"]);
		expect(statusFilter()).toHaveAccessibleName(
			"Filter tasks by status: Completed",
		);
		flush(() => fireEvent.click(statusFilter()));
		expect(titles()).toHaveLength(5);
		expect(statusFilter()).toHaveAccessibleName("Filter tasks by status: All");

		flush(() => fireEvent.input(search, { target: { value: "nothing matches this" } }));
		expect(getByText("No tasks match your filters.")).toBeInTheDocument();
		expect(queryByText("First task")).not.toBeInTheDocument();
	});

	test("cycles the theme from the heading button", () => {
		const { getByRole } = renderApp({
			path: "/tasks",
			state: makeState({
				preferences: { theme: "light", graphView: false },
			}),
		});
		const heading = getByRole("heading", { name: "Tasks" });
		const themeButton = () => getByRole("button", { name: /Theme/ });
		expect(heading.parentElement).toContainElement(themeButton());
		expect(themeButton()).toHaveAccessibleName("Theme: Light");
		expect(document.documentElement).not.toHaveClass("dark");

		flush(() => fireEvent.click(themeButton()));
		expect(themeButton()).toHaveAccessibleName("Theme: Dark");
		expect(document.documentElement).toHaveClass("dark");

		flush(() => fireEvent.click(themeButton()));
		expect(themeButton()).toHaveAccessibleName("Theme: System");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.theme).toBe("system");
	});

	test("orders tasks by readiness wave and completion status without headings", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: [
					makeTask({ id: "later", title: "Later", dependsOn: ["blocked"] }),
					makeTask({ id: "blocked", title: "Blocked", dependsOn: ["ready"] }),
					makeTask({ id: "ready", title: "Ready" }),
					makeTask({
						id: "after-done",
						title: "After done",
						dependsOn: ["done"],
					}),
					makeTask({ id: "other", title: "Other" }),
					makeTask({ id: "done", title: "Done task", status: "done" }),
				],
			}),
		});
		expect(taskTitles(container)).toEqual([
			"Ready",
			"After done",
			"Other",
			"Blocked",
			"Later",
			"Done task",
		]);
		expect(container.querySelectorAll("h2")).toHaveLength(0);
	});

	test("keeps tasks completed in the current view in place until reload", () => {
		const first = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: [
					makeTask({ id: "a", title: "Alpha" }),
					makeTask({ id: "b", title: "Beta" }),
					makeTask({ id: "c", title: "Gamma" }),
				],
			}),
		});
		expect(taskTitles(first.container)).toEqual(["Alpha", "Beta", "Gamma"]);

		flush(() => fireEvent.click(within(rowFor(first.container, "Alpha")).getByRole("checkbox", {
				name: "Done",
			})));
		expect(taskTitles(first.container)).toEqual(["Alpha", "Beta", "Gamma"]);

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!;
		cleanup();

		const second = renderApp({ path: "/tasks", state: saved });
		expect(taskTitles(second.container)).toEqual(["Beta", "Gamma", "Alpha"]);
	});

	test("moves tasks that are marked incomplete after being completed", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: [
					makeTask({ id: "done", title: "Done task", status: "done" }),
					makeTask({ id: "a", title: "Alpha" }),
					makeTask({ id: "b", title: "Beta" }),
				],
			}),
		});
		expect(taskTitles(container)).toEqual(["Alpha", "Beta", "Done task"]);
		const checkbox = () =>
			within(rowFor(container, "Done task")).getByRole("checkbox", {
				name: "Done",
			});
		flush(() => fireEvent.click(checkbox()));
		expect(taskTitles(container)).toEqual(["Done task", "Alpha", "Beta"]);
		flush(() => fireEvent.click(checkbox()));
		expect(taskTitles(container)).toEqual(["Done task", "Alpha", "Beta"]);
	});

	test("bounds drag reordering to the active sort group", async () => {
		const { container } = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: [
					makeTask({ id: "later", title: "Later", dependsOn: ["blocked"] }),
					makeTask({ id: "blocked", title: "Blocked", dependsOn: ["ready"] }),
					makeTask({ id: "ready", title: "Ready" }),
					makeTask({ id: "other", title: "Other" }),
					makeTask({ id: "done", title: "Done task", status: "done" }),
				],
			}),
		});
		expect(taskTitles(container)).toEqual([
			"Ready",
			"Other",
			"Blocked",
			"Later",
			"Done task",
		]);

		await dragElement(
			within(rowFor(container, "Ready")).getByLabelText("Drag Ready"),
			rowFor(container, "Blocked"),
		);
		expect(taskTitles(container)).toEqual([
			"Ready",
			"Other",
			"Blocked",
			"Later",
			"Done task",
		]);

		await dragElement(
			within(rowFor(container, "Ready")).getByLabelText("Drag Ready"),
			rowFor(container, "Other"),
		);
		expect(taskTitles(container)).toEqual([
			"Other",
			"Ready",
			"Blocked",
			"Later",
			"Done task",
		]);
	});

	test("toggles join mode to show join icons and join tasks", () => {
		const { container, getByRole, queryByRole } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		const joinModeButton = getByRole("button", { name: "Join mode" });
		expect(joinModeButton).toHaveAttribute("aria-pressed", "false");
		expect(queryByRole("group", { name: "Join mode" })).not.toBeInTheDocument();
		expect(
			queryByRole("button", { name: "Right join First task" }),
		).not.toBeInTheDocument();

		flush(() => fireEvent.click(joinModeButton));
		expect(joinModeButton).toHaveAttribute("aria-pressed", "true");
		expect(
			within(container).getAllByRole("group", { name: "Join mode" }),
		).toHaveLength(5);

		flush(() => fireEvent.click(within(rowFor(container, "First task")).getByRole("button", {
				name: "Right join First task",
			})));
		flush(() => fireEvent.click(within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			})));
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(
			storedState()!.tasks.find((task) => task.id === "task-5")!.dependsOn,
		).toEqual(["task-1"]);

		flush(() => fireEvent.click(joinModeButton));
		expect(joinModeButton).toHaveAttribute("aria-pressed", "false");
		expect(queryByRole("group", { name: "Join mode" })).not.toBeInTheDocument();
		expect(
			queryByRole("button", { name: "Right join First task" }),
		).not.toBeInTheDocument();
	});

	test("toggles right join mode and toggles selected task dependencies", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		enterJoinMode(container);
		const firstRow = rowFor(container, "First task");
		const otherRow = rowFor(container, "Another task");
		const secondRow = rowFor(container, "Active task");
		const blockedRow = rowFor(container, "Blocked task");
		const toggle = within(firstRow).getByRole("button", {
			name: "Right join First task",
		});
		expect(toggle).toHaveAttribute("aria-pressed", "false");

		flush(() => fireEvent.click(toggle));
		expect(toggle).toHaveAttribute("aria-pressed", "true");

		const otherToggle = within(otherRow).getByRole("button", {
			name: "Left join Another task",
		});
		expect(otherToggle).toHaveAttribute("aria-pressed", "false");
		flush(() => fireEvent.click(otherToggle));
		expect(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			}),
		).toHaveAttribute("aria-pressed", "true");
		flush(() => fireEvent.click(within(secondRow).getByRole("button", {
				name: "Left join Active task",
			})));
		const blockedToggle = within(blockedRow).getByRole("button", {
			name: "Left join Blocked task",
		});
		expect(blockedToggle).toHaveAttribute("aria-pressed", "true");
		flush(() => fireEvent.click(blockedToggle));
		expect(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Left join Blocked task",
			}),
		).toHaveAttribute("aria-pressed", "false");

		window.dispatchEvent(new Event("pagehide"));
		flush();
		let saved = storedState()!.tasks;
		expect(saved.find((task) => task.id === "task-5")!.dependsOn).toEqual([
			"task-1",
		]);
		expect(saved.find((task) => task.id === "task-2")!.dependsOn).toEqual([
			"task-1",
		]);
		expect(saved.find((task) => task.id === "task-4")!.dependsOn).toEqual([]);

		flush(() => fireEvent.click(within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			})));
		expect(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			}),
		).toHaveAttribute("aria-pressed", "false");
		flush(() => fireEvent.click(within(rowFor(container, "Active task")).getByRole("button", {
				name: "Left join Active task",
			})));
		window.dispatchEvent(new Event("pagehide"));
		flush();
		saved = storedState()!.tasks;
		expect(saved.find((task) => task.id === "task-5")!.dependsOn).toEqual([]);
		expect(saved.find((task) => task.id === "task-2")!.dependsOn).toEqual([]);

		flush(() => fireEvent.click(toggle));
		expect(toggle).toHaveAttribute("aria-pressed", "false");
		expect(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			}),
		).toHaveAttribute("aria-pressed", "false");
	});

	test("switches between right and left join modes", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		enterJoinMode(container);
		const firstRow = rowFor(container, "First task");
		const rightToggle = within(firstRow).getByRole("button", {
			name: "Right join First task",
		});
		const leftToggle = within(firstRow).getByRole("button", {
			name: "Left join First task",
		});
		flush(() => fireEvent.click(rightToggle));
		expect(rightToggle).toHaveAttribute("aria-pressed", "true");
		expect(leftToggle).toHaveAttribute("aria-pressed", "false");
		const otherLeftToggle = within(rowFor(container, "Another task")).getByRole(
			"button",
			{ name: "Left join Another task" },
		);
		const otherRightToggle = within(
			rowFor(container, "Another task"),
		).getByRole("button", { name: "Right join Another task" });
		expect(otherLeftToggle).toBeEnabled();
		expect(otherRightToggle).toBeDisabled();

		flush(() => fireEvent.click(leftToggle));
		expect(rightToggle).toHaveAttribute("aria-pressed", "false");
		expect(leftToggle).toHaveAttribute("aria-pressed", "true");
		expect(otherLeftToggle).toBeDisabled();
		expect(otherRightToggle).toBeEnabled();

		flush(() => fireEvent.click(leftToggle));
		expect(leftToggle).toHaveAttribute("aria-pressed", "false");
		expect(otherLeftToggle).toBeEnabled();
		expect(otherRightToggle).toBeEnabled();

		flush(() => fireEvent.click(otherLeftToggle));
		expect(leftToggle).toHaveAttribute("aria-pressed", "false");
		expect(otherLeftToggle).toHaveAttribute("aria-pressed", "true");

		flush(() => fireEvent.click(otherLeftToggle));
		expect(otherLeftToggle).toHaveAttribute("aria-pressed", "false");
	});

	test("toggles clicked tasks into the selected task dependencies in left join mode", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		enterJoinMode(container);
		flush(() => fireEvent.click(within(rowFor(container, "First task")).getByRole("button", {
				name: "Left join First task",
			})));
		const otherToggle = within(rowFor(container, "Another task")).getByRole(
			"button",
			{ name: "Right join Another task" },
		);
		expect(otherToggle).toHaveAttribute("aria-pressed", "false");
		flush(() => fireEvent.click(otherToggle));
		expect(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Right join Another task",
			}),
		).toHaveAttribute("aria-pressed", "true");

		window.dispatchEvent(new Event("pagehide"));
		flush();
		let saved = storedState()!.tasks;
		expect(saved.find((task) => task.id === "task-1")!.dependsOn).toEqual([
			"task-5",
		]);

		flush(() => fireEvent.click(within(rowFor(container, "Another task")).getByRole("button", {
				name: "Right join Another task",
			})));
		expect(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Right join Another task",
			}),
		).toHaveAttribute("aria-pressed", "false");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		saved = storedState()!.tasks;
		expect(saved.find((task) => task.id === "task-1")!.dependsOn).toEqual([]);
	});

	test("shows an error when left join would create a cycle", () => {
		const { getByRole, container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		enterJoinMode(container);
		flush(() => fireEvent.click(within(rowFor(container, "First task")).getByRole("button", {
				name: "Left join First task",
			})));
		flush(() => fireEvent.click(within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Right join Blocked task",
			})));
		expect(getByRole("alert")).toHaveTextContent(
			"Dependencies must not form a cycle.",
		);
	});

	test("shows an error when right join would create a cycle", () => {
		const { getByRole, queryByRole, container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		enterJoinMode(container);
		flush(() => fireEvent.click(within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Right join Blocked task",
			})));
		flush(() => fireEvent.click(within(rowFor(container, "First task")).getByRole("button", {
				name: "Left join First task",
			})));
		expect(getByRole("alert")).toHaveTextContent(
			"Dependencies must not form a cycle.",
		);
		flush(() => fireEvent.click(within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Right join Blocked task",
			})));
		expect(queryByRole("alert")).not.toBeInTheDocument();
	});

	test("applies bulk status changes to selected tasks", () => {
		vi.useFakeTimers();
		const { container, getByText, queryByText, getByRole, queryByRole } =
			renderApp({
				path: "/tasks",
				state: tasksState(),
			});
		enterJoinMode(container);
		expect(
			queryByRole("group", { name: "Bulk actions" }),
		).not.toBeInTheDocument();
		hold(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Left join Blocked task",
			}),
		);
		hold(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Right join First task",
			}),
		);
		expect(getByText("2 selected")).toBeInTheDocument();
		const bulkGroup = getByRole("group", { name: "Bulk actions" });
		expect(bulkGroup.parentElement).toBe(
			within(container).getByLabelText("Search tasks").parentElement,
		);
		const bulkToggle = () =>
			within(bulkGroup).getByRole("checkbox", { name: "Done" });
		const doneCheckbox = (title: string) =>
			within(rowFor(container, title)).getByRole("checkbox", {
				name: "Done",
			});

		expect(bulkToggle()).toHaveAttribute("aria-checked", "false");
		expect(bulkToggle().querySelector('path[d="M5.5 8h5"]')).toBeNull();

		flush(() => fireEvent.click(bulkToggle()));
		expect(bulkToggle()).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("Blocked task")).toHaveAttribute(
			"aria-checked",
			"true",
		);

		flush(() => fireEvent.click(bulkToggle()));
		expect(bulkToggle()).toHaveAttribute("aria-checked", "false");
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "false");
		expect(doneCheckbox("Blocked task")).toHaveAttribute(
			"aria-checked",
			"false",
		);
		expect(doneCheckbox("Blocked task")).toBeDisabled();

		flush(() => fireEvent.click(doneCheckbox("First task")));
		expect(bulkToggle()).toHaveAttribute("aria-checked", "mixed");
		expect(bulkToggle().querySelector('path[d="M5.5 8h5"]')).not.toBeNull();

		flush(() => fireEvent.click(bulkToggle()));
		expect(bulkToggle()).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("Blocked task")).toHaveAttribute(
			"aria-checked",
			"true",
		);

		hold(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Left join Blocked task",
			}),
		);
		expect(getByText("1 selected")).toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.tasks;
		expect(saved.find((task) => task.id === "task-1")).toMatchObject({
			status: "done",
		});
		expect(saved.find((task) => task.id === "task-4")).toMatchObject({
			status: "done",
		});

		flush(() => fireEvent.click(getByRole("button", { name: "Clear selection" })));
		expect(queryByText("1 selected")).not.toBeInTheDocument();
		expect(
			queryByRole("group", { name: "Bulk actions" }),
		).not.toBeInTheDocument();
	});

	test("surfaces bulk status errors and clears selection when entering join mode", () => {
		vi.useFakeTimers();
		const { container, getByRole, queryByRole } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		enterJoinMode(container);
		hold(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Right join First task",
			}),
		);
		const bulkGroup = getByRole("group", { name: "Bulk actions" });
		flush(() => fireEvent.click(within(bulkGroup).getByRole("checkbox", { name: "Done" })));
		expect(getByRole("alert")).toHaveTextContent("Task is locked.");
		expect(
			within(rowFor(container, "Blocked task")).getByRole("checkbox", {
				name: "Done",
			}),
		).toHaveAttribute("aria-checked", "false");

		flush(() => fireEvent.click(within(rowFor(container, "First task")).getByRole("button", {
				name: "Right join First task",
			})));
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(
			queryByRole("group", { name: "Bulk actions" }),
		).not.toBeInTheDocument();
	});

	test("deletes a task from its row action", () => {
		const { container, queryByText } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		flush(() => fireEvent.click(within(rowFor(container, "First task")).getByRole("button", {
				name: "Delete First task",
			})));
		expect(queryByText("First task")).not.toBeInTheDocument();
		expect(
			within(rowFor(container, "Blocked task")).getByRole("checkbox", {
				name: "Done",
			}),
		).toBeEnabled();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.tasks.map((task) => task.id)).not.toContain("task-1");
	});

	test("clears a deleted completed task from the selection", () => {
		vi.useFakeTimers();
		const { container, getByRole, queryByText } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		flush(() =>
			fireEvent.click(
				within(rowFor(container, "First task")).getByRole("checkbox", {
					name: "Done",
				}),
			),
		);
		flush(() =>
			fireEvent.click(getByRole("button", { name: "Join mode" })),
		);
		hold(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Left join Blocked task",
			}),
		);
		expect(getByRole("group", { name: "Bulk actions" })).toHaveTextContent(
			"1 selected",
		);
		flush(() =>
			fireEvent.click(
				within(rowFor(container, "First task")).getByRole("button", {
					name: "Delete First task",
				}),
			),
		);
		expect(queryByText("First task")).not.toBeInTheDocument();
		expect(queryByText("1 selected")).not.toBeInTheDocument();
	});

	test("deletes selected tasks after confirmation", () => {
		vi.useFakeTimers();
		const { container, getByRole, getByText, queryByRole, queryByText } =
			renderApp({
				path: "/tasks",
				state: tasksState(),
			});
		enterJoinMode(container);
		hold(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Left join Blocked task",
			}),
		);
		hold(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Right join First task",
			}),
		);
		flush(() => fireEvent.click(getByRole("button", { name: "Delete" })));
		const dialog = getByRole("dialog", { name: "Delete selected tasks" });
		flush(() => fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" })));
		expect(
			queryByRole("dialog", { name: "Delete selected tasks" }),
		).not.toBeInTheDocument();
		expect(getByText("2 selected")).toBeInTheDocument();

		flush(() => fireEvent.click(getByRole("button", { name: "Delete" })));
		flush(() => fireEvent.click(getByRole("button", { name: "Delete selected tasks" })));
		expect(queryByText("First task")).not.toBeInTheDocument();
		expect(queryByText("Blocked task")).not.toBeInTheDocument();
		expect(getByText("Another task")).toBeInTheDocument();
		expect(
			queryByRole("group", { name: "Bulk actions" }),
		).not.toBeInTheDocument();

		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!.tasks;
		expect(saved.map((task) => task.id)).toEqual([
			"task-2",
			"task-3",
			"task-5",
		]);
	});

	test("toggles joined rows selected by holding join buttons without an active join selection", () => {
		vi.useFakeTimers();
		const { container, queryByRole } = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: [
					makeTask({ id: "a", title: "Alpha", dependsOn: ["b", "c"] }),
					makeTask({ id: "b", title: "Beta" }),
					makeTask({ id: "c", title: "Gamma" }),
					makeTask({ id: "d", title: "Delta", dependsOn: ["a"] }),
					makeTask({ id: "e", title: "Epsilon", dependsOn: ["b"] }),
				],
			}),
		});
		enterJoinMode(container);
		const cardForTitle = (title: string) =>
			rowFor(container, title).firstElementChild as HTMLElement;
		const alphaLeft = () =>
			within(rowFor(container, "Alpha")).getByRole("button", {
				name: "Left join Alpha",
			});
		const alphaRight = () =>
			within(rowFor(container, "Alpha")).getByRole("button", {
				name: "Right join Alpha",
			});
		const holdButton = (title: string, name: string) =>
			hold(
				within(rowFor(container, title)).getByRole("button", {
					name,
				}),
			);

		hold(alphaLeft());
		expect(alphaLeft()).toHaveAttribute("aria-pressed", "false");
		expect(cardForTitle("Beta")).toHaveClass("bg-sky-50");
		expect(cardForTitle("Gamma")).toHaveClass("bg-sky-50");
		expect(cardForTitle("Alpha")).toHaveClass("bg-white");
		expect(cardForTitle("Delta")).toHaveClass("bg-white");

		hold(alphaLeft());
		expect(cardForTitle("Beta")).toHaveClass("bg-white");
		expect(cardForTitle("Gamma")).toHaveClass("bg-white");
		expect(
			queryByRole("group", { name: "Bulk actions" }),
		).not.toBeInTheDocument();

		holdButton("Epsilon", "Left join Epsilon");
		expect(cardForTitle("Beta")).toHaveClass("bg-sky-50");
		hold(alphaLeft());
		expect(cardForTitle("Beta")).toHaveClass("bg-sky-50");
		expect(cardForTitle("Gamma")).toHaveClass("bg-sky-50");
		expect(
			within(container).getByRole("group", { name: "Bulk actions" }),
		).toHaveTextContent("2 selected");

		hold(alphaLeft());
		expect(
			queryByRole("group", { name: "Bulk actions" }),
		).not.toBeInTheDocument();

		hold(alphaRight());
		expect(cardForTitle("Delta")).toHaveClass("bg-sky-50");
		holdButton("Delta", "Left join Delta");
		expect(cardForTitle("Alpha")).toHaveClass("bg-sky-50");
		hold(alphaRight());
		expect(cardForTitle("Delta")).toHaveClass("bg-white");
		expect(cardForTitle("Alpha")).toHaveClass("bg-sky-50");
		expect(
			within(container).getByRole("group", { name: "Bulk actions" }),
		).toHaveTextContent("1 selected");

		holdButton("Beta", "Left join Beta");
		expect(cardForTitle("Alpha")).toHaveClass("bg-sky-50");
		expect(cardForTitle("Beta")).toHaveClass("bg-white");
		expect(cardForTitle("Gamma")).toHaveClass("bg-white");
		expect(
			within(rowFor(container, "Alpha")).queryByLabelText("Select Alpha"),
		).not.toBeInTheDocument();
	});

	test("toggles graph view of tasks and dependencies", () => {
		const {
			getByRole,
			getByLabelText,
			getByText,
			queryByRole,
			queryByLabelText,
		} = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		const graphButton = getByRole("button", { name: "Graph view" });
		const joinModeButton = () => getByRole("button", { name: "Join mode" });
		expect(graphButton).toHaveAttribute("aria-pressed", "false");
		expect(joinModeButton()).toHaveAttribute("aria-pressed", "false");
		expect(queryByRole("group", { name: "Join mode" })).not.toBeInTheDocument();
		expect(
			queryByRole("region", { name: "Task graph" }),
		).not.toBeInTheDocument();
		const search = getByLabelText("Search tasks");
		expect(search).toBeInTheDocument();
		expect(graphButton.parentElement).toBe(search.parentElement);
		flush(() => fireEvent.click(joinModeButton()));
		expect(joinModeButton()).toHaveAttribute("aria-pressed", "true");

		flush(() => fireEvent.click(graphButton));
		expect(graphButton).toHaveAttribute("aria-pressed", "true");
		expect(
			queryByRole("button", { name: "Join mode" }),
		).not.toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.graphView).toBe(true);
		expect(queryByLabelText("Search tasks")).not.toBeInTheDocument();
		const graph = getByRole("region", { name: "Task graph" });
		expect(within(graph).getByText("First task")).toBeInTheDocument();
		expect(within(graph).getByText("Blocked task")).toBeInTheDocument();
		expect(within(graph).queryByRole("link")).not.toBeInTheDocument();
		expect(graph.querySelector('[data-edge="task-1->task-4"]')).not.toBeNull();

		flush(() => fireEvent.click(graphButton));
		expect(graphButton).toHaveAttribute("aria-pressed", "false");
		expect(joinModeButton()).toHaveAttribute("aria-pressed", "false");
		expect(queryByRole("group", { name: "Join mode" })).not.toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.graphView).toBe(false);
		expect(
			queryByRole("region", { name: "Task graph" }),
		).not.toBeInTheDocument();
		expect(getByLabelText("Search tasks")).toBeInTheDocument();
		expect(queryByLabelText("Select First task")).not.toBeInTheDocument();
		expect(getByText("First task")).toBeInTheDocument();
	});

	test("restores graph view from saved preferences", () => {
		const { getByRole, queryByLabelText } = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: tasksState().tasks,
				preferences: { theme: "system", graphView: true },
			}),
		});

		expect(getByRole("button", { name: "Graph view" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(queryByLabelText("Search tasks")).not.toBeInTheDocument();
		expect(getByRole("region", { name: "Task graph" })).toBeInTheDocument();
	});

	test("updates task status from graph view", () => {
		const { getByRole } = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: tasksState().tasks,
				preferences: { theme: "system", graphView: true },
			}),
		});
		const graph = getByRole("region", { name: "Task graph" });
		const doneToggle = (title: string) => {
			const handle = within(graph).getByLabelText(`Drag ${title}`);
			return within(handle.parentElement!).getByRole("checkbox", {
				name: "Done",
			});
		};
		const firstDone = doneToggle("First task");
		expect(firstDone).toHaveAttribute("aria-checked", "false");
		expect(doneToggle("Blocked task")).toBeDisabled();

		flush(() => fireEvent.click(firstDone));
		expect(doneToggle("First task")).toHaveAttribute("aria-checked", "true");
		expect(doneToggle("Blocked task")).toBeEnabled();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(
			storedState()!.tasks.find((task) => task.id === "task-1")!.status,
		).toBe("done");
	});

	test("reorders tasks from graph view using the shared list order", async () => {
		const { container, getByRole } = renderApp({
			path: "/tasks",
			state: makeState({
				tasks: tasksState().tasks,
				preferences: { theme: "system", graphView: true },
			}),
		});
		const graph = getByRole("region", { name: "Task graph" });
		const nodeFor = (title: string) =>
			within(graph).getByLabelText(`Drag ${title}`).parentElement!;
		expect(nodeFor("First task").style.top).toBe("32px");
		expect(nodeFor("Done task").style.top).toBe("126px");

		const handle = within(graph).getByLabelText("Drag First task");
		await dragElement(handle, nodeFor("Done task"));
		expect(nodeFor("Done task").style.top).toBe("79px");
		expect(nodeFor("First task").style.top).toBe("126px");

		flush(() => fireEvent.click(getByRole("button", { name: "Graph view" })));
		expect(taskTitles(container)).toEqual([
			"Active task",
			"First task",
			"Another task",
			"Blocked task",
			"Done task",
		]);
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.tasks.map((task) => task.id)).toEqual([
			"task-2",
			"task-3",
			"task-1",
			"task-4",
			"task-5",
		]);
	});

	test("reorders tasks by dragging the handle and persists the order", async () => {
		const { container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		expect(taskTitles(container)).toEqual([
			"First task",
			"Active task",
			"Another task",
			"Blocked task",
			"Done task",
		]);

		const handle = within(rowFor(container, "First task")).getByLabelText(
			"Drag First task",
		);
		await dragElement(handle, rowFor(container, "Active task"));
		expect(taskTitles(container)).toEqual([
			"Active task",
			"First task",
			"Another task",
			"Blocked task",
			"Done task",
		]);

		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.tasks.map((task) => task.id)).toEqual([
			"task-2",
			"task-1",
			"task-3",
			"task-4",
			"task-5",
		]);
	});

	test("hides join mode when its feature flag is disabled", () => {
		featureFlags.joinMode = false;
		const { getByRole, queryByRole } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});

		expect(
			queryByRole("button", { name: "Join mode" }),
		).not.toBeInTheDocument();
		expect(getByRole("button", { name: "Graph view" })).toHaveClass("ml-auto");
		expect(getByRole("list")).toBeInTheDocument();
	});

	test("hides and disables graph view when its feature flag is disabled", () => {
		featureFlags.graphView = false;
		const { getByRole, queryByRole } = renderApp({
			path: "/tasks",
			state: {
				...tasksState(),
				preferences: { theme: "system", graphView: true },
			},
		});

		expect(
			queryByRole("button", { name: "Graph view" }),
		).not.toBeInTheDocument();
		expect(
			queryByRole("region", { name: "Task graph" }),
		).not.toBeInTheDocument();
		expect(getByRole("list")).toBeInTheDocument();
		expect(getByRole("button", { name: "Join mode" })).toBeInTheDocument();
	});
});
