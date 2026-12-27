const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isNonEmptyString(value: string): boolean {
	return value.trim().length > 0;
}

export function isPositiveInt(value: number): boolean {
	return Number.isInteger(value) && value > 0;
}

export function isIsoDate(value: string): boolean {
	if (!ISO_DATE.test(value)) return false;
	const parts = value.split("-").map(Number);
	const year = parts[0]!;
	const month = parts[1]!;
	const day = parts[2]!;
	const date = new Date(Date.UTC(year, month - 1, day));
	return (
		date.getUTCFullYear() === year &&
		date.getUTCMonth() === month - 1 &&
		date.getUTCDate() === day
	);
}

export function formatLocalDate(date: Date): string {
	const year = String(date.getFullYear()).padStart(4, "0");
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

export function parseOptionalNumber(raw: string): number | undefined {
	const trimmed = raw.trim();
	return trimmed === "" ? undefined : Number(trimmed);
}
