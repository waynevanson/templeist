import { expect, test } from "vitest";
import { renderApp } from "./test/app-test-utils";

test("renders the tasks page inside the app shell", () => {
	const { getByRole, queryByRole } = renderApp();
	expect(queryByRole("banner")).not.toBeInTheDocument();
	expect(getByRole("main")).toHaveTextContent("Tasks");
	expect(getByRole("heading", { name: "Tasks" })).toBeInTheDocument();
	expect(getByRole("button", { name: "Add task" })).toBeInTheDocument();
});
