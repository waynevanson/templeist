import { flush } from "solid-js";
import { expect, test } from "vitest";
import { mountApp } from "./app-root";

test("mounts the app into a root element", () => {
	const root = document.createElement("div");
	document.body.append(root);
	const dispose = mountApp(root);
	flush();
	expect(root.textContent).toContain("templeist");
	dispose();
	root.remove();
});
