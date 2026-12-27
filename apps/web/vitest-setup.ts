import "@testing-library/jest-dom/vitest";
import { cleanup } from "@solidjs/testing-library";
import { afterEach, vi } from "vitest";

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
	localStorage.clear();
	document.documentElement.classList.remove("dark");
});
