import type { AppData } from "./types";

export function emptyState(): AppData {
	return {
		templates: [],
		tasks: [],
		runs: [],
		preferences: { theme: "system" },
	};
}
