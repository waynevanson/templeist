import type { Id, Task } from "./types";

export interface GraphNode {
	task: Task;
	column: number;
	row: number;
}

export interface GraphEdge {
	from: Id;
	to: Id;
}

export interface TaskGraphLayout {
	nodes: GraphNode[];
	edges: GraphEdge[];
	columns: number;
	rows: number;
}

export function layoutTaskGraph(tasks: Task[]): TaskGraphLayout {
	const byId = new Map(tasks.map((task) => [task.id, task]));
	const depths = new Map<Id, number>();
	const visiting = new Set<Id>();

	const depthOf = (id: Id): number => {
		const cached = depths.get(id);
		if (cached !== undefined) return cached;
		if (visiting.has(id)) return 0;
		visiting.add(id);
		const task = byId.get(id)!;
		let depth = 0;
		for (const dependencyId of task.dependsOn) {
			if (!byId.has(dependencyId)) continue;
			depth = Math.max(depth, depthOf(dependencyId) + 1);
		}
		visiting.delete(id);
		depths.set(id, depth);
		return depth;
	};

	const rowsByColumn = new Map<number, number>();
	const nodes = tasks.map((task) => {
		const column = depthOf(task.id);
		const row = rowsByColumn.get(column) ?? 0;
		rowsByColumn.set(column, row + 1);
		return { task, column, row };
	});

	const edges: GraphEdge[] = [];
	for (const task of tasks) {
		for (const dependencyId of task.dependsOn) {
			if (!byId.has(dependencyId)) continue;
			edges.push({ from: dependencyId, to: task.id });
		}
	}

	return {
		nodes,
		edges,
		columns: nodes.reduce((max, node) => Math.max(max, node.column + 1), 0),
		rows: Math.max(0, ...rowsByColumn.values()),
	};
}
