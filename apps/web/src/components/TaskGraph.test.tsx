import { fireEvent, render, within } from "@solidjs/testing-library";
import { describe, expect, test, vi } from "vitest";
import { dragElement } from "../test/app-test-utils";
import { makeTask } from "../test/fixtures";
import TaskGraph from "./TaskGraph";

describe("TaskGraph", () => {
	test("renders tasks as linked nodes on a grid", () => {
		const tasks = [
			makeTask({ id: "root", title: "Root task" }),
			makeTask({ id: "parallel", title: "Parallel task" }),
			makeTask({
				id: "child",
				title: "Child task",
				status: "done",
				dependsOn: ["root"],
			}),
		];
		const onStatusChange = vi.fn();
		const { container, getByRole } = render(() => (
			<TaskGraph
				tasks={tasks}
				onStatusChange={onStatusChange}
				onReorder={() => {}}
			/>
		));

		expect(getByRole("region", { name: "Task graph" })).toBeInTheDocument();
		const rootLink = getByRole("link", { name: "Root task" });
		const parallelLink = getByRole("link", { name: "Parallel task" });
		const childLink = getByRole("link", { name: "Child task" });
		expect(rootLink).toHaveAttribute("href", "/tasks/root");
		expect(childLink).toHaveAttribute("href", "/tasks/child");
		const rootNode = rootLink.parentElement!;
		const parallelNode = parallelLink.parentElement!;
		const childNode = childLink.parentElement!;
		expect(rootNode).toHaveClass("bg-white");
		expect(childNode).toHaveClass("bg-sky-50");
		expect(rootNode).not.toHaveClass("rounded-lg");
		expect(rootNode).toHaveClass("hover:z-10");
		expect(rootNode).not.toHaveClass("hover:bg-sky-50");
		const rootHandle = within(rootNode).getByLabelText("Drag Root task");
		expect(rootNode.firstElementChild).toBe(rootHandle);
		expect(rootHandle).toHaveClass(
			"aspect-square",
			"h-full",
			"touch-none",
			"cursor-grab",
			"transition-colors",
			"hover:bg-slate-100",
			"active:bg-slate-200",
			"focus-visible:ring-2",
		);
		expect(rootLink).toHaveClass(
			"transition-colors",
			"hover:bg-slate-100",
			"active:bg-slate-200",
			"focus-visible:ring-2",
		);
		expect(rootNode.style.top).toBe("32px");
		expect(parallelNode.style.top).toBe("79px");
		expect(rootNode.style.height).toBe("48px");
		const rootDone = within(rootNode).getByRole("checkbox", { name: "Done" });
		expect(rootLink.nextElementSibling).toBe(rootDone);
		expect(rootDone).toHaveClass("aspect-square", "h-full");
		expect(rootDone).toHaveClass(
			"enabled:hover:bg-slate-100",
			"enabled:active:bg-slate-200",
			"focus-visible:ring-2",
		);
		expect(rootDone).toHaveAttribute("aria-checked", "false");
		fireEvent.click(rootDone);
		expect(onStatusChange).toHaveBeenCalledWith("root", "done");
		expect(
			within(childNode).getByRole("checkbox", { name: "Done" }),
		).toHaveAttribute("aria-checked", "true");
		expect(container.querySelector("pattern#task-graph-grid")).not.toBeNull();
		expect(container.querySelector('[data-edge="root->child"]')).not.toBeNull();
	});

	test("reorders tasks via drag handles", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task" }),
		];
		const onReorder = vi.fn();
		const { getByRole } = render(() => (
			<TaskGraph
				tasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
			/>
		));
		const firstNode = getByRole("link", { name: "First task" }).parentElement!;
		const secondNode = getByRole("link", { name: "Second task" })
			.parentElement!;
		const handle = within(firstNode).getByLabelText("Drag First task");

		await dragElement(handle, secondNode);
		expect(onReorder).toHaveBeenCalledWith("a", "b");
	});

	test("shows an empty state when there are no tasks", () => {
		const { getByRole, queryByRole } = render(() => (
			<TaskGraph tasks={[]} onStatusChange={() => {}} onReorder={() => {}} />
		));

		expect(getByRole("region", { name: "Task graph" })).toBeInTheDocument();
		expect(getByRole("paragraph")).toHaveTextContent("No tasks to graph.");
		expect(queryByRole("link")).not.toBeInTheDocument();
	});
});
