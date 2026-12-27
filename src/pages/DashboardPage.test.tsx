import { within } from "@solidjs/testing-library";
import { describe, expect, test } from "vitest";
import { renderApp } from "../test/app-test-utils";
import { makeState, makeTask } from "../test/fixtures";

describe("DashboardPage", () => {
	test("shows counts for active, resolved, and total tasks", () => {
		const { getByRole } = renderApp({
			path: "/",
			state: makeState({
				tasks: [
					makeTask({ id: "task-1", status: "todo" }),
					makeTask({ id: "task-2", status: "in_progress" }),
					makeTask({ id: "task-3", status: "done" }),
					makeTask({ id: "task-4", status: "skipped" }),
				],
			}),
		});
		const main = getByRole("main");
		const stat = (label: string) =>
			within(main).getByText(label).parentElement!;

		expect(stat("Active tasks")).toHaveTextContent("Active tasks2");
		expect(stat("Resolved tasks")).toHaveTextContent("Resolved tasks2");
		expect(stat("Total tasks")).toHaveTextContent("Total tasks4");

		expect(getByRole("link", { name: "Add a task" })).toHaveAttribute(
			"href",
			"/tasks",
		);
		expect(getByRole("link", { name: "Open tasks" })).toHaveAttribute(
			"href",
			"/tasks",
		);
		expect(getByRole("link", { name: "Open settings" })).toHaveAttribute(
			"href",
			"/settings",
		);
	});

	test("shows zero counts for an empty workspace", () => {
		const { getByRole } = renderApp({ path: "/" });
		const main = getByRole("main");
		const stat = (label: string) =>
			within(main).getByText(label).parentElement!;
		expect(stat("Active tasks")).toHaveTextContent("Active tasks0");
		expect(stat("Resolved tasks")).toHaveTextContent("Resolved tasks0");
		expect(stat("Total tasks")).toHaveTextContent("Total tasks0");
	});
});
