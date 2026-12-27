import { fireEvent, render, within } from "@solidjs/testing-library";
import { describe, expect, test, vi } from "vitest";
import type { Checklist } from "../domain/types";
import { makeChecklist, makeChecklistItem } from "../test/fixtures";
import ChecklistView from "./ChecklistView";

function rowFor(container: HTMLElement, title: string): HTMLElement {
	const row = within(container)
		.getAllByRole("listitem")
		.find((item) => item.textContent?.includes(title));
	if (!row) throw new Error(`No row for ${title}`);
	return row;
}

describe("ChecklistView", () => {
	test("renders progress, item states, and action buttons", () => {
		const checklist: Checklist = makeChecklist({
			items: [
				makeChecklistItem({
					id: "item-1",
					title: "Ready item",
					description: "Ready description",
					status: "todo",
				}),
				makeChecklistItem({
					id: "item-2",
					title: "Active item",
					status: "in_progress",
				}),
				makeChecklistItem({
					id: "item-3",
					title: "Locked item",
					status: "todo",
					dependsOn: ["item-1"],
				}),
				makeChecklistItem({
					id: "item-4",
					title: "Done item",
					status: "done",
				}),
				makeChecklistItem({
					id: "item-5",
					title: "Skipped item",
					status: "skipped",
				}),
			],
		});
		const onAction = vi.fn();
		const { getByText, queryByText, container } = render(() => (
			<ChecklistView checklist={checklist} onAction={onAction} />
		));

		expect(getByText("2 / 5 completed")).toBeInTheDocument();
		expect(queryByText("Stage 1")).not.toBeInTheDocument();

		const readyRow = rowFor(container, "Ready item");
		expect(readyRow).toHaveTextContent("Ready");
		expect(readyRow).toHaveTextContent("Ready description");
		expect(readyRow).not.toHaveTextContent("min");
		expect(
			within(readyRow).getByRole("button", { name: "Start" }),
		).toBeEnabled();
		expect(
			within(readyRow).getByRole("button", { name: "Pause" }),
		).toBeDisabled();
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
			[{ type: "start", itemId: "item-1" }],
			[{ type: "complete", itemId: "item-1" }],
			[{ type: "skip", itemId: "item-1" }],
		]);

		const activeRow = rowFor(container, "Active item");
		expect(activeRow).toHaveTextContent("In progress");
		expect(
			within(activeRow).getByRole("button", { name: "Start" }),
		).toBeDisabled();
		expect(
			within(activeRow).getByRole("button", { name: "Pause" }),
		).toBeEnabled();
		expect(
			within(activeRow).getByRole("button", { name: "Complete" }),
		).toBeEnabled();
		expect(
			within(activeRow).getByRole("button", { name: "Skip" }),
		).toBeEnabled();
		fireEvent.click(within(activeRow).getByRole("button", { name: "Pause" }));
		fireEvent.click(
			within(activeRow).getByRole("button", { name: "Complete" }),
		);
		fireEvent.click(within(activeRow).getByRole("button", { name: "Skip" }));
		expect(onAction.mock.calls.slice(3)).toEqual([
			[{ type: "pause", itemId: "item-2" }],
			[{ type: "complete", itemId: "item-2" }],
			[{ type: "skip", itemId: "item-2" }],
		]);

		const lockedRow = rowFor(container, "Locked item");
		expect(lockedRow).toHaveTextContent("Locked");
		for (const name of ["Start", "Pause", "Complete", "Skip"]) {
			expect(within(lockedRow).getByRole("button", { name })).toBeDisabled();
		}

		const doneRow = rowFor(container, "Done item");
		expect(doneRow).toHaveTextContent("Done");
		for (const name of ["Start", "Pause", "Complete", "Skip"]) {
			expect(within(doneRow).getByRole("button", { name })).toBeDisabled();
		}

		const skippedRow = rowFor(container, "Skipped item");
		expect(skippedRow).toHaveTextContent("Skipped");
		for (const name of ["Start", "Pause", "Complete", "Skip"]) {
			expect(within(skippedRow).getByRole("button", { name })).toBeDisabled();
		}
	});

	test("unlocks items only when all dependencies resolve", () => {
		const checklist: Checklist = makeChecklist({
			items: [
				makeChecklistItem({ id: "done", title: "Done dep", status: "done" }),
				makeChecklistItem({
					id: "skipped",
					title: "Skipped dep",
					status: "skipped",
				}),
				makeChecklistItem({
					id: "ready",
					title: "Now ready",
					dependsOn: ["done", "skipped"],
				}),
				makeChecklistItem({
					id: "active",
					title: "Still working",
					status: "in_progress",
				}),
				makeChecklistItem({
					id: "waiting",
					title: "Still locked",
					dependsOn: ["active"],
				}),
			],
		});
		const onAction = vi.fn();
		const { container } = render(() => (
			<ChecklistView checklist={checklist} onAction={onAction} />
		));

		const readyRow = rowFor(container, "Now ready");
		expect(readyRow).toHaveTextContent("Ready");
		expect(
			within(readyRow).getByRole("button", { name: "Start" }),
		).toBeEnabled();
		expect(rowFor(container, "Still locked")).toHaveTextContent("Locked");

		fireEvent.click(within(readyRow).getByRole("button", { name: "Complete" }));
		expect(onAction).toHaveBeenCalledWith({
			type: "complete",
			itemId: "ready",
		});
	});
});
