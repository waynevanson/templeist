import { describe, expect, test } from "vitest";
import { emptyState } from "./defaults";
import { createId } from "./ids";
import { err, ok } from "./result";
import { formatLocalDate, isNonEmptyString } from "./validation";

describe("validation", () => {
	test("isNonEmptyString", () => {
		expect(isNonEmptyString("x")).toBe(true);
		expect(isNonEmptyString("   ")).toBe(false);
	});

	test("formatLocalDate", () => {
		expect(formatLocalDate(new Date(2026, 2, 5))).toBe("2026-03-05");
		expect(formatLocalDate(new Date(2026, 10, 20))).toBe("2026-11-20");
	});
});

describe("misc", () => {
	test("createId returns a uuid", () => {
		expect(createId()).toMatch(/^[0-9a-f-]{36}$/);
	});

	test("result helpers", () => {
		expect(ok(3)).toEqual({ ok: true, value: 3 });
		expect(err("nope")).toEqual({ ok: false, error: "nope" });
	});

	test("emptyState", () => {
		expect(emptyState()).toEqual({
			tasks: [],
			preferences: { theme: "system", graphView: false },
		});
	});
});
