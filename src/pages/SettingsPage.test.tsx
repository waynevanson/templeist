import { fireEvent, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";
import { serializeWorkspace } from "../domain/transfer";
import {
	chooseFile,
	click,
	renderApp,
	storedState,
	TEST_NOW,
} from "../test/app-test-utils";
import {
	makeProject,
	makeRun,
	makeState,
	makeTask,
	makeTemplate,
} from "../test/fixtures";

function settingsState() {
	return makeState({
		projects: [makeProject({ id: "proj-1", name: "Home" })],
		templates: [makeTemplate({ id: "tpl-1" })],
		tasks: [makeTask({ id: "task-1" })],
		runs: [makeRun({ id: "run-1" })],
	});
}

describe("SettingsPage", () => {
	test("exports the workspace as a downloadable JSON file", async () => {
		const createObjectURL = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:workspace");
		const revokeObjectURL = vi
			.spyOn(URL, "revokeObjectURL")
			.mockImplementation(() => {});
		const downloads: Array<{ href: string; download: string }> = [];
		const clickSpy = vi
			.spyOn(HTMLAnchorElement.prototype, "click")
			.mockImplementation(function (this: HTMLAnchorElement) {
				downloads.push({ href: this.href, download: this.download });
			});

		const { getByRole } = renderApp({
			path: "/settings",
			state: settingsState(),
		});

		click(getByRole("button", { name: "Export workspace" }));
		expect(getByRole("status")).toHaveTextContent("Workspace exported.");
		expect(createObjectURL).toHaveBeenCalledTimes(1);
		expect(revokeObjectURL).toHaveBeenCalledWith("blob:workspace");
		expect(clickSpy).toHaveBeenCalledTimes(1);
		expect(downloads[0]!.href).toBe("blob:workspace");
		expect(downloads[0]!.download).toMatch(
			/^templeist-workspace-\d{4}-\d{2}-\d{2}\.json$/,
		);

		const blob = createObjectURL.mock.calls[0]![0] as Blob;
		const exported = JSON.parse(await blob.text()) as {
			kind: string;
			data: { projects: Array<{ name: string }> };
		};
		expect(exported.kind).toBe("templeist.workspace");
		expect(exported.data.projects[0]!.name).toBe("Home");
	});

	test("imports a workspace file and reports invalid files", async () => {
		const { getByLabelText, getByRole, queryByRole } = renderApp({
			path: "/settings",
		});
		const input = getByLabelText("Import workspace file") as HTMLInputElement;
		expect(queryByRole("status")).not.toBeInTheDocument();

		const workspace = serializeWorkspace(
			makeState({
				projects: [makeProject({ id: "proj-imported", name: "Imported" })],
			}),
			TEST_NOW,
		);
		await chooseFile(
			input,
			new File([workspace], "workspace.json", { type: "application/json" }),
		);
		expect(getByRole("status")).toHaveTextContent("Workspace imported.");
		expect(input.value).toBe("");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.projects.map((project) => project.name)).toEqual([
			"Imported",
		]);

		await chooseFile(
			input,
			new File(["not json"], "broken.json", { type: "application/json" }),
		);
		expect(getByRole("status")).toHaveTextContent(
			"This file is not valid JSON.",
		);
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.projects.map((project) => project.name)).toEqual([
			"Imported",
		]);

		await chooseFile(
			input,
			new File(['{"kind":"other"}'], "wrong.json", {
				type: "application/json",
			}),
		);
		expect(getByRole("status").textContent).toMatch(/^Invalid workspace file:/);

		fireEvent.change(input);
		expect(getByRole("status").textContent).toMatch(/^Invalid workspace file:/);
	});

	test("loads samples and resets all data after confirmation", () => {
		const { getByRole, queryByRole } = renderApp({
			path: "/settings",
			state: settingsState(),
		});

		click(getByRole("button", { name: "Load sample templates" }));
		expect(getByRole("status")).toHaveTextContent("Sample templates added.");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.templates).toHaveLength(4);

		click(getByRole("button", { name: "Reset all data" }));
		let dialog = getByRole("dialog", { name: "Reset all data" });
		expect(dialog).toHaveTextContent(
			"This removes all projects, templates, tasks, and runs.",
		);
		click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(getByRole("status")).toHaveTextContent("Sample templates added.");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.templates).toHaveLength(4);

		click(getByRole("button", { name: "Reset all data" }));
		dialog = getByRole("dialog", { name: "Reset all data" });
		expect(dialog).toHaveTextContent(
			"This removes all projects, templates, tasks, and runs.",
		);
		click(within(dialog).getByRole("button", { name: "Reset" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(getByRole("status")).toHaveTextContent("All data reset.");
		window.dispatchEvent(new Event("pagehide"));
		flush();
		const saved = storedState()!;
		expect(saved.projects).toEqual([]);
		expect(saved.templates).toEqual([]);
		expect(saved.tasks).toEqual([]);
		expect(saved.runs).toEqual([]);
	});
});
