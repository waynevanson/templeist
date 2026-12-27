import { describe, expect, test } from "vitest";
import { makeTask } from "../test/fixtures";
import { layoutTaskGraph } from "./graph";

describe("layoutTaskGraph", () => {
	test("returns an empty layout for no tasks", () => {
		expect(layoutTaskGraph([])).toEqual({
			nodes: [],
			edges: [],
			columns: 0,
			rows: 0,
		});
	});

	test("lays tasks out in dependency columns and rows", () => {
		const root = makeTask({ id: "root", title: "Root" });
		const secondRoot = makeTask({ id: "second-root", title: "Second root" });
		const child = makeTask({
			id: "child",
			title: "Child",
			dependsOn: ["root"],
		});
		const join = makeTask({
			id: "join",
			title: "Join",
			dependsOn: ["child", "second-root"],
		});
		const layout = layoutTaskGraph([root, secondRoot, child, join]);

		expect(layout.nodes).toEqual([
			{ task: root, column: 0, row: 0 },
			{ task: secondRoot, column: 0, row: 1 },
			{ task: child, column: 1, row: 0 },
			{ task: join, column: 2, row: 0 },
		]);
		expect(layout.edges).toEqual([
			{ from: "root", to: "child" },
			{ from: "child", to: "join" },
			{ from: "second-root", to: "join" },
		]);
		expect(layout.columns).toBe(3);
		expect(layout.rows).toBe(2);
	});

	test("uses memoized depths for shared dependencies", () => {
		const root = makeTask({ id: "root" });
		const left = makeTask({ id: "left", dependsOn: ["root"] });
		const right = makeTask({ id: "right", dependsOn: ["root"] });
		const join = makeTask({ id: "join", dependsOn: ["left", "right"] });
		const layout = layoutTaskGraph([root, left, right, join]);

		expect(layout.nodes.map(({ task, column }) => [task.id, column])).toEqual([
			["root", 0],
			["left", 1],
			["right", 1],
			["join", 2],
		]);
	});

	test("ignores missing dependencies", () => {
		const task = makeTask({ id: "task", dependsOn: ["missing"] });
		const layout = layoutTaskGraph([task]);

		expect(layout.nodes).toEqual([{ task, column: 0, row: 0 }]);
		expect(layout.edges).toEqual([]);
	});

	test("terminates when dependencies contain a cycle", () => {
		const a = makeTask({ id: "a", dependsOn: ["b"] });
		const b = makeTask({ id: "b", dependsOn: ["a"] });
		const layout = layoutTaskGraph([a, b]);

		expect(layout.nodes).toEqual([
			{ task: a, column: 2, row: 0 },
			{ task: b, column: 1, row: 0 },
		]);
		expect(layout.columns).toBe(3);
		expect(layout.rows).toBe(1);
	});
});
