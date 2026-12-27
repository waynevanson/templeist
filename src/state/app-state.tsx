import {
	type Accessor,
	createContext,
	createEffect,
	createSignal,
	onCleanup,
	onSettled,
	type ParentProps,
	useContext,
} from "solid-js";
import { emptyState } from "../domain/defaults";
import { createId } from "../domain/ids";
import type { Result } from "../domain/result";
import { createSampleTemplates } from "../domain/samples";
import { materializeScheduledRuns } from "../domain/schedule";
import {
	parseTemplateJson,
	parseWorkspaceJson,
	serializeTemplate,
	serializeWorkspace,
} from "../domain/transfer";
import type {
	AppData,
	ChecklistTemplate,
	MutationContext,
	ThemePreference,
} from "../domain/types";
import { formatLocalDate } from "../domain/validation";
import { downloadText, safeFilename } from "../storage/download";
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
	error: Accessor<string | null>;
	dismissError: () => void;
	apply: (mutation: Mutation) => Result<AppData>;
	importWorkspace: (raw: string) => Result<AppData>;
	exportWorkspace: () => void;
	importTemplate: (raw: string) => Result<ChecklistTemplate>;
	exportTemplate: (template: ChecklistTemplate) => void;
	loadSamples: () => void;
	resetAll: () => void;
	setTheme: (theme: ThemePreference) => void;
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
		if (result.ok) commit(result.value);
		return result;
	};

	const tick = () => {
		const next = materializeScheduledRuns(current, new Date());
		if (next.runs.length !== current.runs.length) commit(next);
	};

	const dismissError = () => setError(null);

	const setTheme = (theme: ThemePreference) => {
		commit({ ...current, preferences: { theme } });
	};

	const loadSamples = () => {
		const samples = createSampleTemplates(new Date().toISOString(), createId);
		commit({ ...current, templates: [...current.templates, ...samples] });
	};

	const resetAll = () => {
		readOnly = false;
		commit(emptyState());
	};

	const importWorkspace = (raw: string): Result<AppData> => {
		const result = parseWorkspaceJson(raw);
		if (result.ok) {
			readOnly = false;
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

	const importTemplate = (raw: string): Result<ChecklistTemplate> => {
		const result = parseTemplateJson(raw, {
			now: new Date().toISOString(),
			nextId: createId,
			projectIds: new Set(current.projects.map((project) => project.id)),
		});
		if (result.ok) {
			commit({ ...current, templates: [...current.templates, result.value] });
		}
		return result;
	};

	const exportTemplate = (template: ChecklistTemplate) => {
		downloadText(
			`${safeFilename(template.name)}.templeist.json`,
			serializeTemplate(template),
		);
	};

	const onStorage = (event: StorageEvent) => {
		if (event.key !== STORAGE_KEY || event.newValue === null) return;
		const parsed = parseStateJson(event.newValue);
		if (parsed.ok) {
			current = parsed.value;
			readOnly = false;
			setState(parsed.value);
			setError(null);
		} else {
			setError(parsed.error);
		}
	};

	const onPageHide = () => persistNow();
	const onFocus = () => tick();

	window.addEventListener("storage", onStorage);
	window.addEventListener("pagehide", onPageHide);
	window.addEventListener("focus", onFocus);
	const intervalId = setInterval(tick, 60_000);
	onCleanup(() => {
		window.removeEventListener("storage", onStorage);
		window.removeEventListener("pagehide", onPageHide);
		window.removeEventListener("focus", onFocus);
		clearInterval(intervalId);
		if (saveTimer !== undefined) clearTimeout(saveTimer);
	});

	onSettled(() => tick());

	let stopTheme: () => void = () => {};
	createEffect(
		() => state().preferences.theme,
		(pref) => {
			stopTheme();
			stopTheme = applyTheme(
				pref,
				document.documentElement,
				window.matchMedia("(prefers-color-scheme: dark)"),
			);
		},
	);
	onCleanup(() => stopTheme());

	const api: AppStateApi = {
		state,
		error,
		dismissError,
		apply,
		importWorkspace,
		exportWorkspace,
		importTemplate,
		exportTemplate,
		loadSamples,
		resetAll,
		setTheme,
	};

	return <AppContext value={api}>{props.children}</AppContext>;
}
