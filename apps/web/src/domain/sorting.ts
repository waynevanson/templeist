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

function rankTask(
	task: Task,
	byId: Map<Id, Task>,
	waves: Map<Id, number>,
	pinnedDoneIds: ReadonlySet<Id>,
): number {
	if (task.status === "done" && !pinnedDoneIds.has(task.id)) {
		return Number.MAX_SAFE_INTEGER;
	}
	return readinessWave(task, byId, waves);
}

export function sortRanks(
	allTasks: Task[],
	pinnedDoneIds: ReadonlySet<Id> = new Set(),
): Map<Id, number> {
	const byId = new Map(allTasks.map((task) => [task.id, task]));
	const waves = new Map<Id, number>();
	return new Map(
		allTasks.map((task) => [
			task.id,
			rankTask(task, byId, waves, pinnedDoneIds),
		]),
	);
}

export function orderTasks(
	tasks: Task[],
	allTasks: Task[],
	pinnedDoneIds: ReadonlySet<Id> = new Set(),
): Task[] {
	const ranks = sortRanks(allTasks, pinnedDoneIds);
	return tasks
		.map((task, index) => ({
			task,
			index,
			rank: ranks.get(task.id)!,
		}))
		.sort((a, b) => a.rank - b.rank || a.index - b.index)
		.map((entry) => entry.task);
}
