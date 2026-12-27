import { err, ok, type Result } from "../domain/result";
import { parsePersistedStateObject } from "../domain/schema";
import type { AppData } from "../domain/types";

export interface StorageLike {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

export const STORAGE_KEY = "templeist:state:v1";
export const CORRUPT_PREFIX = "templeist:state:v1:corrupt:";

export type LoadResult =
	| { status: "ok"; data: AppData; raw: string }
	| { status: "empty" }
	| { status: "corrupt"; message: string }
	| { status: "unsupported"; message: string };

function backupCorrupt(
	storage: StorageLike,
	raw: string,
	now: string,
	message: string,
): LoadResult {
	try {
		storage.setItem(`${CORRUPT_PREFIX}${now}`, raw);
	} catch {
		// Best effort only; the corrupt value stays where it is.
	}
	return { status: "corrupt", message };
}

function versionOf(value: unknown): unknown {
	if (typeof value === "object" && value !== null) {
		return (value as { schemaVersion?: unknown }).schemaVersion;
	}
	return undefined;
}

export function serializePersistedState(state: AppData, now: string): string {
	return JSON.stringify({ schemaVersion: 1, savedAt: now, ...state });
}

export function parseStateJson(raw: string): Result<AppData> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return err("Saved data is corrupted.");
	}
	const version = versionOf(parsed);
	if (typeof version === "number" && version > 1) {
		return err(`Saved data uses a newer version (${version}).`);
	}
	return parsePersistedStateObject(parsed);
}

export function loadState(storage: StorageLike, now: string): LoadResult {
	let raw: string | null;
	try {
		raw = storage.getItem(STORAGE_KEY);
	} catch {
		return { status: "corrupt", message: "Could not read saved data." };
	}
	if (raw === null) return { status: "empty" };

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return backupCorrupt(storage, raw, now, "Saved data is corrupted.");
	}
	const version = versionOf(parsed);
	if (typeof version === "number" && version > 1) {
		return {
			status: "unsupported",
			message: `Saved data uses a newer version (${version}).`,
		};
	}
	const result = parsePersistedStateObject(parsed);
	if (!result.ok)
		return backupCorrupt(storage, raw, now, "Saved data is corrupted.");
	return { status: "ok", data: result.value, raw };
}

export function saveState(
	storage: StorageLike,
	state: AppData,
	now: string,
): Result<string> {
	const raw = serializePersistedState(state, now);
	try {
		storage.setItem(STORAGE_KEY, raw);
		return ok(raw);
	} catch {
		return err("Could not save data. Storage may be full or disabled.");
	}
}
