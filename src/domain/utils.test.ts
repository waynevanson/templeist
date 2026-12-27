import { describe, expect, test } from "vitest";
import { emptyState } from "./defaults";
import { createId } from "./ids";
import { err, ok } from "./result";
import { normalizeTag, parseTags } from "./tags";
import {
	formatLocalDate,
	formatLocalDateTime,
	isIsoDate,
	isNonEmptyString,
	isPositiveInt,
	isTimeOfDay,
	parseLocalDate,
	parseOptionalNumber,
} from "./validation";

describe("tags", () => {
	test("normalizes a tag", () => {
		expect(normalizeTag("  Work ")).toBe("work");
	});

	test("parses comma-separated tags, trimming, lowercasing, and deduplicating", () => {
		expect(parseTags(" Work, home ,, WORK, urgent ")).toEqual([
			"work",
			"home",
			"urgent",
		]);
	});

	test("parses an array of tags", () => {
		expect(parseTags(["Alpha", "alpha", " ", "Beta"])).toEqual([
			"alpha",
			"beta",
		]);
	});
});

describe("validation", () => {
	test("isNonEmptyString", () => {
		expect(isNonEmptyString("x")).toBe(true);
		expect(isNonEmptyString("   ")).toBe(false);
	});

	test("isPositiveInt", () => {
		expect(isPositiveInt(1)).toBe(true);
		expect(isPositiveInt(0)).toBe(false);
		expect(isPositiveInt(-2)).toBe(false);
		expect(isPositiveInt(1.5)).toBe(false);
	});

	test("isIsoDate", () => {
		expect(isIsoDate("2026-12-27")).toBe(true);
		expect(isIsoDate("2024-02-29")).toBe(true);
		expect(isIsoDate("2026-02-29")).toBe(false);
		expect(isIsoDate("2026-13-01")).toBe(false);
		expect(isIsoDate("27-12-2026")).toBe(false);
	});

	test("isTimeOfDay", () => {
		expect(isTimeOfDay("00:00")).toBe(true);
		expect(isTimeOfDay("23:59")).toBe(true);
		expect(isTimeOfDay("24:00")).toBe(false);
		expect(isTimeOfDay("9:00")).toBe(false);
	});

	test("parseOptionalNumber", () => {
		expect(parseOptionalNumber("  ")).toBeUndefined();
		expect(parseOptionalNumber(" 12 ")).toBe(12);
		expect(Number.isNaN(parseOptionalNumber("abc"))).toBe(true);
	});

	test("local date helpers", () => {
		const date = parseLocalDate("2026-03-05");
		expect(formatLocalDate(date)).toBe("2026-03-05");
		date.setHours(7, 4, 0, 0);
		expect(formatLocalDateTime(date)).toBe("2026-03-05T07:04");
		expect(formatLocalDateTime(new Date(2026, 10, 20, 15, 30))).toBe(
			"2026-11-20T15:30",
		);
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
			projects: [],
			templates: [],
			tasks: [],
			runs: [],
			preferences: { theme: "system" },
		});
	});
});
