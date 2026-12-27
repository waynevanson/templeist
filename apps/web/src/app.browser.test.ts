import { expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import "./app.css";

test("hover colors apply instantly and fade out when the pointer leaves", async () => {
	const button = document.createElement("button");
	button.className = "transition-colors bg-white hover:bg-slate-100";
	button.textContent = "Hover";
	document.body.append(button);

	expect(getComputedStyle(button).transitionDuration).not.toBe("0s");
	await userEvent.hover(button);
	expect(getComputedStyle(button).transitionDuration).toBe("0s");
	await userEvent.unhover(button);
	expect(getComputedStyle(button).transitionDuration).not.toBe("0s");

	button.remove();
});
