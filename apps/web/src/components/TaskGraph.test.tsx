import { fireEvent, render, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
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
		const { container, getByRole, getByText, queryByRole } = render(() => (
			<TaskGraph
				tasks={tasks}
				onStatusChange={onStatusChange}
				onReorder={() => {}}
				onTitleChange={() => {}}
			/>
		));

		expect(getByRole("region", { name: "Task graph" })).toBeInTheDocument();
		const rootTitle = getByText("Root task");
		const parallelTitle = getByText("Parallel task");
		const childTitle = getByText("Child task");
		expect(queryByRole("link")).not.toBeInTheDocument();
		const rootNode = rootTitle.parentElement!.parentElement!;
		const parallelNode = parallelTitle.parentElement!.parentElement!;
		const childNode = childTitle.parentElement!.parentElement!;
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
			"focus-visible:outline-2",
		);
		const rootTitleContainer = rootTitle.parentElement!;
		expect(rootTitleContainer).toHaveClass(
			"flex",
			"min-w-0",
			"flex-1",
			"items-center",
			"px-3",
		);
		expect(rootTitle).toHaveClass("min-w-0", "flex-1", "truncate");
		expect(rootNode.style.top).toBe("32px");
		expect(parallelNode.style.top).toBe("79px");
		expect(rootNode.style.height).toBe("48px");
		const rootDone = within(rootNode).getByRole("checkbox", { name: "Done" });
		expect(rootTitleContainer.nextElementSibling).toBe(rootDone);
		expect(rootDone).toHaveClass("aspect-square", "h-full");
		expect(rootDone).toHaveClass(
			"enabled:hover:bg-slate-100",
			"enabled:active:bg-slate-200",
			"focus-visible:outline-2",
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

	test("shows required dependency counts next to done toggles", () => {
		const tasks = [
			makeTask({ id: "root", title: "Root task" }),
			makeTask({ id: "child", title: "Child task", dependsOn: ["root"] }),
		];
		const { getByText } = render(() => (
			<TaskGraph
				tasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				onTitleChange={() => {}}
			/>
		));

		const childNode = getByText("Child task").parentElement!.parentElement!;
		const count = within(childNode).getByTitle(
			"1 dependency required to be completed",
		);
		expect(count).toHaveTextContent("1");
		expect(count.nextElementSibling).toBe(
			within(childNode).getByRole("checkbox", { name: "Done" }),
		);
	});

	test("edits task titles inline", () => {
		const tasks = [makeTask({ id: "a", title: "First task" })];
		const onTitleChange = vi.fn();
		const { getByRole, getByText } = render(() => (
			<TaskGraph
				tasks={tasks}
				onStatusChange={() => {}}
				onReorder={() => {}}
				onTitleChange={onTitleChange}
			/>
		));
		const title = getByText("First task");
		expect(title).toHaveClass("truncate");
		fireEvent.click(title);
		flush();
		const input = getByRole("textbox", { name: "Task title" });
		expect(input).toHaveValue("First task");
		fireEvent.input(input, { target: { value: "Renamed" } });
		flush();
		fireEvent.blur(input);
		flush();
		expect(onTitleChange).toHaveBeenCalledWith("a", "Renamed");
	});

	test("reorders tasks via drag handles", async () => {
		const tasks = [
			makeTask({ id: "a", title: "First task" }),
			makeTask({ id: "b", title: "Second task" }),
			makeTask({ id: "c", title: "Third task" }),
		];
		const onReorder = vi.fn();
		const { getByText } = render(() => (
			<TaskGraph
				tasks={tasks}
				onStatusChange={() => {}}
				onReorder={onReorder}
				onTitleChange={() => {}}
			/>
		));
		const firstNode = getByText("First task").parentElement!.parentElement!;
		const secondNode = getByText("Second task").parentElement!.parentElement!;
		const handle = within(firstNode).getByLabelText("Drag First task");

		await dragElement(handle, secondNode);
		expect(onReorder).toHaveBeenCalledWith("a", "b");
	});

	test("shows an empty state when there are no tasks", () => {
		const { getByRole, queryByRole } = render(() => (
			<TaskGraph
				tasks={[]}
				onStatusChange={() => {}}
				onReorder={() => {}}
				onTitleChange={() => {}}
			/>
		));

		expect(getByRole("region", { name: "Task graph" })).toBeInTheDocument();
		expect(getByRole("paragraph")).toHaveTextContent("No tasks to graph.");
		expect(queryByRole("button")).not.toBeInTheDocument();
	});
});
