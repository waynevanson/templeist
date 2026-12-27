import { fireEvent, render, within } from "@solidjs/testing-library";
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

describe("TaskList", () => {
	test("renders status controls and dispatches status changes", () => {
		const tasks: Task[] = [
			makeTask({ id: "ready", title: "Ready task" }),
			makeTask({ id: "locked", title: "Locked task", dependsOn: ["ready"] }),
			makeTask({
				id: "unlocked",
				title: "Unlocked task",
				dependsOn: ["done"],
			}),
			makeTask({ id: "active", title: "Active task", status: "in_progress" }),
			makeTask({ id: "done", title: "Done task", status: "done" }),
		];
		const onStatusChange = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onStatusChange={onStatusChange}
				onReorder={() => {}}
			/>
		));

		const readyRow = rowFor(container, "Ready task");
		expect(
			within(readyRow).getByRole("link", { name: "Ready task" }),
		).toHaveAttribute("href", "/tasks/ready");
		const readyGroup = within(readyRow).getByRole("group", { name: "Status" });
		expect(
			within(readyGroup).getByRole("button", { name: "Ready" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(readyGroup).getByRole("button", { name: "Started" }),
		).toBeEnabled();
		expect(
			within(readyGroup).getByRole("button", { name: "Completed" }),
		).toBeEnabled();
		fireEvent.click(
			within(readyGroup).getByRole("button", { name: "Started" }),
		);
		fireEvent.click(
			within(readyGroup).getByRole("button", { name: "Completed" }),
		);
		expect(onStatusChange.mock.calls).toEqual([
			["ready", "in_progress"],
			["ready", "done"],
		]);

		const lockedRow = rowFor(container, "Locked task");
		const lockedGroup = within(lockedRow).getByRole("group", {
			name: "Status",
		});
		expect(
			within(lockedGroup).getByRole("button", { name: "Ready" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(lockedGroup).getByRole("button", { name: "Started" }),
		).toBeDisabled();
		expect(
			within(lockedGroup).getByRole("button", { name: "Completed" }),
		).toBeDisabled();

		const unlockedRow = rowFor(container, "Unlocked task");
		const unlockedGroup = within(unlockedRow).getByRole("group", {
			name: "Status",
		});
		expect(
			within(unlockedGroup).getByRole("button", { name: "Started" }),
		).toBeEnabled();
		expect(
			within(unlockedGroup).getByRole("button", { name: "Completed" }),
		).toBeEnabled();

		const activeRow = rowFor(container, "Active task");
		const activeGroup = within(activeRow).getByRole("group", {
			name: "Status",
		});
		expect(
			within(activeGroup).getByRole("button", { name: "Started" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(activeGroup).getByRole("button", { name: "Ready" }),
		).toBeEnabled();
		expect(
			within(activeGroup).getByRole("button", { name: "Completed" }),
		).toBeEnabled();
		fireEvent.click(
			within(activeGroup).getByRole("button", { name: "Completed" }),
		);
		expect(onStatusChange.mock.calls.slice(2)).toEqual([["active", "done"]]);

		const doneRow = rowFor(container, "Done task");
		const doneGroup = within(doneRow).getByRole("group", { name: "Status" });
		expect(
			within(doneGroup).getByRole("button", { name: "Completed" }),
		).toHaveAttribute("aria-pressed", "true");
		expect(
			within(doneGroup).getByRole("button", { name: "Ready" }),
		).toBeEnabled();
		expect(
			within(doneGroup).getByRole("button", { name: "Started" }),
		).toBeEnabled();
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
			/>
		));
		const first = rowFor(container, "First task");
		const second = rowFor(container, "Second task");
		const handle = within(first).getByLabelText("Drag First task");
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
});
