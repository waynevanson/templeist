import type { AppData } from "./types";

export function emptyState(): AppData {
	return {
		tasks: [],
		preferences: { theme: "system", graphView: false },
	};
}
