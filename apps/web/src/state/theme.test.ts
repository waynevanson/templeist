import { expect, test, vi } from "vitest";
import { applyTheme, resolveDark, type ThemeQuery } from "./theme";

test("resolveDark maps preferences and system state", () => {
	expect(resolveDark("dark", false)).toBe(true);
	expect(resolveDark("light", true)).toBe(false);
	expect(resolveDark("system", true)).toBe(true);
	expect(resolveDark("system", false)).toBe(false);
});

function fakeRoot() {
	const toggles: Array<[string, boolean | undefined]> = [];
	const root = {
		classList: {
			toggle: (token: string, force?: boolean) => {
				toggles.push([token, force]);
			},
		},
	} as unknown as HTMLElement;
	return { root, toggles };
}

function fakeQuery(matches: boolean) {
	const listeners = new Set<(event: { matches: boolean }) => void>();
	const query: ThemeQuery = {
		matches,
		addEventListener: vi.fn((_type, listener) => {
			listeners.add(listener);
		}),
		removeEventListener: vi.fn((_type, listener) => {
			listeners.delete(listener);
		}),
	};
	return { query, listeners };
}

test("applyTheme sets dark class for explicit preferences and returns a noop cleanup", () => {
	const { root, toggles } = fakeRoot();
	const { query } = fakeQuery(false);
	const cleanupDark = applyTheme("dark", root, query);
	expect(toggles).toEqual([["dark", true]]);
	expect(query.addEventListener).not.toHaveBeenCalled();
	cleanupDark();
	const cleanupLight = applyTheme("light", root, query);
	expect(toggles).toEqual([
		["dark", true],
		["dark", false],
	]);
	cleanupLight();
});

test("applyTheme follows system changes until cleaned up", () => {
	const { root, toggles } = fakeRoot();
	const { query, listeners } = fakeQuery(true);
	const cleanup = applyTheme("system", root, query);
	expect(toggles).toEqual([["dark", true]]);
	expect(query.addEventListener).toHaveBeenCalledTimes(1);
	expect(listeners.size).toBe(1);
	[...listeners][0]!({ matches: false });
	expect(toggles).toEqual([
		["dark", true],
		["dark", false],
	]);
	cleanup();
	expect(query.removeEventListener).toHaveBeenCalledTimes(1);
	expect(listeners.size).toBe(0);
});
