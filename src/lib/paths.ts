export function withBase(base: string, path: string): string {
	const normalizedBase = base.endsWith("/") ? base.slice(0, -1) : base;
	const normalizedPath = path.startsWith("/") ? path : `/${path}`;
	return `${normalizedBase}${normalizedPath}`;
}

function baseUrl(): string {
	return import.meta.env.BASE_URL;
}

export const appPaths = {
	home: () => withBase(baseUrl(), "/"),
	tasks: () => withBase(baseUrl(), "/tasks"),
	task: (id: string) => withBase(baseUrl(), `/tasks/${encodeURIComponent(id)}`),
	settings: () => withBase(baseUrl(), "/settings"),
};
