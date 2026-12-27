import { fireEvent, render } from "@solidjs/testing-library";
import { describe, expect, test, vi } from "vitest";
import { makeTask } from "../test/fixtures";
import StatusCheckbox from "./StatusCheckbox";

describe("StatusCheckbox", () => {
	test("shows an unticked checkbox and marks the task done when clicked", () => {
		const task = makeTask({ id: "a", status: "todo" });
		const onStatusChange = vi.fn();
		const { getByRole } = render(() => (
			<StatusCheckbox
				task={task}
				allTasks={[task]}
				onStatusChange={onStatusChange}
			/>
		));

		const checkbox = getByRole("checkbox", { name: "Done" });
		expect(checkbox).toHaveAttribute("aria-checked", "false");
		expect(checkbox).toBeEnabled();
		fireEvent.click(checkbox);
		expect(onStatusChange.mock.calls).toEqual([["done"]]);
	});

	test("shows a ticked checkbox and reopens the task when clicked", () => {
		const task = makeTask({ id: "a", status: "done" });
		const onStatusChange = vi.fn();
		const { getByRole } = render(() => (
			<StatusCheckbox
				task={task}
				allTasks={[task]}
				onStatusChange={onStatusChange}
			/>
		));

		const checkbox = getByRole("checkbox", { name: "Done" });
		expect(checkbox).toHaveAttribute("aria-checked", "true");
		expect(checkbox).toBeEnabled();
		fireEvent.click(checkbox);
		expect(onStatusChange.mock.calls).toEqual([["todo"]]);
	});

	test("locks incomplete tasks while dependencies are unfinished", () => {
		const dependency = makeTask({ id: "dep" });
		const task = makeTask({ id: "a", dependsOn: ["dep"] });
		const onStatusChange = vi.fn();
		const { getByRole } = render(() => (
			<StatusCheckbox
				task={task}
				allTasks={[dependency, task]}
				onStatusChange={onStatusChange}
			/>
		));

		const checkbox = getByRole("checkbox", { name: "Done" });
		expect(checkbox).toHaveAttribute("aria-checked", "false");
		expect(checkbox).toBeDisabled();
		fireEvent.click(checkbox);
		expect(onStatusChange).not.toHaveBeenCalled();
	});

	test("allows reopening a completed task with unfinished dependencies", () => {
		const dependency = makeTask({ id: "dep" });
		const task = makeTask({ id: "a", status: "done", dependsOn: ["dep"] });
		const { getByRole } = render(() => (
			<StatusCheckbox
				task={task}
				allTasks={[dependency, task]}
				onStatusChange={() => {}}
			/>
		));

		expect(getByRole("checkbox", { name: "Done" })).toBeEnabled();
	});

	test("respects the disabled prop", () => {
		const task = makeTask({ id: "a" });
		const { getByRole } = render(() => (
			<StatusCheckbox
				task={task}
				allTasks={[task]}
				disabled
				onStatusChange={() => {}}
			/>
		));

		expect(getByRole("checkbox", { name: "Done" })).toBeDisabled();
	});
});
