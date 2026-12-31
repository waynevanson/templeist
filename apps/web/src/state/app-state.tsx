import {
	type Accessor,
	createContext,
	createEffect,
	createSignal,
	onCleanup,
	type ParentProps,
	useContext,
} from "solid-js";
import { emptyState } from "../domain/defaults";
import { createId } from "../domain/ids";
import type { Result } from "../domain/result";
import { parseWorkspaceJson, serializeWorkspace } from "../domain/transfer";
import type {
	AppData,
	Id,
	MutationContext,
	Preferences,
	ThemePreference,
} from "../domain/types";
import { formatLocalDate } from "../domain/validation";
import { downloadText } from "../storage/download";
import {
	loadState,
	parseStateJson,
	STORAGE_KEY,
	saveState,
} from "../storage/local-storage";
import { applyTheme } from "./theme";

export type Mutation = (
	state: AppData,
	context: MutationContext,
) => Result<AppData>;

export interface AppStateApi {
	state: Accessor<AppData>;
	pinnedDoneIds: Accessor<ReadonlySet<Id>>;
	error: Accessor<string | null>;
	dismissError: () => void;
	apply: (mutation: Mutation) => Result<AppData>;
	importWorkspace: (raw: string) => Result<AppData>;
	exportWorkspace: () => void;
	resetAll: () => void;
	setTheme: (theme: ThemePreference) => void;
	setGraphView: (graphView: boolean) => void;
}

const AppContext = createContext<AppStateApi>();

export function useAppState(): AppStateApi {
	return useContext(AppContext);
}

export function AppStateProvider(props: ParentProps) {
	const loadResult = loadState(window.localStorage, new Date().toISOString());
	const initial = loadResult.status === "ok" ? loadResult.data : emptyState();
	const initialError =
		loadResult.status === "corrupt" || loadResult.status === "unsupported"
			? loadResult.message
			: null;

	const [state, setState] = createSignal<AppData>(initial);
	let current = initial;
	// Tasks marked completed during this session stay in their readiness
	// position instead of sorting to the end until the next load.
	const [pinnedDoneIds, setPinnedDoneIds] = createSignal<ReadonlySet<Id>>(
		new Set<Id>(),
	);
	const [error, setError] = createSignal<string | null>(initialError);
	// Never overwrite data saved by a newer schema version unless the user
	// explicitly replaces the workspace (reset/import) or another tab writes
	// compatible data.
	let readOnly = loadResult.status === "unsupported";

	let saveTimer: ReturnType<typeof setTimeout> | undefined;

	const persistNow = () => {
		if (saveTimer !== undefined) {
			clearTimeout(saveTimer);
			saveTimer = undefined;
		}
		if (readOnly) return;
		const saved = saveState(
			window.localStorage,
			current,
			new Date().toISOString(),
		);
		if (saved.ok) setError(null);
		else setError(saved.error);
	};

	const scheduleSave = () => {
		if (readOnly) return;
		if (saveTimer !== undefined) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			saveTimer = undefined;
			persistNow();
		}, 200);
	};

	const commit = (next: AppData) => {
		current = next;
		setState(next);
		scheduleSave();
	};

	const apply = (mutation: Mutation): Result<AppData> => {
		const date = new Date();
		const result = mutation(current, {
			now: date.toISOString(),
			nowDate: date,
			nextId: createId,
		});
		if (result.ok) {
			const next = result.value;
			const previousById = new Map(
				current.tasks.map((task) => [task.id, task]),
			);
			const nextIds = new Set(next.tasks.map((task) => task.id));
			setPinnedDoneIds((previous) => {
				const pinned = new Set(previous);
				let changed = false;
				for (const task of next.tasks) {
					const before = previousById.get(task.id);
					if (!before) continue;
					if (before.status === "todo" && task.status === "done") {
						if (!pinned.has(task.id)) {
							pinned.add(task.id);
							changed = true;
						}
					} else if (before.status === "done" && task.status === "todo") {
						if (pinned.delete(task.id)) changed = true;
					}
				}
				for (const id of pinned) {
					if (!nextIds.has(id)) {
						pinned.delete(id);
						changed = true;
					}
				}
				return changed ? pinned : previous;
			});
			commit(next);
		}
		return result;
	};

	const dismissError = () => setError(null);

	const updatePreferences = (patch: Partial<Preferences>) => {
		commit({ ...current, preferences: { ...current.preferences, ...patch } });
	};

	const setTheme = (theme: ThemePreference) => {
		updatePreferences({ theme });
	};

	const setGraphView = (graphView: boolean) => {
		updatePreferences({ graphView });
	};

	const resetAll = () => {
		const next = emptyState();
		readOnly = false;
		setPinnedDoneIds(new Set<Id>());
		commit(next);
	};

	const importWorkspace = (raw: string): Result<AppData> => {
		const result = parseWorkspaceJson(raw);
		if (result.ok) {
			readOnly = false;
			setPinnedDoneIds(new Set<Id>());
			commit(result.value);
		}
		return result;
	};

	const exportWorkspace = () => {
		const date = new Date();
		downloadText(
			`templeist-workspace-${formatLocalDate(date)}.json`,
			serializeWorkspace(current, date.toISOString()),
		);
	};

	const onStorage = (event: StorageEvent) => {
		if (event.key !== STORAGE_KEY || event.newValue === null) return;
		const parsed = parseStateJson(event.newValue);
		if (parsed.ok) {
			current = parsed.value;
			readOnly = false;
			setPinnedDoneIds(new Set<Id>());
			setState(parsed.value);
			setError(null);
		} else {
			setError(parsed.error);
		}
	};

	window.addEventListener("storage", onStorage);
	window.addEventListener("pagehide", persistNow);
	onCleanup(() => {
		window.removeEventListener("storage", onStorage);
		window.removeEventListener("pagehide", persistNow);
		if (saveTimer !== undefined) clearTimeout(saveTimer);
	});

	let stopTheme: (() => void) | undefined;
	createEffect(
		() => state().preferences.theme,
		(pref) => {
			stopTheme?.();
			stopTheme = applyTheme(
				pref,
				document.documentElement,
				window.matchMedia("(prefers-color-scheme: dark)"),
			);
		},
	);
	onCleanup(() => stopTheme!());

	const api: AppStateApi = {
		state,
		pinnedDoneIds,
		error,
		dismissError,
		apply,
		importWorkspace,
		exportWorkspace,
		resetAll,
		setTheme,
		setGraphView,
	};

	return <AppContext value={api}>{props.children}</AppContext>;
}
