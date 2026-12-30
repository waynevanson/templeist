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

test("focus colors apply instantly and fade out when focus is removed", () => {
	const input = document.createElement("input");
	input.className =
		"transition-colors border border-slate-300 focus:border-sky-500";
	document.body.append(input);

	expect(getComputedStyle(input).transitionDuration).not.toBe("0s");
	input.focus();
	expect(getComputedStyle(input).transitionDuration).toBe("0s");
	input.blur();
	expect(getComputedStyle(input).transitionDuration).not.toBe("0s");

	input.remove();
});
