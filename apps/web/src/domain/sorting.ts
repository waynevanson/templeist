import type { Id, Task } from "./types";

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

export function completedTaskIds(tasks: Task[]): Set<Id> {
	return new Set(
		tasks.filter((task) => task.status === "done").map((task) => task.id),
	);
}

function rankTask(
	task: Task,
	byId: Map<Id, Task>,
	waves: Map<Id, number>,
	doneIds: ReadonlySet<Id>,
): number {
	if (doneIds.has(task.id)) return Number.MAX_SAFE_INTEGER;
	return readinessWave(task, byId, waves);
}

export function sortRanks(
	allTasks: Task[],
	doneIds: ReadonlySet<Id> = completedTaskIds(allTasks),
): Map<Id, number> {
	const byId = new Map(allTasks.map((task) => [task.id, task]));
	const waves = new Map<Id, number>();
	return new Map(
		allTasks.map((task) => [task.id, rankTask(task, byId, waves, doneIds)]),
	);
}

export function orderTasks(
	tasks: Task[],
	allTasks: Task[],
	doneIds: ReadonlySet<Id> = completedTaskIds(allTasks),
): Task[] {
	const ranks = sortRanks(allTasks, doneIds);
	return tasks
		.map((task, index) => ({
			task,
			index,
			rank: ranks.get(task.id)!,
		}))
		.sort((a, b) => a.rank - b.rank || a.index - b.index)
		.map((entry) => entry.task);
}
