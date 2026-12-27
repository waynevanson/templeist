import { instantiateChecklist } from "./checklists";
import type {
	AppData,
	ChecklistRun,
	ChecklistTemplate,
	RecurrenceRule,
} from "./types";
import {
	formatLocalDate,
	formatLocalDateTime,
	parseLocalDate,
} from "./validation";

function timeParts(timeOfDay: string): [number, number] {
	const parts = timeOfDay.split(":").map(Number);
	return [parts[0]!, parts[1]!];
}

function dayNumber(date: Date): number {
	return Math.floor(
		Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
	);
}

function dateAtTime(base: Date, hour: number, minute: number): Date {
	return new Date(
		base.getFullYear(),
		base.getMonth(),
		base.getDate(),
		hour,
		minute,
		0,
		0,
	);
}

function addDays(date: Date, days: number): Date {
	return new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate() + days,
		date.getHours(),
		date.getMinutes(),
		0,
		0,
	);
}

function daysInMonth(year: number, monthIndex: number): number {
	return new Date(year, monthIndex + 1, 0).getDate();
}

export function latestOccurrence(rule: RecurrenceRule, now: Date): Date | null {
	const [hour, minute] = timeParts(rule.timeOfDay);
	const startDay = parseLocalDate(rule.startDate);
	const start = dateAtTime(startDay, hour, minute);
	if (now.getTime() < start.getTime()) return null;

	if (rule.frequency === "daily") {
		let candidate = dateAtTime(now, hour, minute);
		if (candidate.getTime() > now.getTime()) candidate = addDays(candidate, -1);
		return candidate;
	}

	if (rule.frequency === "weekly") {
		const daysSinceStart = dayNumber(now) - dayNumber(startDay);
		const weeks = Math.floor(daysSinceStart / 7);
		let candidate = addDays(startDay, weeks * 7);
		candidate = dateAtTime(candidate, hour, minute);
		if (candidate.getTime() > now.getTime()) candidate = addDays(candidate, -7);
		return candidate;
	}

	const anchorDay = startDay.getDate();
	let year = now.getFullYear();
	let month = now.getMonth();
	let candidate = dateAtTime(
		new Date(year, month, Math.min(anchorDay, daysInMonth(year, month))),
		hour,
		minute,
	);
	if (candidate.getTime() > now.getTime()) {
		month -= 1;
		if (month < 0) {
			month = 11;
			year -= 1;
		}
		candidate = dateAtTime(
			new Date(year, month, Math.min(anchorDay, daysInMonth(year, month))),
			hour,
			minute,
		);
	}
	return candidate;
}

export function materializeScheduledRuns(state: AppData, now: Date): AppData {
	const createdRuns: ChecklistRun[] = [];
	const templates = state.templates.map((template): ChecklistTemplate => {
		if (!template.recurrence) return template;
		const occurrence = latestOccurrence(template.recurrence, now);
		if (!occurrence) return template;
		const key = formatLocalDateTime(occurrence);
		if (
			template.lastScheduledOccurrence !== undefined &&
			key <= template.lastScheduledOccurrence
		) {
			return template;
		}
		const run: ChecklistRun = {
			id: `scheduled:${template.id}:${key}`,
			name: `${template.name} · ${formatLocalDate(occurrence)}`,
			tags: [...template.tags],
			dueDate: formatLocalDate(occurrence),
			checklist: instantiateChecklist(template),
			scheduledFor: occurrence.toISOString(),
			createdAt: now.toISOString(),
		};
		if (template.projectId !== undefined) run.projectId = template.projectId;
		createdRuns.push(run);
		return { ...template, lastScheduledOccurrence: key };
	});

	return {
		...state,
		templates,
		runs: createdRuns.length > 0 ? [...state.runs, ...createdRuns] : state.runs,
	};
}
