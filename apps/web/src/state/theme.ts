import type { ThemePreference } from "../domain/types";

export interface ThemeQuery {
	matches: boolean;
	addEventListener(
		type: "change",
		listener: (event: { matches: boolean }) => void,
	): void;
	removeEventListener(
		type: "change",
		listener: (event: { matches: boolean }) => void,
	): void;
}

export function resolveDark(
	pref: ThemePreference,
	systemDark: boolean,
): boolean {
	if (pref === "dark") return true;
	if (pref === "light") return false;
	return systemDark;
}

export function applyTheme(
	pref: ThemePreference,
	root: HTMLElement,
	query: ThemeQuery,
): () => void {
	const update = (systemDark: boolean) => {
		root.classList.toggle("dark", resolveDark(pref, systemDark));
	};
	update(query.matches);
	if (pref !== "system") return () => {};
	const onChange = (event: { matches: boolean }) => update(event.matches);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}
