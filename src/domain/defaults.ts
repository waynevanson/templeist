import type { AppData } from "./types";

export function emptyState(): AppData {
	return {
		projects: [],
		templates: [],
		tasks: [],
		runs: [],
		preferences: { theme: "system" },
	};
}
