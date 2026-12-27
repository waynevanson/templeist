import { fireEvent, render } from "@solidjs/testing-library";
import { describe, expect, test, vi } from "vitest";
import { makeTask } from "../test/fixtures";
import StatusButtonGroup from "./StatusButtonGroup";

describe("StatusButtonGroup", () => {
	test("marks the current status and dispatches selected statuses", () => {
		const task = makeTask({ id: "a", status: "todo" });
		const onStatusChange = vi.fn();
		const { getByRole } = render(() => (
			<StatusButtonGroup
				task={task}
				allTasks={[task]}
				onStatusChange={onStatusChange}
			/>
		));

		expect(getByRole("group", { name: "Status" })).toBeInTheDocument();
		const ready = getByRole("button", { name: "Ready" });
		const started = getByRole("button", { name: "Started" });
		const completed = getByRole("button", { name: "Completed" });
		expect(ready).toHaveAttribute("aria-pressed", "true");
		expect(started).toHaveAttribute("aria-pressed", "false");
		expect(completed).toHaveAttribute("aria-pressed", "false");
		expect(started).toBeEnabled();
		expect(completed).toBeEnabled();

		fireEvent.click(started);
		fireEvent.click(completed);
		fireEvent.click(ready);
		expect(onStatusChange.mock.calls).toEqual([
			["in_progress"],
			["done"],
			["todo"],
		]);
	});

	test("locks transitions while dependencies are unfinished", () => {
		const dependency = makeTask({ id: "dep" });
		const task = makeTask({ id: "a", dependsOn: ["dep"] });
		const { getByRole } = render(() => (
			<StatusButtonGroup
				task={task}
				allTasks={[dependency, task]}
				onStatusChange={() => {}}
			/>
		));

		expect(getByRole("button", { name: "Ready" })).toBeEnabled();
		expect(getByRole("button", { name: "Started" })).toBeDisabled();
		expect(getByRole("button", { name: "Completed" })).toBeDisabled();
	});

	test("allows completing a started task with unfinished dependencies", () => {
		const dependency = makeTask({ id: "dep" });
		const task = makeTask({
			id: "a",
			status: "in_progress",
			dependsOn: ["dep"],
		});
		const { getByRole } = render(() => (
			<StatusButtonGroup
				task={task}
				allTasks={[dependency, task]}
				onStatusChange={() => {}}
			/>
		));

		expect(getByRole("button", { name: "Started" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(getByRole("button", { name: "Completed" })).toBeEnabled();
	});

	test("locks restarting a completed task while dependencies are unfinished", () => {
		const dependency = makeTask({ id: "dep" });
		const task = makeTask({ id: "a", status: "done", dependsOn: ["dep"] });
		const { getByRole } = render(() => (
			<StatusButtonGroup
				task={task}
				allTasks={[dependency, task]}
				onStatusChange={() => {}}
			/>
		));

		expect(getByRole("button", { name: "Completed" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		expect(getByRole("button", { name: "Ready" })).toBeEnabled();
		expect(getByRole("button", { name: "Started" })).toBeDisabled();
	});
});
