import { within } from "@solidjs/testing-library";
import { describe, expect, test } from "vitest";
import { renderApp } from "../test/app-test-utils";
import {
	makeChecklist,
	makeChecklistItem,
	makeRun,
	makeState,
	makeTask,
	makeTemplate,
} from "../test/fixtures";

describe("DashboardPage", () => {
	test("shows counts for active and overdue tasks, active runs, and templates", () => {
		const { getByRole } = renderApp({
			path: "/",
			state: makeState({
				templates: [
					makeTemplate({ id: "tpl-1" }),
					makeTemplate({ id: "tpl-2" }),
				],
				tasks: [
					makeTask({
						id: "task-1",
						status: "todo",
						dueDate: "2000-01-01",
					}),
					makeTask({ id: "task-2", status: "in_progress" }),
					makeTask({ id: "task-3", status: "done" }),
				],
				runs: [
					makeRun({ id: "run-1" }),
					makeRun({
						id: "run-2",
						checklist: makeChecklist({
							items: [
								makeChecklistItem({ id: "c-1", status: "done" }),
								makeChecklistItem({ id: "c-2", status: "skipped" }),
							],
						}),
					}),
				],
			}),
		});
		const main = getByRole("main");
		const stat = (label: string) =>
			within(main).getByText(label).parentElement!;

		expect(stat("Active tasks")).toHaveTextContent("Active tasks2");
		expect(stat("Overdue tasks")).toHaveTextContent("Overdue tasks1");
		expect(stat("Active runs")).toHaveTextContent("Active runs1");
		expect(stat("Templates")).toHaveTextContent("Templates2");

		expect(
			getByRole("link", { name: "Start from a template" }),
		).toHaveAttribute("href", "/templates");
		expect(getByRole("link", { name: "Open tasks" })).toHaveAttribute(
			"href",
			"/tasks",
		);
		expect(getByRole("link", { name: "Open templates" })).toHaveAttribute(
			"href",
			"/templates",
		);
		expect(getByRole("link", { name: "Open runs" })).toHaveAttribute(
			"href",
			"/runs",
		);
	});

	test("shows zero counts for an empty workspace", () => {
		const { getByRole } = renderApp({ path: "/" });
		const main = getByRole("main");
		const stat = (label: string) =>
			within(main).getByText(label).parentElement!;
		expect(stat("Active tasks")).toHaveTextContent("Active tasks0");
		expect(stat("Overdue tasks")).toHaveTextContent("Overdue tasks0");
		expect(stat("Active runs")).toHaveTextContent("Active runs0");
		expect(stat("Templates")).toHaveTextContent("Templates0");
	});
});
