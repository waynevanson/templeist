import { within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, test } from "vitest";
import { STORAGE_KEY, serializePersistedState } from "../storage/local-storage";
import {
	click,
	input,
	renderApp,
	submit,
	TEST_NOW,
} from "../test/app-test-utils";
import { makeProject, makeState } from "../test/fixtures";

function projectState() {
	return makeState({
		projects: [
			makeProject({ id: "proj-1", name: "Home" }),
			makeProject({ id: "proj-2", name: "Work" }),
		],
	});
}

describe("ProjectManager", () => {
	test("adds projects and shows validation errors", () => {
		const { getByLabelText, queryByText, queryByRole, getByRole } = renderApp({
			path: "/tasks",
			state: projectState(),
		});
		const region = getByRole("heading", { name: "Projects" }).parentElement!;

		const newProject = getByLabelText("New project name");
		const form = newProject.closest("form")!;

		submit(form);
		expect(queryByRole("alert")).toHaveTextContent("Project name is required.");

		input(newProject, "  Garden  ");
		submit(form);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(within(region).getByText("Garden")).toBeInTheDocument();
		expect(newProject).toHaveValue("");

		input(newProject, "home");
		submit(form);
		expect(queryByRole("alert")).toHaveTextContent(
			"A project with this name already exists.",
		);
		expect(queryByText("home")).not.toBeInTheDocument();
	});

	test("renames projects with cancel and error recovery", () => {
		const { queryByText, getByLabelText, queryByRole, getByRole } = renderApp({
			path: "/tasks",
			state: projectState(),
		});
		const region = getByRole("heading", { name: "Projects" }).parentElement!;

		click(
			within(within(region).getByText("Home").closest("li")!).getByRole(
				"button",
				{ name: "Rename" },
			),
		);
		const editInput = getByLabelText("Rename Home");
		expect(editInput).toHaveValue("Home");
		input(editInput, "House");
		click(
			within(editInput.closest("li")!).getByRole("button", {
				name: "Cancel rename",
			}),
		);
		expect(queryByText("House")).not.toBeInTheDocument();
		expect(within(region).getByText("Home")).toBeInTheDocument();

		click(
			within(within(region).getByText("Home").closest("li")!).getByRole(
				"button",
				{ name: "Rename" },
			),
		);
		input(getByLabelText("Rename Home"), "House");
		click(
			within(getByLabelText("Rename Home").closest("li")!).getByRole("button", {
				name: "Save project",
			}),
		);
		expect(within(region).getByText("House")).toBeInTheDocument();

		click(
			within(within(region).getByText("House").closest("li")!).getByRole(
				"button",
				{ name: "Rename" },
			),
		);
		input(getByLabelText("Rename House"), "   ");
		click(
			within(getByLabelText("Rename House").closest("li")!).getByRole(
				"button",
				{ name: "Save project" },
			),
		);
		expect(queryByRole("alert")).toHaveTextContent("Project name is required.");

		input(getByLabelText("Rename House"), "work");
		click(
			within(getByLabelText("Rename House").closest("li")!).getByRole(
				"button",
				{ name: "Save project" },
			),
		);
		expect(queryByRole("alert")).toHaveTextContent(
			"A project with this name already exists.",
		);

		input(getByLabelText("Rename House"), "Cabin");
		click(
			within(getByLabelText("Rename House").closest("li")!).getByRole(
				"button",
				{ name: "Save project" },
			),
		);
		expect(queryByRole("alert")).not.toBeInTheDocument();
		expect(within(region).getByText("Cabin")).toBeInTheDocument();
		expect(queryByText("House")).not.toBeInTheDocument();
	});

	test("keeps the rename draft when another tab renames the project", () => {
		const { getByLabelText, getByRole } = renderApp({
			path: "/tasks",
			state: projectState(),
		});

		click(
			within(
				within(getByRole("heading", { name: "Projects" }).parentElement!)
					.getByText("Home")
					.closest("li")!,
			).getByRole("button", { name: "Rename" }),
		);
		const editInput = getByLabelText("Rename Home");
		input(editInput, "Cottage");

		const renamed = makeState({
			projects: [
				makeProject({ id: "proj-1", name: "Homebase" }),
				makeProject({ id: "proj-2", name: "Work" }),
			],
		});
		window.dispatchEvent(
			new StorageEvent("storage", {
				key: STORAGE_KEY,
				newValue: serializePersistedState(renamed, TEST_NOW),
			}),
		);
		flush();

		expect(getByLabelText("Rename Homebase")).toHaveValue("Cottage");
	});

	test("deletes projects after confirmation", () => {
		const { getByRole, queryByText, queryByRole } = renderApp({
			path: "/tasks",
			state: projectState(),
		});
		const region = getByRole("heading", { name: "Projects" }).parentElement!;

		click(
			within(within(region).getByText("Work").closest("li")!).getByRole(
				"button",
				{ name: "Delete" },
			),
		);
		let dialog = getByRole("dialog", { name: "Delete project" });
		expect(dialog).toHaveTextContent("Delete project “Work”?");
		click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(within(region).getByText("Work")).toBeInTheDocument();

		click(
			within(within(region).getByText("Work").closest("li")!).getByRole(
				"button",
				{ name: "Delete" },
			),
		);
		dialog = getByRole("dialog", { name: "Delete project" });
		click(within(dialog).getByRole("button", { name: "Delete project" }));
		expect(queryByRole("dialog")).not.toBeInTheDocument();
		expect(queryByText("Work")).not.toBeInTheDocument();
	});
});
