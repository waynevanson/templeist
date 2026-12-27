export function normalizeTag(tag: string): string {
	return tag.trim().toLowerCase();
}

export function parseTags(input: string | string[]): string[] {
	const parts = typeof input === "string" ? input.split(",") : input;
	const seen = new Set<string>();
	const tags: string[] = [];
	for (const part of parts) {
		const tag = normalizeTag(part);
		if (tag && !seen.has(tag)) {
			seen.add(tag);
			tags.push(tag);
		}
	}
	return tags;
}
