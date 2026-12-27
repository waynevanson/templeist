import { cleanup, render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import { err, ok } from "../domain/result";
import type { AppData } from "../domain/types";
import {
	CORRUPT_PREFIX,
	STORAGE_KEY,
	serializePersistedState,
} from "../storage/local-storage";
import {
	change,
	renderApp,
	seedState,
	storedState,
	TEST_NOW,
} from "../test/app-test-utils";
import { makeProject, makeState, makeTemplate, NOW } from "../test/fixtures";
import { type AppStateApi, AppStateProvider, useAppState } from "./app-state";

function renderProvider(options: { state?: AppData; raw?: string } = {}) {
	localStorage.clear();
	if (options.raw !== undefined) localStorage.setItem(STORAGE_KEY, options.raw);
	else if (options.state) seedState(options.state);
	let api!: AppStateApi;
	function Probe() {
		api = useAppState();
		return <p>{api.state().templates.length}</p>;
	}
	const result = render(() => (
		<AppStateProvider>
			<Probe />
		</AppStateProvider>
	));
	flush();
	return { api, ...result };
}

describe("AppStateProvider", () => {
	test("loads saved state into the context", () => {
		const { api, container } = renderProvider({
			state: makeState({
				templates: [makeTemplate({ id: "tpl-1", name: "Saved" })],
			}),
		});
		expect(api.error()).toBeNull();
		expect(api.state().templates).toHaveLength(1);
		expect(container).toHaveTextContent("1");
	});

	test("applies mutations with a context and debounces saves", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(TEST_NOW));
		const { api } = renderProvider();

		const failed = api.apply(() => err("Nope."));
		expect(failed).toEqual({ ok: false, error: "Nope." });
		expect(api.state().templates).toEqual([]);
		vi.advanceTimersByTime(500);
		flush();
		expect(storedState()).toBeNull();

		let capturedNow = "";
		let capturedDate: Date | undefined;
		let capturedId = "";
		const applied = api.apply((state, ctx) => {
			capturedNow = ctx.now;
			capturedDate = ctx.nowDate;
			capturedId = ctx.nextId();
			return ok({
				...state,
				templates: [makeTemplate({ id: "tpl-new", name: "Created" })],
			});
		});
		expect(applied.ok).toBe(true);
		expect(capturedDate).toBeInstanceOf(Date);
		expect(capturedNow).toBe(capturedDate?.toISOString());
		expect(capturedId).toMatch(/^[0-9a-f-]{36}$/);
		flush();
		expect(api.state().templates.map((template) => template.name)).toEqual([
			"Created",
		]);

		vi.advanceTimersByTime(199);
		flush();
		expect(storedState()).toBeNull();
		vi.advanceTimersByTime(1);
		flush();
		expect(storedState()!.templates.map((template) => template.name)).toEqual([
			"Created",
		]);
	});

	test("does not overwrite newer-version data until replaced explicitly", () => {
		const raw = JSON.stringify({ schemaVersion: 2, future: true });
		vi.useFakeTimers();
		const { api } = renderProvider({ raw });

		expect(api.error()).toBe("Saved data uses a newer version (2).");
		expect(api.state().templates).toEqual([]);

		api.setTheme("dark");
		flush();
		expect(api.state().preferences.theme).toBe("dark");
		vi.advanceTimersByTime(500);
		flush();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
		expect(api.error()).toBe("Saved data uses a newer version (2).");

		const rejected = api.importWorkspace("{ not json");
		expect(rejected.ok).toBe(false);
		expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);

		const imported = api.importWorkspace(
			JSON.stringify({
				kind: "templeist.workspace",
				schemaVersion: 1,
				exportedAt: NOW,
				data: makeState({
					projects: [makeProject({ id: "p-1", name: "Imported" })],
				}),
			}),
		);
		expect(imported.ok).toBe(true);
		flush();
		vi.advanceTimersByTime(200);
		flush();
		expect(storedState()!.projects.map((project) => project.name)).toEqual([
			"Imported",
		]);
		expect(api.error()).toBeNull();
	});

	test("resetAll re-enables persistence after an unsupported load", () => {
		const raw = JSON.stringify({ schemaVersion: 2 });
		const { api } = renderProvider({ raw });
		expect(api.error()).toBe("Saved data uses a newer version (2).");

		api.resetAll();
		flush();
		expect(api.state().preferences.theme).toBe("system");
		window.dispatchEvent(new Event("pagehide"));
		flush();

		expect(api.error()).toBeNull();
		expect(storedState()).toEqual(makeState());
	});

	test("a valid storage event replaces unsupported data and re-enables persistence", () => {
		const raw = JSON.stringify({ schemaVersion: 2 });
		const { api } = renderProvider({ raw });
		const next = makeState({
			templates: [makeTemplate({ id: "tpl-sync", name: "Synced" })],
		});

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: serializePersistedState(next, NOW),
			}),
		);
		flush();

		expect(api.state().templates.map((template) => template.name)).toEqual([
			"Synced",
		]);
		expect(api.error()).toBeNull();

		api.setTheme("dark");
		flush();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.theme).toBe("dark");
	});

	test("clears a corrupt-data warning after a successful save", () => {
		vi.useFakeTimers();
		const { getByRole, queryByRole } = renderApp({ raw: "{ broken" });
		expect(getByRole("alert")).toHaveTextContent("Saved data is corrupted.");
		expect(
			Object.keys(localStorage).some((key) => key.startsWith(CORRUPT_PREFIX)),
		).toBe(true);

		change(getByRole("combobox", { name: "Theme" }), "dark");
		vi.advanceTimersByTime(200);
		flush();

		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(storedState()!.preferences.theme).toBe("dark");
	});

	test("reports save failures without dropping in-memory state", () => {
		vi.useFakeTimers();
		const { getByRole } = renderApp({
			state: makeState({ preferences: { theme: "light" } }),
		});
		const originalSetItem = Storage.prototype.setItem;
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
			this: Storage,
			key: string,
			value: string,
		) {
			if (key === STORAGE_KEY) throw new Error("Quota exceeded");
			return originalSetItem.call(this, key, value);
		});

		change(getByRole("combobox", { name: "Theme" }), "dark");
		expect(getByRole("combobox", { name: "Theme" })).toHaveValue("dark");
		vi.advanceTimersByTime(200);
		flush();

		expect(getByRole("alert")).toHaveTextContent(
			"Could not save data. Storage may be full or disabled.",
		);
		expect(getByRole("combobox", { name: "Theme" })).toHaveValue("dark");
	});

	test("flushes on pagehide and cancels pending saves on unmount", () => {
		vi.useFakeTimers();
		const { api } = renderProvider();

		api.setTheme("dark");
		flush();
		expect(storedState()).toBeNull();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.theme).toBe("dark");

		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences.theme).toBe("dark");

		api.setTheme("light");
		flush();
		cleanup();
		vi.advanceTimersByTime(500);
		flush();
		expect(storedState()!.preferences.theme).toBe("dark");
	});

	test("synchronizes state from storage events and reports invalid data", () => {
		const { api } = renderProvider();

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: "some-other-key",
				newValue: serializePersistedState(
					makeState({ templates: [makeTemplate({ id: "x" })] }),
					NOW,
				),
			}),
		);
		flush();
		expect(api.state().templates).toEqual([]);

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: null,
			}),
		);
		flush();
		expect(api.state().templates).toEqual([]);

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: "{ invalid",
			}),
		);
		flush();
		expect(api.error()).toBe("Saved data is corrupted.");
		expect(api.state().templates).toEqual([]);

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: serializePersistedState(
					makeState({
						templates: [
							makeTemplate({ id: "tpl-sync", name: "From other tab" }),
						],
					}),
					NOW,
				),
			}),
		);
		flush();
		expect(api.state().templates.map((template) => template.name)).toEqual([
			"From other tab",
		]);
		expect(api.error()).toBeNull();
	});

	test("materializes recurring runs on mount, focus, and the interval exactly once per occurrence", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0));
		const recurring = makeTemplate({
			id: "tpl-rec",
			name: "Recurring",
			tags: ["daily"],
			recurrence: {
				frequency: "daily",
				startDate: "2026-12-01",
				timeOfDay: "09:00",
			},
		});
		const { api } = renderProvider({
			state: makeState({ templates: [recurring] }),
		});

		expect(api.state().runs).toHaveLength(1);
		const firstRun = api.state().runs[0]!;
		expect(firstRun).toMatchObject({
			id: "scheduled:tpl-rec:2026-12-27T09:00",
			name: "Recurring · 2026-12-27",
			dueDate: "2026-12-27",
			tags: ["daily"],
		});
		expect(firstRun.scheduledFor).toBe(
			new Date(2026, 11, 27, 9, 0, 0).toISOString(),
		);
		expect(api.state().templates[0]!.lastScheduledOccurrence).toBe(
			"2026-12-27T09:00",
		);

		window.dispatchEvent(new Event("focus"));
		flush();
		expect(api.state().runs).toHaveLength(1);

		vi.advanceTimersByTime(60_000);
		flush();
		expect(api.state().runs).toHaveLength(1);

		vi.advanceTimersByTime(24 * 60 * 60 * 1000);
		flush();
		expect(api.state().runs).toHaveLength(2);
		const secondRun = api.state().runs[1]!;
		expect(secondRun).toMatchObject({
			id: "scheduled:tpl-rec:2026-12-28T09:00",
			name: "Recurring · 2026-12-28",
			dueDate: "2026-12-28",
		});
		expect(api.state().templates[0]!.lastScheduledOccurrence).toBe(
			"2026-12-28T09:00",
		);
	});
});
