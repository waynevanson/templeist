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
	test("renders stage headings, progress, and all item states", () => {
		const checklist: Checklist = makeChecklist({
			items: [
				makeChecklistItem({
					id: "item-1",
					stageId: "stage-1",
					title: "Ready item",
					description: "Ready description",
					status: "todo",
					estimateMinutes: 15,
				}),
				makeChecklistItem({
					id: "item-2",
					stageId: "stage-1",
					title: "Active item",
					status: "in_progress",
				}),
				makeChecklistItem({
					id: "item-3",
					stageId: "stage-2",
					title: "Locked item",
					status: "todo",
				}),
				makeChecklistItem({
					id: "item-4",
					stageId: "stage-2",
					title: "Done item",
					status: "done",
				}),
				makeChecklistItem({
					id: "item-5",
					stageId: "stage-2",
					title: "Skipped item",
					status: "skipped",
				}),
			],
		});
		const onAction = vi.fn();
		const { getByText, container } = render(() => (
			<ChecklistView checklist={checklist} onAction={onAction} />
		));

		expect(getByText("2 / 5 completed")).toBeInTheDocument();
		expect(getByText("Stage 1")).toBeInTheDocument();
		expect(getByText("Stage 2")).toBeInTheDocument();

		const readyRow = rowFor(container, "Ready item");
		expect(readyRow).toHaveTextContent("Ready");
		expect(readyRow).toHaveTextContent("15 min");
		expect(readyRow).toHaveTextContent("Ready description");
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
		expect(activeRow).not.toHaveTextContent("min");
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

	test("unlocks items in later stages once earlier stages resolve", () => {
		const checklist: Checklist = makeChecklist({
			items: [
				makeChecklistItem({
					id: "item-1",
					stageId: "stage-1",
					status: "done",
				}),
				makeChecklistItem({
					id: "item-2",
					stageId: "stage-1",
					status: "skipped",
				}),
				makeChecklistItem({
					id: "item-3",
					stageId: "stage-2",
					title: "Now ready",
				}),
			],
		});
		const { container } = render(() => (
			<ChecklistView checklist={checklist} onAction={() => {}} />
		));

		const row = rowFor(container, "Now ready");
		expect(row).toHaveTextContent("Ready");
		expect(within(row).getByRole("button", { name: "Start" })).toBeEnabled();
	});

	test("renders queue checklists as a flat list with FIFO readiness", () => {
		const checklist: Checklist = makeChecklist({
			sequenceMode: "queue",
			stages: [],
			items: [
				makeChecklistItem({ id: "q-1", title: "Queue first" }),
				makeChecklistItem({ id: "q-2", title: "Queue second" }),
				makeChecklistItem({
					id: "q-3",
					title: "Queue done",
					status: "done",
				}),
			],
		});
		const onAction = vi.fn();
		const { container, queryByText } = render(() => (
			<ChecklistView checklist={checklist} onAction={onAction} />
		));

		expect(queryByText("Stage 1")).not.toBeInTheDocument();
		const firstRow = rowFor(container, "Queue first");
		expect(firstRow).toHaveTextContent("Ready");
		expect(rowFor(container, "Queue second")).toHaveTextContent("Locked");
		expect(rowFor(container, "Queue done")).toHaveTextContent("Done");

		fireEvent.click(within(firstRow).getByRole("button", { name: "Start" }));
		expect(onAction).toHaveBeenCalledWith({ type: "start", itemId: "q-1" });
	});

	test("renders DAG checklists with dependency-based readiness", () => {
		const checklist: Checklist = makeChecklist({
			sequenceMode: "dag",
			stages: [],
			items: [
				makeChecklistItem({ id: "d-1", title: "DAG root" }),
				makeChecklistItem({
					id: "d-2",
					title: "DAG child",
					dependsOn: ["d-1"],
				}),
				makeChecklistItem({
					id: "d-3",
					title: "DAG skip",
					status: "skipped",
				}),
			],
		});
		const onAction = vi.fn();
		const { container } = render(() => (
			<ChecklistView checklist={checklist} onAction={onAction} />
		));

		const rootRow = rowFor(container, "DAG root");
		expect(rootRow).toHaveTextContent("Ready");
		expect(rowFor(container, "DAG child")).toHaveTextContent("Locked");
		expect(rowFor(container, "DAG skip")).toHaveTextContent("Skipped");

		fireEvent.click(within(rootRow).getByRole("button", { name: "Complete" }));
		expect(onAction).toHaveBeenCalledWith({ type: "complete", itemId: "d-1" });
	});
});
