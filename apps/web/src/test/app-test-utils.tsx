import { memoryHistory } from "@solidjs/router";
import { fireEvent, render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { userEvent } from "vitest/browser";
import AppShell from "../components/AppShell";
import type { AppData } from "../domain/types";
import { createAppRouter } from "../router";
import { AppStateProvider } from "../state/app-state";
import {
	parseStateJson,
	STORAGE_KEY,
	serializePersistedState,
} from "../storage/local-storage";

export const TEST_NOW = "2026-12-27T10:00:00.000Z";

export function seedState(state: AppData, savedAt = TEST_NOW): void {
	localStorage.clear();
	localStorage.setItem(STORAGE_KEY, serializePersistedState(state, savedAt));
}

export function renderApp(
	options: { state?: AppData; path?: string; raw?: string } = {},
) {
	localStorage.clear();
	if (options.raw !== undefined) localStorage.setItem(STORAGE_KEY, options.raw);
	else if (options.state) seedState(options.state);
	const Router = createAppRouter(memoryHistory(options.path ?? "/"));
	return render(() => (
		<AppStateProvider>
			<Router>{(props) => <AppShell>{props.children}</AppShell>}</Router>
		</AppStateProvider>
	));
}

export function click(element: Element): void {
	fireEvent.click(element);
	flush();
}

export function input(element: Element, value: string): void {
	fireEvent.input(element, { target: { value } });
	flush();
}

export function change(element: Element, value: string): void {
	fireEvent.change(element, { target: { value } });
	flush();
}

export function check(element: Element, checked: boolean): void {
	fireEvent.change(element, { target: { checked } });
	flush();
}

export function submit(form: Element): void {
	fireEvent.submit(form);
	flush();
}

export async function chooseFile(
	inputElement: HTMLInputElement,
	file: File,
): Promise<void> {
	const dataTransfer = new DataTransfer();
	dataTransfer.items.add(file);
	inputElement.files = dataTransfer.files;
	fireEvent.change(inputElement);
	// Import handlers await file.text() before resetting the input value.
	for (let attempt = 0; attempt < 100 && inputElement.value !== ""; attempt++) {
		await new Promise((resolve) => setTimeout(resolve, 1));
		flush();
	}
	flush();
}

export function storedState(): AppData | null {
	const raw = localStorage.getItem(STORAGE_KEY);
	if (raw === null) return null;
	const parsed = parseStateJson(raw);
	if (!parsed.ok) throw new Error(parsed.error);
	return parsed.value;
}

export async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
	// dnd-kit schedules pointer-driven moves on animation frames.
	await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
	await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
	flush();
}

export async function dragElement(
	source: Element,
	target: Element,
): Promise<void> {
	const sourceRect = source.getBoundingClientRect();
	const targetRect = target.getBoundingClientRect();
	await userEvent.pointer([
		{
			coords: {
				x: sourceRect.left + sourceRect.width / 2,
				y: sourceRect.top + sourceRect.height / 2,
			},
			keys: "[MouseLeft>]",
		},
		{
			coords: {
				x: targetRect.left + targetRect.width / 2,
				y: targetRect.top + targetRect.height / 2,
			},
			keys: "[/MouseLeft]",
		},
	]);
	await settle();
}
