import { fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import {
	change,
	click,
	dragElement,
	input,
	renderApp,
	storedState,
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

function hold(button: Element): void {
	fireEvent.pointerDown(button);
	vi.advanceTimersByTime(500);
	fireEvent.pointerUp(button);
	fireEvent.click(button);
	flush();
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

		expect(getByRole("link", { name: "Another task" })).toHaveAttribute(
			"href",
			"/tasks/task-5",
		);
		const doneCheckbox = (title: string) =>
			within(rowFor(container, title)).getByRole("checkbox", {
				name: "Done",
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

		click(doneCheckbox("First task"));
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("Blocked task")).toBeEnabled();

		const linkNames = () =>
			Array.from(
				container.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);

		const search = getByLabelText("Search tasks");
		input(search, "supplier");
		expect(linkNames()).toEqual(["Active task"]);
		input(search, "First");
		expect(linkNames()).toEqual(["First task"]);
		input(search, "another");
		expect(linkNames()).toEqual(["Another task"]);
		input(search, "");
		expect(linkNames()).toHaveLength(5);

		const statusFilter = getByLabelText("Filter tasks by status");
		change(statusFilter, "done");
		expect(linkNames()).toEqual(["First task", "Done task"]);
		change(statusFilter, "todo");
		expect(linkNames()).toEqual([
			"Active task",
			"Blocked task",
			"Another task",
		]);
		change(statusFilter, "all");
		expect(linkNames()).toHaveLength(5);

		input(search, "nothing matches this");
		expect(getByText("No tasks match your filters.")).toBeInTheDocument();
		expect(queryByRole("link", { name: "First task" })).not.toBeInTheDocument();
	});

	test("sorts tasks by ready now and next readiness from the DAG", () => {
		const { container, getByLabelText } = renderApp({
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
		const linkNames = () =>
			Array.from(
				container.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);
		expect(linkNames()).toEqual([
			"Later",
			"Blocked",
			"Ready",
			"After done",
			"Other",
			"Done task",
		]);

		const sort = getByLabelText("Sort tasks");
		change(sort, "ready");
		expect(linkNames()).toEqual([
			"Ready",
			"After done",
			"Other",
			"Later",
			"Blocked",
			"Done task",
		]);
		change(sort, "next");
		expect(linkNames()).toEqual([
			"Ready",
			"After done",
			"Other",
			"Blocked",
			"Later",
			"Done task",
		]);
		change(sort, "manual");
		expect(linkNames()).toEqual([
			"Later",
			"Blocked",
			"Ready",
			"After done",
			"Other",
			"Done task",
		]);
	});

	test("bounds drag reordering to the active sort group", async () => {
		const { container, getByLabelText } = renderApp({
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
		const linkNames = () =>
			Array.from(
				container.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);
		change(getByLabelText("Sort tasks"), "next");
		expect(linkNames()).toEqual([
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
		expect(linkNames()).toEqual([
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
		expect(linkNames()).toEqual([
			"Other",
			"Ready",
			"Blocked",
			"Later",
			"Done task",
		]);
	});

	test("toggles right join mode and toggles selected task dependencies", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		const firstRow = rowFor(container, "First task");
		const otherRow = rowFor(container, "Another task");
		const secondRow = rowFor(container, "Active task");
		const blockedRow = rowFor(container, "Blocked task");
		const toggle = within(firstRow).getByRole("button", {
			name: "Right join First task",
		});
		expect(toggle).toHaveAttribute("aria-pressed", "false");

		click(toggle);
		expect(toggle).toHaveAttribute("aria-pressed", "true");

		const otherToggle = within(otherRow).getByRole("button", {
			name: "Left join Another task",
		});
		expect(otherToggle).toHaveAttribute("aria-pressed", "false");
		click(otherToggle);
		expect(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			}),
		).toHaveAttribute("aria-pressed", "true");
		click(
			within(secondRow).getByRole("button", {
				name: "Left join Active task",
			}),
		);
		const blockedToggle = within(blockedRow).getByRole("button", {
			name: "Left join Blocked task",
		});
		expect(blockedToggle).toHaveAttribute("aria-pressed", "true");
		click(blockedToggle);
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

		click(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			}),
		);
		expect(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Left join Another task",
			}),
		).toHaveAttribute("aria-pressed", "false");
		click(
			within(rowFor(container, "Active task")).getByRole("button", {
				name: "Left join Active task",
			}),
		);
		window.dispatchEvent(new Event("pagehide"));
		flush();
		saved = storedState()!.tasks;
		expect(saved.find((task) => task.id === "task-5")!.dependsOn).toEqual([]);
		expect(saved.find((task) => task.id === "task-2")!.dependsOn).toEqual([]);

		click(toggle);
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
		const firstRow = rowFor(container, "First task");
		const rightToggle = within(firstRow).getByRole("button", {
			name: "Right join First task",
		});
		const leftToggle = within(firstRow).getByRole("button", {
			name: "Left join First task",
		});
		click(rightToggle);
		expect(rightToggle).toHaveAttribute("aria-pressed", "true");
		expect(leftToggle).toHaveAttribute("aria-pressed", "false");
		const otherLeftToggle = within(rowFor(container, "Another task")).getByRole(
			"button",
			{ name: "Left join Another task" },
		);
		const otherRightToggle = within(rowFor(container, "Another task")).getByRole(
			"button",
			{ name: "Right join Another task" },
		);
		expect(otherLeftToggle).toBeEnabled();
		expect(otherRightToggle).toBeDisabled();

		click(leftToggle);
		expect(rightToggle).toHaveAttribute("aria-pressed", "false");
		expect(leftToggle).toHaveAttribute("aria-pressed", "true");
		expect(otherLeftToggle).toBeDisabled();
		expect(otherRightToggle).toBeEnabled();

		click(leftToggle);
		expect(leftToggle).toHaveAttribute("aria-pressed", "false");
		expect(otherLeftToggle).toBeEnabled();
		expect(otherRightToggle).toBeEnabled();

		click(otherLeftToggle);
		expect(leftToggle).toHaveAttribute("aria-pressed", "false");
		expect(otherLeftToggle).toHaveAttribute("aria-pressed", "true");

		click(otherLeftToggle);
		expect(otherLeftToggle).toHaveAttribute("aria-pressed", "false");
	});

	test("toggles clicked tasks into the selected task dependencies in left join mode", () => {
		const { container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		click(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Left join First task",
			}),
		);
		const otherToggle = within(rowFor(container, "Another task")).getByRole(
			"button",
			{ name: "Right join Another task" },
		);
		expect(otherToggle).toHaveAttribute("aria-pressed", "false");
		click(otherToggle);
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

		click(
			within(rowFor(container, "Another task")).getByRole("button", {
				name: "Right join Another task",
			}),
		);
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
		click(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Left join First task",
			}),
		);
		click(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Right join Blocked task",
			}),
		);
		expect(getByRole("alert")).toHaveTextContent(
			"Dependencies must not form a cycle.",
		);
	});

	test("shows an error when right join would create a cycle", () => {
		const { getByRole, queryByRole, container } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
		click(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Right join Blocked task",
			}),
		);
		click(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Left join First task",
			}),
		);
		expect(getByRole("alert")).toHaveTextContent(
			"Dependencies must not form a cycle.",
		);
		click(
			within(rowFor(container, "Blocked task")).getByRole("button", {
				name: "Right join Blocked task",
			}),
		);
		expect(queryByRole("alert")).not.toBeInTheDocument();
	});

	test("applies bulk status changes to selected tasks", () => {
		vi.useFakeTimers();
		const { container, getByText, queryByText, getByRole, queryByRole } =
			renderApp({
				path: "/tasks",
				state: tasksState(),
			});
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

		click(bulkToggle());
		expect(bulkToggle()).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox("Blocked task")).toHaveAttribute(
			"aria-checked",
			"true",
		);

		click(bulkToggle());
		expect(bulkToggle()).toHaveAttribute("aria-checked", "false");
		expect(doneCheckbox("First task")).toHaveAttribute("aria-checked", "false");
		expect(doneCheckbox("Blocked task")).toHaveAttribute(
			"aria-checked",
			"false",
		);
		expect(doneCheckbox("Blocked task")).toBeDisabled();

		click(doneCheckbox("First task"));
		expect(bulkToggle()).toHaveAttribute("aria-checked", "mixed");
		expect(bulkToggle().querySelector('path[d="M5.5 8h5"]')).not.toBeNull();

		click(bulkToggle());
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

		click(getByRole("button", { name: "Clear selection" }));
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
		hold(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Right join First task",
			}),
		);
		const bulkGroup = getByRole("group", { name: "Bulk actions" });
		click(within(bulkGroup).getByRole("checkbox", { name: "Done" }));
		expect(getByRole("alert")).toHaveTextContent("Task is locked.");
		expect(
			within(rowFor(container, "Blocked task")).getByRole("checkbox", {
				name: "Done",
			}),
		).toHaveAttribute("aria-checked", "false");

		click(
			within(rowFor(container, "First task")).getByRole("button", {
				name: "Right join First task",
			}),
		);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(
			queryByRole("group", { name: "Bulk actions" }),
		).not.toBeInTheDocument();
	});

	test("deletes selected tasks after confirmation", () => {
		vi.useFakeTimers();
		const { container, getByRole, getByText, queryByRole } = renderApp({
			path: "/tasks",
			state: tasksState(),
		});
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
		click(getByRole("button", { name: "Delete" }));
		const dialog = getByRole("dialog", { name: "Delete selected tasks" });
		click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(
			queryByRole("dialog", { name: "Delete selected tasks" }),
		).not.toBeInTheDocument();
		expect(getByText("2 selected")).toBeInTheDocument();

		click(getByRole("button", { name: "Delete" }));
		click(getByRole("button", { name: "Delete selected tasks" }));
		expect(queryByRole("link", { name: "First task" })).not.toBeInTheDocument();
		expect(
			queryByRole("link", { name: "Blocked task" }),
		).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Another task" })).toBeInTheDocument();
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

	test("toggles joined rows selected by holding join buttons outside join mode", () => {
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
		const { getByRole, getByLabelText, queryByRole, queryByLabelText } =
			renderApp({
				path: "/tasks",
				state: tasksState(),
			});
		const graphButton = getByRole("button", { name: "Graph view" });
		expect(graphButton).toHaveAttribute("aria-pressed", "false");
		expect(
			queryByRole("region", { name: "Task graph" }),
		).not.toBeInTheDocument();
		const search = getByLabelText("Search tasks");
		expect(search).toBeInTheDocument();
		expect(graphButton.parentElement).toBe(search.parentElement);

		click(graphButton);
		expect(graphButton).toHaveAttribute("aria-pressed", "true");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.graphView).toBe(true);
		expect(queryByLabelText("Search tasks")).not.toBeInTheDocument();
		const graph = getByRole("region", { name: "Task graph" });
		expect(
			within(graph).getByRole("link", { name: "First task" }),
		).toHaveAttribute("href", "/tasks/task-1");
		expect(
			within(graph).getByRole("link", { name: "Blocked task" }),
		).toHaveAttribute("href", "/tasks/task-4");
		expect(graph.querySelector('[data-edge="task-1->task-4"]')).not.toBeNull();

		click(graphButton);
		expect(graphButton).toHaveAttribute("aria-pressed", "false");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.graphView).toBe(false);
		expect(
			queryByRole("region", { name: "Task graph" }),
		).not.toBeInTheDocument();
		expect(getByLabelText("Search tasks")).toBeInTheDocument();
		expect(queryByLabelText("Select First task")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "First task" })).toBeInTheDocument();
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
			const link = within(graph).getByRole("link", { name: title });
			return within(link.parentElement!).getByRole("checkbox", {
				name: "Done",
			});
		};
		const firstDone = doneToggle("First task");
		expect(firstDone).toHaveAttribute("aria-checked", "false");
		expect(doneToggle("Blocked task")).toBeDisabled();

		click(firstDone);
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
			within(graph).getByRole("link", { name: title }).parentElement!;
		expect(nodeFor("First task").style.top).toBe("32px");
		expect(nodeFor("Done task").style.top).toBe("126px");

		const handle = within(graph).getByLabelText("Drag First task");
		await dragElement(handle, nodeFor("Done task"));
		expect(nodeFor("Done task").style.top).toBe("79px");
		expect(nodeFor("First task").style.top).toBe("126px");

		click(getByRole("button", { name: "Graph view" }));
		const linkNames = () =>
			Array.from(
				container.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);
		expect(linkNames()).toEqual([
			"Active task",
			"Done task",
			"First task",
			"Blocked task",
			"Another task",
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
		const linkNames = () =>
			Array.from(
				container.querySelectorAll<HTMLAnchorElement>('a[href^="/tasks/"]'),
			).map((link) => link.textContent);
		expect(linkNames()).toEqual([
			"First task",
			"Active task",
			"Done task",
			"Blocked task",
			"Another task",
		]);

		const handle = within(rowFor(container, "First task")).getByLabelText(
			"Drag First task",
		);
		await dragElement(handle, rowFor(container, "Done task"));
		expect(linkNames()).toEqual([
			"Active task",
			"Done task",
			"First task",
			"Blocked task",
			"Another task",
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
});
