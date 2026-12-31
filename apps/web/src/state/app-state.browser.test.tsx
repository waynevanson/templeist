import { cleanup, fireEvent, render } from "@solidjs/testing-library";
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
	renderApp,
	seedState,
	storedState,
	TEST_NOW,
} from "../test/app-test-utils";
import { makeState, makeTask, NOW } from "../test/fixtures";
import { type AppStateApi, AppStateProvider, useAppState } from "./app-state";

function renderProvider(options: { state?: AppData; raw?: string } = {}) {
	localStorage.clear();
	if (options.raw !== undefined) localStorage.setItem(STORAGE_KEY, options.raw);
	else if (options.state) seedState(options.state);
	let api!: AppStateApi;
	function Probe() {
		api = useAppState();
		return <p>{api.state().tasks.length}</p>;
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
				tasks: [makeTask({ id: "task-saved", title: "Saved" })],
			}),
		});
		expect(api.error()).toBeNull();
		expect(api.state().tasks).toHaveLength(1);
		expect(container).toHaveTextContent("1");
	});

	test("applies mutations with a context and debounces saves", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(TEST_NOW));
		const { api } = renderProvider();

		const failed = api.apply(() => err("Nope."));
		expect(failed).toEqual({ ok: false, error: "Nope." });
		expect(api.state().tasks).toEqual([]);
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
				tasks: [makeTask({ id: "task-new", title: "Created" })],
			});
		});
		expect(applied.ok).toBe(true);
		expect(capturedDate).toBeInstanceOf(Date);
		expect(capturedNow).toBe(capturedDate?.toISOString());
		expect(capturedId).toMatch(/^[0-9a-f-]{36}$/);
		flush();
		expect(api.state().tasks.map((task) => task.title)).toEqual(["Created"]);

		vi.advanceTimersByTime(199);
		flush();
		expect(storedState()).toBeNull();
		vi.advanceTimersByTime(1);
		flush();
		expect(storedState()!.tasks.map((task) => task.title)).toEqual(["Created"]);
	});

	test("persists theme and graph view preferences together", () => {
		vi.useFakeTimers();
		const { api } = renderProvider();

		api.setGraphView(true);
		flush();
		expect(api.state().preferences.graphView).toBe(true);

		api.setTheme("dark");
		flush();
		expect(api.state().preferences).toEqual({ theme: "dark", graphView: true });

		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.preferences).toEqual({
			theme: "dark",
			graphView: true,
		});
	});

	test("does not overwrite newer-version data until replaced explicitly", () => {
		const raw = JSON.stringify({ schemaVersion: 2, future: true });
		vi.useFakeTimers();
		const { api } = renderProvider({ raw });

		expect(api.error()).toBe("Saved data uses a newer version (2).");
		expect(api.state().tasks).toEqual([]);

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
					tasks: [makeTask({ id: "task-imported", title: "Imported" })],
				}),
			}),
		);
		expect(imported.ok).toBe(true);
		flush();
		vi.advanceTimersByTime(200);
		flush();
		expect(storedState()!.tasks.map((task) => task.title)).toEqual([
			"Imported",
		]);
		expect(api.error()).toBeNull();
	});

	test("exports the workspace as a downloadable JSON file", async () => {
		const createObjectURL = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:workspace");
		const revokeObjectURL = vi
			.spyOn(URL, "revokeObjectURL")
			.mockImplementation(() => {});
		const clickSpy = vi
			.spyOn(HTMLAnchorElement.prototype, "click")
			.mockImplementation(() => {});
		const { api } = renderProvider({
			state: makeState({
				tasks: [makeTask({ id: "task-export", title: "Export" })],
			}),
		});

		api.exportWorkspace();
		expect(createObjectURL).toHaveBeenCalledTimes(1);
		expect(revokeObjectURL).toHaveBeenCalledWith("blob:workspace");
		expect(clickSpy).toHaveBeenCalledTimes(1);

		const blob = createObjectURL.mock.calls[0]![0] as Blob;
		const exported = JSON.parse(await blob.text()) as {
			kind: string;
			data: { tasks: Array<{ title: string }> };
		};
		expect(exported.kind).toBe("templeist.workspace");
		expect(exported.data.tasks[0]!.title).toBe("Export");
		createObjectURL.mockRestore();
		revokeObjectURL.mockRestore();
		clickSpy.mockRestore();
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
			tasks: [makeTask({ id: "task-sync", title: "Synced" })],
		});

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: serializePersistedState(next, NOW),
			}),
		);
		flush();

		expect(api.state().tasks.map((task) => task.title)).toEqual(["Synced"]);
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

		const themeButton = () => getByRole("button", { name: /Theme/ });
		flush(() => fireEvent.click(themeButton()));
		flush(() => fireEvent.click(themeButton()));
		expect(themeButton()).toHaveAccessibleName("Theme: Dark");
		vi.advanceTimersByTime(200);
		flush();

		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(storedState()!.preferences.theme).toBe("dark");
	});

	test("reports save failures without dropping in-memory state", () => {
		vi.useFakeTimers();
		const { getByRole } = renderApp({
			state: makeState({
				preferences: { theme: "light", graphView: false },
			}),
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

		const themeButton = () => getByRole("button", { name: /Theme/ });
		flush(() => fireEvent.click(themeButton()));
		expect(themeButton()).toHaveAccessibleName("Theme: Dark");
		vi.advanceTimersByTime(200);
		flush();

		expect(getByRole("alert")).toHaveTextContent(
			"Could not save data. Storage may be full or disabled.",
		);
		expect(themeButton()).toHaveAccessibleName("Theme: Dark");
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
					makeState({ tasks: [makeTask({ id: "x" })] }),
					NOW,
				),
			}),
		);
		flush();
		expect(api.state().tasks).toEqual([]);

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: null,
			}),
		);
		flush();
		expect(api.state().tasks).toEqual([]);

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: "{ invalid",
			}),
		);
		flush();
		expect(api.error()).toBe("Saved data is corrupted.");
		expect(api.state().tasks).toEqual([]);

		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: serializePersistedState(
					makeState({
						tasks: [makeTask({ id: "task-sync", title: "From other tab" })],
					}),
					NOW,
				),
			}),
		);
		flush();
		expect(api.state().tasks.map((task) => task.title)).toEqual([
			"From other tab",
		]);
		expect(api.error()).toBeNull();
	});
});
