import { expect, test } from "vitest";
import { renderApp } from "../test/app-test-utils";

test("renders the not-found page for unknown routes", () => {
	const { getByRole } = renderApp({ path: "/does-not-exist" });

	expect(getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
	expect(getByRole("link", { name: "Go to the dashboard" })).toHaveAttribute(
		"href",
		"/",
	);
});
