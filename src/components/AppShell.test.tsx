import { cleanup, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import { CORRUPT_PREFIX } from "../storage/local-storage";
import { change, click, renderApp } from "../test/app-test-utils";
import { makeState } from "../test/fixtures";

describe("AppShell", () => {
	test("renders navigation and switches themes", () => {
		const { getByRole } = renderApp({
			state: makeState({ preferences: { theme: "light" } }),
		});

		expect(getByRole("link", { name: "templeist" })).toHaveAttribute(
			"href",
			"/",
		);
		expect(getByRole("link", { name: "Dashboard" })).toHaveAttribute(
			"href",
			"/",
		);
		expect(getByRole("link", { name: "Tasks" })).toHaveAttribute(
			"href",
			"/tasks",
		);
		expect(getByRole("link", { name: "Templates" })).toHaveAttribute(
			"href",
			"/templates",
		);
		expect(getByRole("link", { name: "Runs" })).toHaveAttribute(
			"href",
			"/runs",
		);
		expect(getByRole("link", { name: "Settings" })).toHaveAttribute(
			"href",
			"/settings",
		);

		const theme = getByRole("combobox", { name: "Theme" });
		expect(theme).toHaveValue("light");
		expect(document.documentElement).not.toHaveClass("dark");

		change(theme, "dark");
		expect(theme).toHaveValue("dark");
		expect(document.documentElement).toHaveClass("dark");

		change(theme, "light");
		expect(theme).toHaveValue("light");
		expect(document.documentElement).not.toHaveClass("dark");

		change(theme, "system");
		expect(theme).toHaveValue("system");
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
			state: makeState({ preferences: { theme: "system" } }),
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

		const theme = getByRole("combobox", { name: "Theme" });
		change(theme, "dark");
		expect(removeEventListener).toHaveBeenCalledWith("change", listener);
		expect(document.documentElement).toHaveClass("dark");

		change(theme, "light");
		expect(document.documentElement).not.toHaveClass("dark");

		change(theme, "system");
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

		click(within(alert).getByRole("button", { name: "Dismiss" }));
		expect(queryByRole("alert")).not.toBeInTheDocument();
	});
});
