import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, expect, test } from "vitest";
import App from "./App";

afterEach(cleanup);

test("renders the app shell", () => {
	const { getByRole } = render(() => <App />);
	expect(getByRole("main")).toHaveTextContent("templeist");
});
