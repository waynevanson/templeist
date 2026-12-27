import { expect, test } from "vitest";
import { renderApp } from "./test/app-test-utils";

test("renders the dashboard inside the app shell", () => {
	const { getByRole, getByText } = renderApp();
	expect(getByRole("banner")).toHaveTextContent("templeist");
	expect(getByRole("main")).toHaveTextContent("Dashboard");
	expect(getByText("Start from a template")).toBeInTheDocument();
});
