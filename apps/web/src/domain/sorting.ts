import type { Id, Task } from "./types";

export type TaskSort = "manual" | "ready" | "next";

function readinessWave(
	task: Task,
	byId: Map<Id, Task>,
	waves: Map<Id, number>,
): number {
	const cached = waves.get(task.id);
	if (cached !== undefined) return cached;
	let wave = 0;
	for (const dependencyId of task.dependsOn) {
		const dependency = byId.get(dependencyId)!;
		if (dependency.status === "done") continue;
		wave = Math.max(wave, readinessWave(dependency, byId, waves) + 1);
	}
	waves.set(task.id, wave);
	return wave;
}

function rankTask(
	task: Task,
	byId: Map<Id, Task>,
	waves: Map<Id, number>,
	sort: Exclude<TaskSort, "manual">,
): number {
	if (task.status === "done") {
		return sort === "next" ? Number.MAX_SAFE_INTEGER : 2;
	}
	const wave = readinessWave(task, byId, waves);
	if (sort === "next") return wave;
	return wave === 0 ? 0 : 1;
}

export function sortRanks(
	allTasks: Task[],
	sort: Exclude<TaskSort, "manual">,
): Map<Id, number> {
	const byId = new Map(allTasks.map((task) => [task.id, task]));
	const waves = new Map<Id, number>();
	return new Map(
		allTasks.map((task) => [task.id, rankTask(task, byId, waves, sort)]),
	);
}

export function sortTasks(
	tasks: Task[],
	allTasks: Task[],
	sort: TaskSort,
): Task[] {
	if (sort === "manual") return tasks;
	const ranks = sortRanks(allTasks, sort);
	return tasks
		.map((task, index) => ({
			task,
			index,
			rank: ranks.get(task.id)!,
		}))
		.sort((a, b) => a.rank - b.rank || a.index - b.index)
		.map((entry) => entry.task);
}
