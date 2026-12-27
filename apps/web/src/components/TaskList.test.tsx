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
	test("renders task states and dispatches actions", () => {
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
			makeTask({ id: "skipped", title: "Skipped task", status: "skipped" }),
		];
		const onAction = vi.fn();
		const { container } = render(() => (
			<TaskList
				tasks={tasks}
				allTasks={tasks}
				onAction={onAction}
				onReorder={() => {}}
			/>
		));

		const readyRow = rowFor(container, "Ready task");
		expect(readyRow).toHaveTextContent("Ready");
		expect(
			within(readyRow).getByRole("link", { name: "Ready task" }),
		).toHaveAttribute("href", "/tasks/ready");
		expect(
			within(readyRow).getByRole("button", { name: "Start" }),
		).toBeEnabled();
		expect(
			within(readyRow).getByRole("button", { name: "Complete" }),
		).toBeEnabled();
		expect(
			within(readyRow).getByRole("button", { name: "Skip" }),
		).toBeEnabled();
		fireEvent.click(within(readyRow).getByRole("button", { name: "Start" }));
		fireEvent.click(within(readyRow).getByRole("button", { name: "Complete" }));
		fireEvent.click(within(readyRow).getByRole("button", { name: "Skip" }));
		expect(onAction.mock.calls).toEqual([
			["ready", "start"],
			["ready", "complete"],
			["ready", "skip"],
		]);

		const lockedRow = rowFor(container, "Locked task");
		expect(lockedRow).toHaveTextContent("Locked");
		for (const name of ["Start", "Complete", "Skip"]) {
			expect(within(lockedRow).getByRole("button", { name })).toBeDisabled();
		}

		const unlockedRow = rowFor(container, "Unlocked task");
		expect(unlockedRow).toHaveTextContent("Ready");
		expect(
			within(unlockedRow).getByRole("button", { name: "Start" }),
		).toBeEnabled();

		const activeRow = rowFor(container, "Active task");
		expect(activeRow).toHaveTextContent("In progress");
		expect(
			within(activeRow).getByRole("button", { name: "Start" }),
		).toBeDisabled();
		expect(
			within(activeRow).getByRole("button", { name: "Complete" }),
		).toBeEnabled();
		expect(
			within(activeRow).getByRole("button", { name: "Skip" }),
		).toBeEnabled();
		fireEvent.click(
			within(activeRow).getByRole("button", { name: "Complete" }),
		);
		fireEvent.click(within(activeRow).getByRole("button", { name: "Skip" }));
		expect(onAction.mock.calls.slice(3)).toEqual([
			["active", "complete"],
			["active", "skip"],
		]);

		for (const [title, label] of [
			["Done task", "Done"],
			["Skipped task", "Skipped"],
		] as const) {
			const row = rowFor(container, title);
			expect(row).toHaveTextContent(label);
			for (const name of ["Start", "Complete", "Skip"]) {
				expect(within(row).getByRole("button", { name })).toBeDisabled();
			}
		}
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
				onAction={() => {}}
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
				onAction={() => {}}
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
});
