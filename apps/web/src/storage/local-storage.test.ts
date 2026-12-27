import { describe, expect, test } from "vitest";
import { makeState, NOW } from "../test/fixtures";
import {
	CORRUPT_PREFIX,
	loadState,
	parseStateJson,
	STORAGE_KEY,
	type StorageLike,
	saveState,
	serializePersistedState,
} from "./local-storage";

class MemoryStorage implements StorageLike {
	data = new Map<string, string>();
	failGet = false;
	failSet = false;
	failSetKeys = new Set<string>();
	getItem(key: string): string | null {
		if (this.failGet) throw new Error("read blocked");
		return this.data.get(key) ?? null;
	}
	setItem(key: string, value: string): void {
		if (this.failSet || this.failSetKeys.has(key))
			throw new Error("write blocked");
		this.data.set(key, value);
	}
	setRaw(key: string, value: string): void {
		this.data.set(key, value);
	}
}

describe("serialization", () => {
	test("serializes an envelope with version and savedAt", () => {
		const state = makeState();
		const parsed = JSON.parse(serializePersistedState(state, NOW)) as Record<
			string,
			unknown
		>;
		expect(parsed).toMatchObject({
			schemaVersion: 1,
			savedAt: NOW,
			preferences: { theme: "system", graphView: false },
		});
	});

	test("parseStateJson validates json, version, and shape", () => {
		const state = makeState();
		expect(parseStateJson(serializePersistedState(state, NOW))).toEqual({
			ok: true,
			value: state,
		});
		expect(parseStateJson("{")).toEqual({
			ok: false,
			error: "Saved data is corrupted.",
		});
		expect(parseStateJson(JSON.stringify({ schemaVersion: 2 }))).toEqual({
			ok: false,
			error: "Saved data uses a newer version (2).",
		});
		expect(parseStateJson("null").ok).toBe(false);
		expect(parseStateJson("[]").ok).toBe(false);
	});
});

describe("loadState", () => {
	test("returns empty when nothing is stored", () => {
		expect(loadState(new MemoryStorage(), NOW)).toEqual({ status: "empty" });
	});

	test("returns corrupt when storage cannot be read", () => {
		const storage = new MemoryStorage();
		storage.failGet = true;
		expect(loadState(storage, NOW)).toEqual({
			status: "corrupt",
			message: "Could not read saved data.",
		});
	});

	test("loads valid state", () => {
		const state = makeState();
		const raw = serializePersistedState(state, NOW);
		const storage = new MemoryStorage();
		storage.setRaw(STORAGE_KEY, raw);
		expect(loadState(storage, NOW)).toEqual({ status: "ok", data: state, raw });
	});

	test("backs up corrupted values", () => {
		const storage = new MemoryStorage();
		storage.setRaw(STORAGE_KEY, "{bad");
		expect(loadState(storage, NOW)).toEqual({
			status: "corrupt",
			message: "Saved data is corrupted.",
		});
		expect(storage.data.get(`${CORRUPT_PREFIX}${NOW}`)).toBe("{bad");

		const shape = new MemoryStorage();
		shape.setRaw(STORAGE_KEY, "null");
		expect(loadState(shape, NOW).status).toBe("corrupt");
		expect(shape.data.get(`${CORRUPT_PREFIX}${NOW}`)).toBe("null");

		const invalidShape = new MemoryStorage();
		invalidShape.setRaw(STORAGE_KEY, JSON.stringify({ schemaVersion: 1 }));
		expect(loadState(invalidShape, NOW).status).toBe("corrupt");
	});

	test("survives a failed corrupt backup", () => {
		const storage = new MemoryStorage();
		storage.setRaw(STORAGE_KEY, "{bad");
		storage.failSetKeys.add(`${CORRUPT_PREFIX}${NOW}`);
		expect(loadState(storage, NOW)).toEqual({
			status: "corrupt",
			message: "Saved data is corrupted.",
		});
	});

	test("refuses to overwrite newer versions", () => {
		const storage = new MemoryStorage();
		storage.setRaw(
			STORAGE_KEY,
			JSON.stringify({ schemaVersion: 2, data: "future" }),
		);
		const result = loadState(storage, NOW);
		expect(result).toEqual({
			status: "unsupported",
			message: "Saved data uses a newer version (2).",
		});
		expect(storage.data.get(STORAGE_KEY)).toBe(
			JSON.stringify({ schemaVersion: 2, data: "future" }),
		);
	});
});

describe("saveState", () => {
	test("saves and returns the raw json", () => {
		const storage = new MemoryStorage();
		const state = makeState();
		const result = saveState(storage, state, NOW);
		expect(result.ok).toBe(true);
		if (result.ok) expect(storage.data.get(STORAGE_KEY)).toBe(result.value);
	});

	test("returns an error when storage write fails", () => {
		const storage = new MemoryStorage();
		storage.failSet = true;
		expect(saveState(storage, makeState(), NOW)).toEqual({
			ok: false,
			error: "Could not save data. Storage may be full or disabled.",
		});
	});
});
