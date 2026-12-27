import { within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test } from "vitest";
import {
	change,
	click,
	input,
	renderApp,
	settle,
	storedState,
	submit,
} from "../test/app-test-utils";
import {
	makeChecklist,
	makeProject,
	makeRun,
	makeState,
} from "../test/fixtures";

function runState() {
	return makeState({
		projects: [makeProject({ id: "proj-1", name: "Home" })],
		runs: [
			makeRun({
				id: "run-1",
				name: "Release run",
				projectId: "proj-1",
				tags: ["alpha"],
				dueDate: "2099-05-06",
				checklist: makeChecklist({ frozen: false }),
			}),
			makeRun({
				id: "run-2",
				name: "Frozen run",
				checklist: makeChecklist({ frozen: true }),
			}),
		],
	});
}

function rowFor(title: string): HTMLElement {
	const row = Array.from(document.querySelectorAll("li")).find((item) =>
		item.textContent?.includes(title),
	);
	if (!row) throw new Error(`No row for ${title}`);
	return row;
}

describe("RunDetailPage", () => {
	test("shows a not-found fallback for unknown runs", () => {
		const { getByRole } = renderApp({
			path: "/runs/missing",
			state: runState(),
		});
		expect(getByRole("heading", { name: "Run not found" })).toBeInTheDocument();
		expect(getByRole("link", { name: "Back to runs" })).toHaveAttribute(
			"href",
			"/runs",
		);
	});

	test("renders a live run with all metadata", () => {
		const { getByLabelText, getByRole, getByText } = renderApp({
			path: "/runs/run-1",
			state: runState(),
		});

		expect(getByRole("heading", { name: "Release run" })).toBeInTheDocument();
		expect(getByText("From template “Release”")).toBeInTheDocument();
		expect(
			getByText(
				"Live — this run follows template edits until the first item starts.",
			),
		).toBeInTheDocument();
		expect(getByRole("link", { name: "Back to runs" })).toHaveAttribute(
			"href",
			"/runs",
		);
		expect(getByLabelText("Run name")).toHaveValue("Release run");
		expect(getByLabelText("Run project")).toHaveValue("proj-1");
		expect(getByLabelText("Run tags")).toHaveValue("alpha");
		expect(getByLabelText("Run due date")).toHaveValue("2099-05-06");
	});

	test("renders a frozen run with absent metadata", () => {
		const { getByLabelText, getByText } = renderApp({
			path: "/runs/run-2",
			state: runState(),
		});

		expect(
			getByText("Frozen snapshot — template edits no longer affect this run."),
		).toBeInTheDocument();
		expect(getByLabelText("Run name")).toHaveValue("Frozen run");
		expect(getByLabelText("Run project")).toHaveValue("");
		expect(getByLabelText("Run tags")).toHaveValue("");
		expect(getByLabelText("Run due date")).toHaveValue("");
	});

	test("applies checklist actions and freezes the run on start", () => {
		const { getByText } = renderApp({
			path: "/runs/run-1",
			state: runState(),
		});

		expect(
			getByText(
				"Live — this run follows template edits until the first item starts.",
			),
		).toBeInTheDocument();
		expect(rowFor("First")).toHaveTextContent("Ready");

		click(within(rowFor("First")).getByRole("button", { name: "Start" }));
		expect(rowFor("First")).toHaveTextContent("In progress");
		expect(
			getByText("Frozen snapshot — template edits no longer affect this run."),
		).toBeInTheDocument();

		click(within(rowFor("First")).getByRole("button", { name: "Complete" }));
		expect(rowFor("First")).toHaveTextContent("Done");
		expect(document.body).toHaveTextContent("1 / 3 completed");
	});

	test("saves run metadata, clears optional fields, and validates the name", () => {
		const { getByLabelText, getByRole, queryByRole } = renderApp({
			path: "/runs/run-1",
			state: runState(),
		});
		const form = getByLabelText("Run name").closest("form")!;

		input(getByLabelText("Run name"), "Renamed run");
		input(getByLabelText("Run tags"), "beta, gamma");
		submit(form);
		expect(getByRole("heading", { name: "Renamed run" })).toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.runs[0]).toMatchObject({
			name: "Renamed run",
			projectId: "proj-1",
			dueDate: "2099-05-06",
			tags: ["beta", "gamma"],
		});

		input(getByLabelText("Run name"), "Renamed again");
		change(getByLabelText("Run project"), "");
		input(getByLabelText("Run tags"), "");
		input(getByLabelText("Run due date"), "");
		submit(form);
		expect(getByRole("heading", { name: "Renamed again" })).toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.runs[0]).toMatchObject({
			name: "Renamed again",
			tags: [],
		});
		expect(storedState()!.runs[0]!.projectId).toBeUndefined();
		expect(storedState()!.runs[0]!.dueDate).toBeUndefined();

		input(getByLabelText("Run name"), "   ");
		submit(form);
		expect(getByRole("alert")).toHaveTextContent("Run name is required.");

		input(getByLabelText("Run name"), "Final run");
		submit(form);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(getByRole("heading", { name: "Final run" })).toBeInTheDocument();
	});

	test("deletes a run after confirmation and returns to the list", async () => {
		const { getByRole, queryByRole, queryByText } = renderApp({
			path: "/runs/run-1",
			state: runState(),
		});

		click(getByRole("button", { name: "Delete run" }));
		let dialog = getByRole("dialog", { name: "Delete run" });
		expect(dialog).toHaveTextContent(
			"This removes the run and its checklist progress.",
		);
		click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();

		click(getByRole("button", { name: "Delete run" }));
		dialog = getByRole("dialog", { name: "Delete run" });
		click(within(dialog).getByRole("button", { name: "Delete run" }));
		await settle();

		expect(getByRole("heading", { name: "Runs" })).toBeInTheDocument();
		expect(queryByText("Release run")).not.toBeInTheDocument();
		expect(getByRole("link", { name: "Frozen run" })).toBeInTheDocument();
		window.dispatchEvent(new Event("pagehide"));
		flush();
		expect(storedState()!.runs.map((run) => run.id)).toEqual(["run-2"]);
	});
});
