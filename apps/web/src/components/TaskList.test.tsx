import { fireEvent, render, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import type { Task } from "../domain/types";
import { dragElement, settle } from "../test/app-test-utils";
import { makeTask } from "../test/fixtures";
import TaskList from "./TaskList";

function rowFor(container: HTMLElement, title: string): HTMLElement {
	const row = within(container)
		.getAllByRole("listitem")
		.find((item) => item.textContent?.includes(title));
	if (!row) throw new Error(`No row for ${title}`);
	return row;
}

function cardFor(row: HTMLElement): HTMLElement {
	const card = row.firstElementChild;
	if (!(card instanceof HTMLElement)) throw new Error("Row card not found");
	return card;
}

function overlayCard(): HTMLElement {
	const card = document.querySelector<HTMLElement>(
		".dnd-overlay [data-drag-card]",
	);
	if (!card) throw new Error("Overlay card not found");
	return card;
}

function centerOf(element: HTMLElement): { x: number; y: number } {
	const rect = element.getBoundingClientRect();
	return {
		x: rect.left + rect.width / 2,
		y: rect.top + rect.height / 2,
	};
}

describe("TaskList", () => {
	test("renders done checkboxes and dispatches status changes", () => {
		const tasks: Task[] = [
			makeTask({ id: "ready", title: "Ready task" }),
			makeTask({ id: "locked", title: "Locked task", dependsOn: ["ready"] }),
			makeTask({
				id: "unlocked",
				title: "Unlocked task",
				dependsOn: ["done"],
			}),
			makeTask({ id: "done", title: "Done task", status: "done" }),
		];
		const onStatusChange = vi.fn();
		const onJoinClick = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={onStatusChange}
				onReorder={() => {}}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={onJoinClick}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));

		expect(within(container).getByRole("list")).toHaveClass("flex", "flex-col");
		const readyRow = rowFor(container, "Ready task");
		expect(within(readyRow).getByText("Ready task")).toHaveClass("font-medium");
		expect(within(readyRow).getByText("Ready task")).not.toHaveClass(
			"line-through",
		);
		expect(within(readyRow).queryByRole("link")).not.toBeInTheDocument();
		expect(
			within(readyRow).queryByRole("group", { name: "Join mode" }),
		).not.toBeInTheDocument();
		expect(
			within(readyRow).queryByRole("button", { name: "Right join Ready task" }),
		).not.toBeInTheDocument();
		fireEvent.click(cardFor(readyRow));
		expect(onJoinClick).not.toHaveBeenCalled();
		const readyCheckbox = within(readyRow).getByRole("checkbox", {
			name: "Done",
		});
		expect(readyCheckbox).toHaveAttribute("aria-checked", "false");
		expect(readyCheckbox).toBeEnabled();
		fireEvent.click(readyCheckbox);
		expect(onStatusChange.mock.calls).toEqual([["ready", "done"]]);

		const lockedRow = rowFor(container, "Locked task");
		const lockedCheckbox = within(lockedRow).getByRole("checkbox", {
			name: "Done",
		});
		expect(lockedCheckbox).toHaveAttribute("aria-checked", "false");
		expect(lockedCheckbox).toBeDisabled();
		const lockedTitle = within(lockedRow).getByRole("button", {
			name: "Locked task",
		});
		expect(
			within(lockedTitle).getByTitle("1 dependency required to be completed"),
		).toHaveTextContent("1");

		const unlockedRow = rowFor(container, "Unlocked task");
		const unlockedCheckbox = within(unlockedRow).getByRole("checkbox", {
			name: "Done",
		});
		expect(unlockedCheckbox).toBeEnabled();
		expect(
			within(unlockedRow).queryByTitle(/required to be completed/),
		).not.toBeInTheDocument();
		fireEvent.click(unlockedCheckbox);
		expect(onStatusChange.mock.calls.slice(1)).toEqual([["unlocked", "done"]]);

		const doneRow = rowFor(container, "Done task");
		expect(within(doneRow).getByText("Done task")).toHaveClass("line-through");
		const doneCheckbox = within(doneRow).getByRole("checkbox", {
			name: "Done",
		});
		expect(doneCheckbox).toHaveAttribute("aria-checked", "true");
		expect(doneCheckbox).toBeEnabled();
		fireEvent.click(doneCheckbox);
		expect(onStatusChange.mock.calls.slice(2)).toEqual([["done", "todo"]]);
	});

	test("renders a delete action to the left of the done checkbox", () => {
		const tasks = [makeTask({ id: "a", title: "First task" })];
		const onDelete = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
				onDelete={onDelete}
			/>
		));
		const row = rowFor(container, "First task");
		const deleteButton = within(row).getByRole("button", {
			name: "Delete First task",
		});
		const checkbox = within(row).getByRole("checkbox", { name: "Done" });
		expect(deleteButton.nextElementSibling).toBe(checkbox);
		fireEvent.click(deleteButton);
		expect(onDelete).toHaveBeenCalledWith("a");
	});

	test("shows the minimum dependency count inside the title button", () => {
		const shared = makeTask({ id: "shared", title: "Shared task" });
		const hidden = makeTask({ id: "hidden", title: "Hidden task" });
		const completed = makeTask({
			id: "completed",
			title: "Completed task",
			status: "done",
			dependsOn: ["hidden"],
		});
		const left = makeTask({
			id: "left",
			title: "Left task",
			dependsOn: ["shared"],
		});
		const right = makeTask({
			id: "right",
			title: "Right task",
			dependsOn: ["shared"],
		});
		const target = makeTask({
			id: "target",
			title: "Target task",
			dependsOn: ["completed", "left", "right"],
		});
		const tasks = [shared, hidden, completed, left, right, target];
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const title = within(rowFor(container, "Target task")).getByRole("button", {
			name: "Target task",
		});
		expect(
			within(title).getByTitle("3 dependencies required to be completed"),
		).toHaveTextContent("3");
	});

	test("edits task titles inline without changing row styling", () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
		];
		const onTitleChange = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				onTitleChange={onTitleChange}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const row = rowFor(container, "First task");
		const title = within(row).getByRole("button", { name: "First task" });
		expect(title).toHaveClass(
			"flex",
			"flex-1",
			"items-center",
			"px-3",
			"py-1.5",
			"font-medium",
			"transition-colors",
			"hover:bg-slate-100",
			"active:bg-slate-200",
			"focus-visible:outline-2",
		);
		const height = row.getBoundingClientRect().height;

		title.focus();
		expect(title).toHaveFocus();
		fireEvent.keyDown(title, { key: "a" });
		fireEvent.keyDown(title, { key: "Enter" });
		flush();
		const titleInput = within(row).getByRole("textbox", {
			name: "Task title",
		});
		expect(titleInput).toHaveValue("First task");
		expect(titleInput).toHaveFocus();
		expect(titleInput).toHaveClass(
			"flex",
			"flex-1",
			"items-center",
			"px-3",
			"py-1.5",
			"bg-transparent",
			"font-medium",
			"focus:outline-2",
			"focus:outline-solid",
		);
		expect(row.getBoundingClientRect().height).toBe(height);

		fireEvent.input(titleInput, { target: { value: "  Renamed task  " } });
		flush();
		fireEvent.keyDown(titleInput, { key: "a" });
		fireEvent.keyDown(titleInput, { key: "Enter" });
		flush();
		expect(onTitleChange.mock.calls).toEqual([["a", "Renamed task"]]);
		expect(
			within(row).queryByRole("textbox", { name: "Task title" }),
		).not.toBeInTheDocument();
		const restoredTitle = within(row).getByRole("button", {
			name: "First task",
		});
		expect(restoredTitle).toBeInTheDocument();
		expect(restoredTitle).toHaveFocus();

		fireEvent.click(restoredTitle);
		flush();
		const unchangedInput = within(row).getByRole("textbox", {
			name: "Task title",
		});
		fireEvent.keyDown(unchangedInput, { key: "Enter" });
		flush();
		expect(onTitleChange).toHaveBeenCalledTimes(1);

		fireEvent.click(within(row).getByRole("button", { name: "First task" }));
		flush();
		const emptyInput = within(row).getByRole("textbox", {
			name: "Task title",
		});
		fireEvent.input(emptyInput, { target: { value: "   " } });
		flush();
		fireEvent.blur(emptyInput);
		flush();
		expect(onTitleChange).toHaveBeenCalledTimes(1);

		fireEvent.click(within(row).getByRole("button", { name: "First task" }));
		flush();
		const escapeInput = within(row).getByRole("textbox", {
			name: "Task title",
		});
		fireEvent.input(escapeInput, { target: { value: "Cancelled" } });
		flush();
		fireEvent.keyDown(escapeInput, { key: "Escape" });
		flush();
		expect(onTitleChange).toHaveBeenCalledTimes(1);
		expect(
			within(row).queryByRole("textbox", { name: "Task title" }),
		).not.toBeInTheDocument();
		expect(
			within(row).getByRole("button", { name: "First task" }),
		).toHaveFocus();
	});

	test("reorders tasks via drag handles", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task" }),
		];
		const onReorder = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const first = rowFor(container, "First task");
		const second = rowFor(container, "Second task");
		const handle = within(first).getByLabelText("Drag First task");
		expect(handle).toHaveClass("touch-none");
		await dragElement(handle, second);
		expect(onReorder).toHaveBeenCalledWith("a", "b");
	});

	test("ignores self drops, outside drops, and canceled drags", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
		];
		const onReorder = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const first = rowFor(container, "First task");
		const handle = within(first).getByLabelText("Drag First task");
		const handleRect = handle.getBoundingClientRect();
		const center = {
			x: handleRect.left + handleRect.width / 2,
			y: handleRect.top + handleRect.height / 2,
		};

		await userEvent.pointer([
			{ coords: center, keys: "[MouseLeft>]" },
			{ coords: center, keys: "[/MouseLeft]" },
		]);
		await settle();
		expect(onReorder).not.toHaveBeenCalled();

		await userEvent.pointer([
			{ coords: center, keys: "[MouseLeft>]" },
			{ coords: { x: 1, y: 1 }, keys: "[/MouseLeft]" },
		]);
		await settle();
		expect(onReorder).not.toHaveBeenCalled();

		await userEvent.pointer({ coords: center, keys: "[MouseLeft>]" });
		await settle();
		fireEvent.keyDown(document.body, { key: "Escape" });
		await userEvent.pointer({ coords: center, keys: "[/MouseLeft]" });
		await settle();
		expect(onReorder).not.toHaveBeenCalled();
	});

	test("keeps dragged rows aligned on the vertical axis", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
		];
		const onReorder = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const first = rowFor(container, "First task");
		const handle = within(first).getByLabelText("Drag First task");
		const rowRect = first.getBoundingClientRect();
		const handleRect = handle.getBoundingClientRect();
		const start = {
			x: handleRect.left + handleRect.width / 2,
			y: handleRect.top + handleRect.height / 2,
		};

		await userEvent.pointer([{ coords: start, keys: "[MouseLeft>]" }]);
		await settle();
		await userEvent.pointer({
			coords: { x: start.x + 400, y: start.y + 20 },
		});
		await settle();
		const overlay = document.querySelector<HTMLElement>(".dnd-overlay")!;
		const overlayRect = overlay.getBoundingClientRect();
		expect(Math.round(overlayRect.left)).toBe(Math.round(rowRect.left));
		expect(Math.round(overlayRect.top)).toBe(Math.round(rowRect.top + 20));

		await userEvent.pointer([{ coords: start, keys: "[/MouseLeft]" }]);
		await settle();
		expect(onReorder).not.toHaveBeenCalled();
	});

	test("shifts rows downward and clears the preview while dragging", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task" }),
		];
		const onReorder = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const first = rowFor(container, "First task");
		const second = rowFor(container, "Second task");
		const third = rowFor(container, "Third task");
		const handle = within(first).getByLabelText("Drag First task");
		const start = centerOf(handle);
		const secondCenter = centerOf(second);
		const thirdCenter = centerOf(third);
		const rowStep = second.offsetTop - first.offsetTop;

		await userEvent.pointer([{ coords: start, keys: "[MouseLeft>]" }]);
		await settle();
		expect(cardFor(first)).toHaveClass("invisible");
		expect(cardFor(first).style.transform).toBe("");
		expect(overlayCard()).toHaveClass("outline-sky-400", "-outline-offset-1");

		await userEvent.pointer({ coords: secondCenter });
		await settle();
		expect(cardFor(second).style.transform).toBe(`translateY(-${rowStep}px)`);
		expect(cardFor(third).style.transform).toBe("");
		expect(overlayCard()).toHaveClass("outline-sky-400", "-outline-offset-1");

		await userEvent.pointer({ coords: thirdCenter });
		await settle();
		expect(cardFor(second).style.transform).toBe(`translateY(-${rowStep}px)`);
		expect(cardFor(third).style.transform).toBe(`translateY(-${rowStep}px)`);
		expect(overlayCard()).toHaveClass("outline-sky-400");

		await userEvent.pointer({ coords: { x: 1, y: 1000 } });
		await settle();
		expect(cardFor(first)).toHaveClass("invisible");
		expect(cardFor(second).style.transform).toBe("");
		expect(cardFor(third).style.transform).toBe("");
		expect(overlayCard()).toHaveClass("outline-sky-400");

		await userEvent.pointer({ coords: secondCenter });
		await settle();
		await userEvent.pointer([{ coords: secondCenter, keys: "[/MouseLeft]" }]);
		await settle();
		expect(onReorder).toHaveBeenCalledWith("a", "b");
		expect(cardFor(first)).not.toHaveClass("invisible");
		expect(cardFor(first).style.transform).toBe("");
		expect(cardFor(second).style.transform).toBe("");
		expect(cardFor(third).style.transform).toBe("");
		expect(overlayCard()).not.toHaveClass("outline-sky-400");
	});

	test("shifts rows upward while dragging toward the top", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task" }),
		];
		const onReorder = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const first = rowFor(container, "First task");
		const second = rowFor(container, "Second task");
		const third = rowFor(container, "Third task");
		const handle = within(third).getByLabelText("Drag Third task");
		const start = centerOf(handle);
		const firstCenter = centerOf(first);
		const secondCenter = centerOf(second);
		const rowStep =
			third.offsetHeight +
			(third.offsetTop - second.offsetTop - second.offsetHeight);

		await userEvent.pointer([{ coords: start, keys: "[MouseLeft>]" }]);
		await settle();
		expect(cardFor(third)).toHaveClass("invisible");
		expect(overlayCard()).toHaveClass("outline-sky-400", "-outline-offset-1");

		await userEvent.pointer({ coords: secondCenter });
		await settle();
		expect(cardFor(second).style.transform).toBe(`translateY(${rowStep}px)`);
		expect(cardFor(first).style.transform).toBe("");
		expect(overlayCard()).toHaveClass("outline-sky-400");

		await userEvent.pointer({ coords: firstCenter });
		await settle();
		expect(cardFor(first).style.transform).toBe(`translateY(${rowStep}px)`);
		expect(cardFor(second).style.transform).toBe(`translateY(${rowStep}px)`);
		expect(overlayCard()).toHaveClass("outline-sky-400");

		await userEvent.pointer([{ coords: firstCenter, keys: "[/MouseLeft]" }]);
		await settle();
		expect(onReorder).toHaveBeenCalledWith("c", "a");
		expect(cardFor(third)).not.toHaveClass("invisible");
		expect(cardFor(first).style.transform).toBe("");
		expect(cardFor(second).style.transform).toBe("");
		expect(overlayCard()).not.toHaveClass("outline-sky-400");
	});

	test("constrains dragged rows within the list bounds", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task" }),
		];
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const list = within(container).getByRole("list");
		const listRect = list.getBoundingClientRect();
		const second = rowFor(container, "Second task");
		const handle = within(second).getByLabelText("Drag Second task");
		const start = centerOf(handle);

		await userEvent.pointer([{ coords: start, keys: "[MouseLeft>]" }]);
		await settle();
		await userEvent.pointer({ coords: { x: start.x, y: 0 } });
		await settle();
		let overlay = document.querySelector<HTMLElement>(".dnd-overlay")!;
		expect(Math.round(overlay.getBoundingClientRect().top)).toBe(
			Math.round(listRect.top),
		);

		await userEvent.pointer({
			coords: { x: start.x, y: listRect.bottom + 200 },
		});
		await settle();
		overlay = document.querySelector<HTMLElement>(".dnd-overlay")!;
		expect(Math.round(overlay.getBoundingClientRect().bottom)).toBe(
			Math.round(listRect.bottom),
		);

		await userEvent.pointer([
			{
				coords: { x: start.x, y: listRect.bottom + 200 },
				keys: "[/MouseLeft]",
			},
		]);
		await settle();
	});

	test("supports right join mode interactions", () => {
		const tasks: Task[] = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task", dependsOn: ["a"] }),
		];
		const onToggleJoin = vi.fn();
		const onJoinClick = vi.fn();
		const onToggleJoinSelection = vi.fn();
		const onStatusChange = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={onStatusChange}
				onReorder={() => {}}
				joinSelection={{ mode: "right", taskId: "a" }}
				onToggleJoin={onToggleJoin}
				onJoinClick={onJoinClick}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={true}
				onToggleJoinSelection={onToggleJoinSelection}
			/>
		));

		const firstRow = rowFor(container, "First task");
		const secondRow = rowFor(container, "Second task");
		const thirdRow = rowFor(container, "Third task");
		const firstCard = cardFor(firstRow);
		const secondCard = cardFor(secondRow);
		expect(firstCard).not.toHaveClass("ring-indigo-500");
		expect(secondCard).not.toHaveClass("cursor-pointer");
		expect(secondCard).not.toHaveClass("ring-sky-400");
		expect(cardFor(thirdRow)).not.toHaveClass("ring-sky-400");
		expect(within(firstRow).getByLabelText("Drag First task")).toBeDisabled();
		expect(within(firstRow).getByText("First task").parentElement).toHaveClass(
			"opacity-40",
		);
		expect(within(firstRow).getByText("First task")).not.toHaveAttribute(
			"tabindex",
		);
		expect(
			within(firstRow).getByRole("checkbox", { name: "Done" }),
		).toBeDisabled();
		expect(
			within(firstRow).getByRole("button", { name: "Right join First task" }),
		).toBeEnabled();
		expect(within(secondRow).getByLabelText("Drag Second task")).toBeDisabled();
		expect(
			within(secondRow).getByText("Second task").parentElement,
		).toHaveClass("opacity-40");
		expect(within(secondRow).getByText("Second task")).not.toHaveAttribute(
			"tabindex",
		);
		expect(
			within(secondRow).getByRole("checkbox", { name: "Done" }),
		).toBeDisabled();
		expect(
			within(secondRow).getByRole("button", { name: "Right join Second task" }),
		).toBeDisabled();
		expect(
			within(secondRow).getByRole("button", { name: "Left join Second task" }),
		).toBeEnabled();
		const thirdLeftToggle = within(thirdRow).getByRole("button", {
			name: "Left join Third task",
		});
		expect(thirdLeftToggle).toHaveAttribute("aria-pressed", "true");
		expect(thirdLeftToggle).toHaveClass("bg-sky-600", "text-white");
		expect(
			within(thirdRow).getByRole("button", { name: "Right join Third task" }),
		).toBeDisabled();
		const secondLeftToggle = within(secondRow).getByRole("button", {
			name: "Left join Second task",
		});
		expect(secondLeftToggle).toHaveAttribute("aria-pressed", "false");
		expect(secondLeftToggle).toBeEnabled();

		const firstRightJoin = within(firstRow).getByRole("button", {
			name: "Right join First task",
		});
		expect(firstRightJoin).toHaveAttribute("aria-pressed", "true");
		expect(firstRightJoin).toHaveClass("bg-indigo-600", "text-white");
		expect(
			within(firstRow).getByRole("button", {
				name: "Left join First task",
			}),
		).toHaveAttribute("aria-pressed", "false");
		expect(
			within(secondRow).getByRole("button", {
				name: "Left join Second task",
			}),
		).toHaveAttribute("aria-pressed", "false");
		const firstJoinGroup = within(firstRow).getByRole("group", {
			name: "Join mode",
		});
		expect(
			within(firstJoinGroup).getByRole("button", {
				name: "Left join First task",
			}),
		).toHaveTextContent("0");
		expect(
			within(firstJoinGroup).getByRole("button", {
				name: "Right join First task",
			}),
		).toHaveTextContent("1");
		const secondJoinGroup = within(secondRow).getByRole("group", {
			name: "Join mode",
		});
		expect(
			within(secondJoinGroup).getByRole("button", {
				name: "Left join Second task",
			}),
		).toHaveTextContent("0");
		expect(
			within(secondJoinGroup).getByRole("button", {
				name: "Right join Second task",
			}),
		).toHaveTextContent("0");
		const thirdJoinGroup = within(thirdRow).getByRole("group", {
			name: "Join mode",
		});
		expect(
			within(thirdJoinGroup).getByRole("button", {
				name: "Left join Third task",
			}),
		).toHaveTextContent("1");
		expect(
			within(thirdJoinGroup).getByRole("button", {
				name: "Right join Third task",
			}),
		).toHaveTextContent("0");
		expect(within(firstRow).getByText("First task").parentElement).toHaveClass(
			"opacity-40",
		);
		expect(
			within(secondRow).getByText("Second task").parentElement,
		).toHaveClass("opacity-40");
		expect(within(firstJoinGroup).getAllByRole("button")).toHaveLength(2);

		vi.useFakeTimers();
		fireEvent.pointerDown(secondLeftToggle);
		vi.advanceTimersByTime(500);
		fireEvent.pointerUp(secondLeftToggle);
		expect(onToggleJoinSelection).not.toHaveBeenCalled();

		fireEvent.click(secondLeftToggle);
		expect(onJoinClick.mock.calls).toEqual([["b"]]);

		fireEvent.click(secondCard);
		expect(onJoinClick.mock.calls).toHaveLength(1);

		expect(onJoinClick.mock.calls).toHaveLength(1);
		expect(onStatusChange).not.toHaveBeenCalled();
		expect(onToggleJoin).not.toHaveBeenCalled();
	});

	test("supports left join mode interactions", () => {
		const tasks: Task[] = [
			makeTask({ id: "a", title: "First task", dependsOn: ["b"] }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task", dependsOn: ["a"] }),
		];
		const onToggleJoin = vi.fn();
		const onJoinClick = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				joinSelection={{ mode: "left", taskId: "a" }}
				onToggleJoin={onToggleJoin}
				onJoinClick={onJoinClick}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={true}
				onToggleJoinSelection={() => {}}
			/>
		));

		const firstRow = rowFor(container, "First task");
		const secondRow = rowFor(container, "Second task");
		const thirdRow = rowFor(container, "Third task");
		expect(cardFor(firstRow)).not.toHaveClass("ring-indigo-500");
		expect(cardFor(secondRow)).not.toHaveClass("ring-sky-400");
		expect(cardFor(thirdRow)).not.toHaveClass("ring-sky-400");
		const firstJoinGroup = within(firstRow).getByRole("group", {
			name: "Join mode",
		});
		expect(
			within(firstJoinGroup).getByRole("button", {
				name: "Left join First task",
			}),
		).toHaveTextContent("1");
		expect(
			within(firstJoinGroup).getByRole("button", {
				name: "Right join First task",
			}),
		).toHaveTextContent("1");
		const firstLeftJoin = within(firstRow).getByRole("button", {
			name: "Left join First task",
		});
		expect(firstLeftJoin).toHaveAttribute("aria-pressed", "true");
		expect(firstLeftJoin).toHaveClass("bg-indigo-600", "text-white");
		expect(
			within(firstRow).getByRole("button", {
				name: "Right join First task",
			}),
		).toHaveAttribute("aria-pressed", "false");
		expect(within(secondRow).getByLabelText("Drag Second task")).toBeDisabled();
		expect(
			within(secondRow).getByText("Second task").parentElement,
		).toHaveClass("opacity-40");
		expect(
			within(secondRow).getByRole("checkbox", { name: "Done" }),
		).toBeDisabled();
		expect(
			within(secondRow).getByRole("button", {
				name: "Left join Second task",
			}),
		).toBeDisabled();
		const secondRightToggle = within(secondRow).getByRole("button", {
			name: "Right join Second task",
		});
		expect(secondRightToggle).toHaveAttribute("aria-pressed", "true");
		expect(secondRightToggle).toHaveClass("bg-sky-600", "text-white");
		expect(secondRightToggle).toBeEnabled();
		const thirdRightToggle = within(thirdRow).getByRole("button", {
			name: "Right join Third task",
		});
		expect(thirdRightToggle).toHaveAttribute("aria-pressed", "false");
		expect(
			within(thirdRow).getByRole("button", {
				name: "Left join Third task",
			}),
		).toBeDisabled();
		fireEvent.click(secondRightToggle);
		fireEvent.click(thirdRightToggle);
		expect(onJoinClick.mock.calls).toEqual([["b"], ["c"]]);
		expect(within(firstRow).getByText("First task").parentElement).toHaveClass(
			"opacity-40",
		);
	});

	test("does not mark tasks selected when the join source is missing", () => {
		const tasks: Task[] = [makeTask({ id: "a", title: "First task" })];
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				joinSelection={{ mode: "left", taskId: "missing" }}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={true}
				onToggleJoinSelection={() => {}}
			/>
		));
		const row = rowFor(container, "First task");
		expect(cardFor(row)).not.toHaveClass("ring-sky-400");
		expect(within(row).getByLabelText("Drag First task")).toBeDisabled();
		expect(within(row).getByRole("checkbox", { name: "Done" })).toBeDisabled();
		expect(
			within(row).getByRole("button", { name: "Left join First task" }),
		).toBeDisabled();
		const toggle = within(row).getByRole("button", {
			name: "Right join First task",
		});
		expect(toggle).toHaveAttribute("aria-pressed", "false");
		expect(toggle).toBeEnabled();
		const title = within(row).getByText("First task");
		expect(title.parentElement).toHaveClass("opacity-40");
		expect(title).not.toHaveAttribute("aria-disabled");
	});

	test("highlights selected tasks without a selection checkbox", () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
		];
		const { container, queryByLabelText } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={["a"]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const firstRow = rowFor(container, "First task");
		const secondRow = rowFor(container, "Second task");
		expect(cardFor(firstRow)).toHaveClass("bg-sky-50");
		expect(cardFor(secondRow)).toHaveClass("bg-white");
		expect(queryByLabelText("Select First task")).not.toBeInTheDocument();
	});

	test("toggles joined task selection by holding join buttons without an active join selection", () => {
		const tasks = [
			makeTask({ id: "a", title: "First task", dependsOn: ["b"] }),
			makeTask({ id: "b", title: "Second task" }),
		];
		const onToggleJoin = vi.fn();
		const onToggleJoinSelection = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				joinSelection={null}
				onToggleJoin={onToggleJoin}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={true}
				onToggleJoinSelection={onToggleJoinSelection}
			/>
		));
		vi.useFakeTimers();
		const firstRow = rowFor(container, "First task");
		const left = within(firstRow).getByRole("button", {
			name: "Left join First task",
		});
		const right = within(firstRow).getByRole("button", {
			name: "Right join First task",
		});
		expect(left).toHaveTextContent("1");
		expect(right).toHaveTextContent("0");

		fireEvent.pointerDown(left);
		vi.advanceTimersByTime(499);
		fireEvent.pointerUp(left);
		fireEvent.click(left);
		expect(onToggleJoinSelection).not.toHaveBeenCalled();
		expect(onToggleJoin).toHaveBeenCalledWith("left", "a");
		onToggleJoin.mockClear();

		fireEvent.pointerDown(left);
		vi.advanceTimersByTime(500);
		fireEvent.pointerUp(left);
		fireEvent.click(left);
		expect(onToggleJoinSelection.mock.calls).toEqual([["left", "a"]]);
		expect(onToggleJoin).not.toHaveBeenCalled();

		fireEvent.pointerDown(right);
		vi.advanceTimersByTime(500);
		fireEvent.pointerUp(right);
		fireEvent.click(right);
		expect(onToggleJoinSelection.mock.calls).toEqual([
			["left", "a"],
			["right", "a"],
		]);
		expect(onToggleJoin).not.toHaveBeenCalled();
	});
	test("bounds drag reordering to the active sort group", async () => {
		const tasks = [
			makeTask({ id: "r1", title: "Ready one" }),
			makeTask({ id: "r2", title: "Ready two" }),
			makeTask({ id: "b1", title: "Blocked one", dependsOn: ["r1"] }),
		];
		const onReorder = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
				joinSelection={null}
				onToggleJoin={() => {}}
				onJoinClick={() => {}}
				onTitleChange={() => {}}
				selectedIds={[]}
				joinMode={false}
				onToggleJoinSelection={() => {}}
			/>
		));
		const firstRow = rowFor(container, "Ready one");
		const secondRow = rowFor(container, "Ready two");
		const blockedRow = rowFor(container, "Blocked one");
		const handle = within(firstRow).getByLabelText("Drag Ready one");
		const start = centerOf(handle);
		const blockedCenter = centerOf(blockedRow);
		const secondRect = secondRow.getBoundingClientRect();

		await userEvent.pointer([{ coords: start, keys: "[MouseLeft>]" }]);
		await settle();
		expect(cardFor(secondRow)).toHaveClass("outline-sky-400");
		expect(cardFor(blockedRow)).toHaveClass("opacity-40");
		expect(overlayCard()).toHaveClass("outline-sky-400");
		await userEvent.pointer({ coords: blockedCenter });
		await settle();
		expect(overlayCard()).toHaveClass("outline-sky-400");
		const overlay = document.querySelector<HTMLElement>(".dnd-overlay")!;
		expect(Math.round(overlay.getBoundingClientRect().top)).toBe(
			Math.round(secondRect.top),
		);
		expect(cardFor(secondRow).style.transform).toBe("");
		expect(cardFor(blockedRow).style.transform).toBe("");
		await userEvent.pointer([{ coords: blockedCenter, keys: "[/MouseLeft]" }]);
		await settle();
		expect(onReorder).not.toHaveBeenCalled();
		expect(cardFor(secondRow)).not.toHaveClass("outline-sky-400");
		expect(cardFor(blockedRow)).not.toHaveClass("opacity-40");
		expect(overlayCard()).not.toHaveClass("outline-sky-400");

		await dragElement(
			within(firstRow).getByLabelText("Drag Ready one"),
			secondRow,
		);
		expect(onReorder).toHaveBeenCalledWith("r1", "r2");
	});
});
