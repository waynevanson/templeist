import "@testing-library/jest-dom/vitest";
import { cleanup } from "@solidjs/testing-library";
import { afterEach, vi } from "vitest";

afterEach(() => {
	cleanup();
	// Flush pending callbacks before restoring real timers: dnd-kit's global
	// scheduler tracks pending work and can get stuck if a faked animation
	// frame is discarded, breaking pointer moves in later tests.
	if (vi.isFakeTimers()) vi.runOnlyPendingTimers();
	vi.useRealTimers();
	vi.restoreAllMocks();
	localStorage.clear();
	document.documentElement.classList.remove("dark");
});
