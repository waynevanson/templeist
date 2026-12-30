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
): number {
	if (task.status === "done") return Number.MAX_SAFE_INTEGER;
	return readinessWave(task, byId, waves);
}

export function sortRanks(allTasks: Task[]): Map<Id, number> {
	const byId = new Map(allTasks.map((task) => [task.id, task]));
	const waves = new Map<Id, number>();
	return new Map(
		allTasks.map((task) => [task.id, rankTask(task, byId, waves)]),
	);
}

export interface TaskGroup {
	key: string;
	label: string;
	tasks: Task[];
}

function groupLabel(rank: number): string {
	if (rank === Number.MAX_SAFE_INTEGER) return "Completed";
	if (rank === 0) return "Ready now";
	return rank === 1
		? "Ready after 1 step"
		: `Ready after ${rank} steps`;
}

export function groupTasks(tasks: Task[], allTasks: Task[]): TaskGroup[] {
	const ranks = sortRanks(allTasks);
	const groups = new Map<number, Task[]>();
	for (const task of tasks) {
		const rank = ranks.get(task.id)!;
		const group = groups.get(rank);
		if (group) group.push(task);
		else groups.set(rank, [task]);
	}
	return [...groups.entries()]
		.sort(([a], [b]) => a - b)
		.map(([rank, groupedTasks]) => ({
			key:
				rank === Number.MAX_SAFE_INTEGER ? "completed" : `wave-${rank}`,
			label: groupLabel(rank),
			tasks: groupedTasks,
		}));
}
