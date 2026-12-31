import { cleanup, fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import { CORRUPT_PREFIX } from "../storage/local-storage";
import { renderApp } from "../test/app-test-utils";
import { makeState } from "../test/fixtures";

describe("AppShell", () => {
	test("renders navigation and switches themes", () => {
		const { getByRole, queryByRole } = renderApp({
			state: makeState({
				preferences: { theme: "light", graphView: false },
			}),
		});

		expect(getByRole("link", { name: "templeist" })).toHaveAttribute(
			"href",
			"/tasks",
		);
		expect(getByRole("link", { name: "Tasks" })).toHaveAttribute(
			"href",
			"/tasks",
		);
		expect(queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
		expect(queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
		expect(queryByRole("link", { name: "Templates" })).not.toBeInTheDocument();
		expect(queryByRole("link", { name: "Runs" })).not.toBeInTheDocument();

		const theme = getByRole("combobox", { name: "Theme" });
		expect(theme).toHaveValue("light");
		expect(document.documentElement).not.toHaveClass("dark");

		flush(() => fireEvent.change(theme, { target: { value: "dark" } }));
		expect(theme).toHaveValue("dark");
		expect(document.documentElement).toHaveClass("dark");

		flush(() => fireEvent.change(theme, { target: { value: "light" } }));
		expect(theme).toHaveValue("light");
		expect(document.documentElement).not.toHaveClass("dark");

		flush(() => fireEvent.change(theme, { target: { value: "system" } }));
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

		const theme = getByRole("combobox", { name: "Theme" });
		flush(() => fireEvent.change(theme, { target: { value: "dark" } }));
		expect(removeEventListener).toHaveBeenCalledWith("change", listener);
		expect(document.documentElement).toHaveClass("dark");

		flush(() => fireEvent.change(theme, { target: { value: "light" } }));
		expect(document.documentElement).not.toHaveClass("dark");

		flush(() => fireEvent.change(theme, { target: { value: "system" } }));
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

		flush(() => fireEvent.click(within(alert).getByRole("button", { name: "Dismiss" })));
		expect(queryByRole("alert")).not.toBeInTheDocument();
	});
});
