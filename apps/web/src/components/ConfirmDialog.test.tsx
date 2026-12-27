import { fireEvent, render } from "@solidjs/testing-library";
import { describe, expect, test, vi } from "vitest";
import ConfirmDialog from "./ConfirmDialog";

describe("ConfirmDialog", () => {
	test("renders title, message and confirm label", () => {
		const { getByRole, getByText } = render(() => (
			<ConfirmDialog
				title="Delete item"
				message="Are you sure?"
				confirmLabel="Delete it"
				onConfirm={() => {}}
				onCancel={() => {}}
			/>
		));

		const dialog = getByRole("dialog", { name: "Delete item" });
		expect(dialog).toHaveAttribute("aria-modal", "true");
		expect(dialog).toHaveTextContent("Are you sure?");
		expect(getByText("Delete it")).toBeInTheDocument();
	});

	test("calls onConfirm when confirming", () => {
		const onConfirm = vi.fn();
		const { getByRole } = render(() => (
			<ConfirmDialog
				title="Delete item"
				message="Are you sure?"
				confirmLabel="Delete it"
				onConfirm={onConfirm}
				onCancel={() => {}}
			/>
		));

		fireEvent.click(getByRole("button", { name: "Delete it" }));
		expect(onConfirm).toHaveBeenCalledTimes(1);
	});

	test("calls onCancel from the button and backdrop, but not from the dialog body", () => {
		const onCancel = vi.fn();
		const { getByRole } = render(() => (
			<ConfirmDialog
				title="Delete item"
				message="Are you sure?"
				confirmLabel="Delete it"
				onConfirm={() => {}}
				onCancel={onCancel}
			/>
		));

		const dialog = getByRole("dialog", { name: "Delete item" });
		fireEvent.click(dialog);
		expect(onCancel).not.toHaveBeenCalled();

		fireEvent.click(getByRole("button", { name: "Cancel" }));
		expect(onCancel).toHaveBeenCalledTimes(1);

		fireEvent.click(getByRole("presentation"));
		expect(onCancel).toHaveBeenCalledTimes(2);
	});
});
