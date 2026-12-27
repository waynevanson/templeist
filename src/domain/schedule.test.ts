import { describe, expect, test } from "vitest";
import { makeRun, makeState, makeTemplate, NOW } from "../test/fixtures";
import { latestOccurrence, materializeScheduledRuns } from "./schedule";
import type { RecurrenceRule } from "./types";

function local(
	year: number,
	month: number,
	day: number,
	hour = 0,
	minute = 0,
): Date {
	return new Date(year, month - 1, day, hour, minute, 0, 0);
}

describe("latestOccurrence", () => {
	test("daily", () => {
		const rule: RecurrenceRule = {
			frequency: "daily",
			startDate: "2026-03-10",
			timeOfDay: "09:30",
		};
		expect(latestOccurrence(rule, local(2026, 3, 10, 9, 29))).toBeNull();
		expect(latestOccurrence(rule, local(2026, 3, 11, 8, 0))).toEqual(
			local(2026, 3, 10, 9, 30),
		);
		expect(latestOccurrence(rule, local(2026, 3, 11, 10, 0))).toEqual(
			local(2026, 3, 11, 9, 30),
		);
		expect(latestOccurrence(rule, local(2026, 3, 11, 9, 30))).toEqual(
			local(2026, 3, 11, 9, 30),
		);
	});

	test("weekly", () => {
		const rule: RecurrenceRule = {
			frequency: "weekly",
			startDate: "2026-03-10",
			timeOfDay: "09:00",
		};
		expect(latestOccurrence(rule, local(2026, 3, 10, 8, 0))).toBeNull();
		expect(latestOccurrence(rule, local(2026, 3, 10, 10, 0))).toEqual(
			local(2026, 3, 10, 9, 0),
		);
		expect(latestOccurrence(rule, local(2026, 3, 12, 10, 0))).toEqual(
			local(2026, 3, 10, 9, 0),
		);
		expect(latestOccurrence(rule, local(2026, 3, 17, 8, 0))).toEqual(
			local(2026, 3, 10, 9, 0),
		);
		expect(latestOccurrence(rule, local(2026, 3, 17, 10, 0))).toEqual(
			local(2026, 3, 17, 9, 0),
		);
		expect(latestOccurrence(rule, local(2026, 3, 20, 10, 0))).toEqual(
			local(2026, 3, 17, 9, 0),
		);
	});

	test("monthly clamps to the end of shorter months", () => {
		const rule: RecurrenceRule = {
			frequency: "monthly",
			startDate: "2026-01-31",
			timeOfDay: "08:00",
		};
		expect(latestOccurrence(rule, local(2026, 1, 30, 9, 0))).toBeNull();
		expect(latestOccurrence(rule, local(2026, 1, 31, 9, 0))).toEqual(
			local(2026, 1, 31, 8, 0),
		);
		expect(latestOccurrence(rule, local(2026, 2, 28, 7, 0))).toEqual(
			local(2026, 1, 31, 8, 0),
		);
		expect(latestOccurrence(rule, local(2026, 2, 28, 9, 0))).toEqual(
			local(2026, 2, 28, 8, 0),
		);
		expect(latestOccurrence(rule, local(2026, 3, 31, 7, 0))).toEqual(
			local(2026, 2, 28, 8, 0),
		);
		expect(latestOccurrence(rule, local(2026, 3, 31, 9, 0))).toEqual(
			local(2026, 3, 31, 8, 0),
		);
	});

	test("monthly handles January rollover and leap years", () => {
		const rollover: RecurrenceRule = {
			frequency: "monthly",
			startDate: "2026-12-31",
			timeOfDay: "08:00",
		};
		expect(latestOccurrence(rollover, local(2027, 1, 15, 9, 0))).toEqual(
			local(2026, 12, 31, 8, 0),
		);
		expect(latestOccurrence(rollover, local(2027, 1, 31, 9, 0))).toEqual(
			local(2027, 1, 31, 8, 0),
		);
		const leap: RecurrenceRule = {
			frequency: "monthly",
			startDate: "2024-01-31",
			timeOfDay: "08:00",
		};
		expect(latestOccurrence(leap, local(2024, 2, 29, 9, 0))).toEqual(
			local(2024, 2, 29, 8, 0),
		);
	});
});

describe("materializeScheduledRuns", () => {
	test("creates the latest missed occurrence and records it", () => {
		const scheduled = makeTemplate({
			id: "tpl-scheduled",
			name: "Daily review",
			tags: ["routine"],
			projectId: "p1",
			recurrence: {
				frequency: "daily",
				startDate: "2026-03-10",
				timeOfDay: "09:00",
			},
		});
		const plain = makeTemplate({ id: "tpl-plain", tags: [] });
		const state = makeState({ templates: [scheduled, plain] });
		const now = new Date(2026, 2, 12, 10, 0, 0, 0);
		const next = materializeScheduledRuns(state, now);
		expect(next.runs).toHaveLength(1);
		const run = next.runs[0]!;
		expect(run).toMatchObject({
			id: "scheduled:tpl-scheduled:2026-03-12T09:00",
			name: "Daily review · 2026-03-12",
			tags: ["routine"],
			projectId: "p1",
			dueDate: "2026-03-12",
			createdAt: now.toISOString(),
		});
		expect(run.checklist.templateId).toBe("tpl-scheduled");
		expect(run.scheduledFor).toBe(
			new Date(2026, 2, 12, 9, 0, 0, 0).toISOString(),
		);
		expect(next.templates[0]!.lastScheduledOccurrence).toBe("2026-03-12T09:00");
		expect(next.templates[1]).toBe(plain);
	});

	test("does not duplicate occurrences and skips earlier keys", () => {
		const scheduled = makeTemplate({
			id: "tpl-scheduled",
			recurrence: {
				frequency: "daily",
				startDate: "2026-03-10",
				timeOfDay: "09:00",
			},
		});
		const state = makeState({ templates: [scheduled] });
		const atNoon = new Date(2026, 2, 12, 12, 0, 0, 0);
		const first = materializeScheduledRuns(state, atNoon);
		expect(first.runs).toHaveLength(1);
		const again = materializeScheduledRuns(first, atNoon);
		expect(again.runs).toHaveLength(1);
		expect(again.runs[0]!.id).toBe(first.runs[0]!.id);
		const earlier = materializeScheduledRuns(
			again,
			new Date(2026, 2, 12, 8, 0, 0, 0),
		);
		expect(earlier.runs).toHaveLength(1);
		expect(earlier.templates[0]!.lastScheduledOccurrence).toBe(
			"2026-03-12T09:00",
		);
	});

	test("creates a new run when the next occurrence arrives", () => {
		const scheduled = makeTemplate({
			id: "tpl-scheduled",
			recurrence: {
				frequency: "daily",
				startDate: "2026-03-10",
				timeOfDay: "09:00",
			},
		});
		const existing = makeRun({ id: "manual-run" });
		const state = makeState({ templates: [scheduled], runs: [existing] });
		const first = materializeScheduledRuns(
			state,
			new Date(2026, 2, 12, 12, 0, 0, 0),
		);
		const second = materializeScheduledRuns(
			first,
			new Date(2026, 2, 13, 12, 0, 0, 0),
		);
		expect(second.runs.map((r) => r.id)).toEqual([
			"manual-run",
			"scheduled:tpl-scheduled:2026-03-12T09:00",
			"scheduled:tpl-scheduled:2026-03-13T09:00",
		]);
		expect(second.templates[0]!.lastScheduledOccurrence).toBe(
			"2026-03-13T09:00",
		);
		expect(second.runs[1]!.projectId).toBeUndefined();
	});

	test("does nothing before the first occurrence", () => {
		const scheduled = makeTemplate({
			id: "tpl-scheduled",
			recurrence: {
				frequency: "daily",
				startDate: "2026-03-10",
				timeOfDay: "09:00",
			},
		});
		const state = makeState({ templates: [scheduled] });
		const next = materializeScheduledRuns(
			state,
			new Date(2026, 2, 9, 12, 0, 0, 0),
		);
		expect(next.runs).toBe(state.runs);
		expect(next.templates[0]!.lastScheduledOccurrence).toBeUndefined();
	});

	test("keeps NOW import used", () => {
		expect(NOW).toBe("2026-12-27T10:00:00.000Z");
	});
});
