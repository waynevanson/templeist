import { render } from "@solidjs/testing-library";
import { describe, expect, test } from "vitest";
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
		const { container, getByRole } = render(() => <TaskGraph tasks={tasks} />);

		expect(getByRole("region", { name: "Task graph" })).toBeInTheDocument();
		const root = getByRole("link", { name: "Root task" });
		const parallel = getByRole("link", { name: "Parallel task" });
		const child = getByRole("link", { name: "Child task" });
		expect(root).toHaveAttribute("href", "/tasks/root");
		expect(child).toHaveAttribute("href", "/tasks/child");
		expect(root).toHaveClass("bg-white");
		expect(child).toHaveClass("bg-sky-50");
		expect(root).not.toHaveClass("rounded-lg");
		expect(root).toHaveClass("hover:z-10");
		expect(root.style.top).toBe("32px");
		expect(parallel.style.top).toBe("79px");
		expect(root.style.height).toBe("48px");
		expect(container.querySelector("pattern#task-graph-grid")).not.toBeNull();
		expect(container.querySelector('[data-edge="root->child"]')).not.toBeNull();
	});

	test("shows an empty state when there are no tasks", () => {
		const { getByRole, queryByRole } = render(() => <TaskGraph tasks={[]} />);

		expect(getByRole("region", { name: "Task graph" })).toBeInTheDocument();
		expect(getByRole("paragraph")).toHaveTextContent("No tasks to graph.");
		expect(queryByRole("link")).not.toBeInTheDocument();
	});
});
