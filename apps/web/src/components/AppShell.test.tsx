import { cleanup, fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import { CORRUPT_PREFIX } from "../storage/local-storage";
import { renderApp } from "../test/app-test-utils";
import { makeState } from "../test/fixtures";

describe("AppShell", () => {
	test("renders the tasks page without header navigation", () => {
		const { getByRole, queryByRole } = renderApp({
			state: makeState({
				preferences: { theme: "light", graphView: false },
			}),
		});

		expect(getByRole("main")).toHaveTextContent("Tasks");
		expect(getByRole("heading", { name: "Tasks" })).toBeInTheDocument();
		expect(queryByRole("banner")).not.toBeInTheDocument();
		for (const name of [
			"templeist",
			"Tasks",
			"Dashboard",
			"Settings",
			"Templates",
			"Runs",
		]) {
			expect(queryByRole("link", { name })).not.toBeInTheDocument();
		}
	});

	test("follows system theme changes through matchMedia", () => {
		let listener: ((event: { matches: boolean }) => void) | undefined;
		const addEventListener = vi.fn(
			(_type: string, callback: EventListenerOrEventListenerObject) => {
				listener = callback as unknown as (event: { matches: boolean }) => void;
			},
		);
		const removeEventListener = vi.fn();
		const matchMedia = vi.spyOn(window, "matchMedia").mockReturnValue({
			matches: true,
			media: "(prefers-color-scheme: dark)",
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener,
			removeEventListener,
			dispatchEvent: vi.fn(),
		} as unknown as MediaQueryList);

		const { getByRole } = renderApp({
			state: makeState({
				preferences: { theme: "system", graphView: false },
			}),
		});

		expect(matchMedia).toHaveBeenCalledWith("(prefers-color-scheme: dark)");
		expect(addEventListener).toHaveBeenCalledWith(
			"change",
			expect.any(Function),
		);
		expect(document.documentElement).toHaveClass("dark");

		listener?.({ matches: false });
		flush();
		expect(document.documentElement).not.toHaveClass("dark");

		const themeButton = () => getByRole("button", { name: /Theme/ });
		flush(() => fireEvent.click(themeButton()));
		expect(themeButton()).toHaveAccessibleName("Theme: Light");
		expect(removeEventListener).toHaveBeenCalledWith("change", listener);
		expect(document.documentElement).not.toHaveClass("dark");

		flush(() => fireEvent.click(themeButton()));
		expect(themeButton()).toHaveAccessibleName("Theme: Dark");
		expect(document.documentElement).toHaveClass("dark");

		flush(() => fireEvent.click(themeButton()));
		expect(themeButton()).toHaveAccessibleName("Theme: System");
		cleanup();
		expect(removeEventListener).toHaveBeenCalledTimes(2);
		expect(listener).toBeDefined();
	});

	test("shows corrupt storage errors with a corrupt backup and dismisses them", () => {
		const { getByRole, queryByRole } = renderApp({ raw: "{ not json" });

		const alert = getByRole("alert");
		expect(alert).toHaveTextContent("Saved data is corrupted.");
		expect(
			Object.keys(localStorage).some((key) => key.startsWith(CORRUPT_PREFIX)),
		).toBe(true);

		flush(() =>
			fireEvent.click(within(alert).getByRole("button", { name: "Dismiss" })),
		);
		expect(queryByRole("alert")).not.toBeInTheDocument();
	});
});
