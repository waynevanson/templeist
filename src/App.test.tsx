import { expect, test } from "vitest";
import { renderApp } from "./test/app-test-utils";

test("renders the tasks page inside the app shell", () => {
	const { getByRole } = renderApp();
	expect(getByRole("banner")).toHaveTextContent("templeist");
	expect(getByRole("main")).toHaveTextContent("Tasks");
	expect(getByRole("button", { name: "Add task" })).toBeInTheDocument();
});
