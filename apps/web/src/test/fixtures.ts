import type { AppData, Task } from "../domain/types";

export const NOW = "2026-12-27T10:00:00.000Z";
export const NOW_DATE = new Date(2026, 11, 27, 10, 0, 0, 0);

export function seqIds(prefix = "id"): () => string {
	let n = 0;
	return () => `${prefix}-${++n}`;
}

export function makeTask(overrides: Partial<Task> = {}): Task {
	return {
		id: "task-1",
		title: "A task",
		notes: "",
		status: "todo",
		dependsOn: [],
		createdAt: NOW,
		updatedAt: NOW,
		...overrides,
	};
}

export function makeState(overrides: Partial<AppData> = {}): AppData {
	return {
		tasks: [],
		preferences: { theme: "system", graphView: false },
		...overrides,
	};
}
