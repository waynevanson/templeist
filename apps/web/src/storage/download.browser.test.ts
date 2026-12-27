import { expect, test, vi } from "vitest";
import { downloadText } from "./download";

test("downloadText triggers a download and revokes the URL", async () => {
	const createObjectURL = vi
		.spyOn(URL, "createObjectURL")
		.mockReturnValue("blob:test-url");
	const revokeObjectURL = vi
		.spyOn(URL, "revokeObjectURL")
		.mockImplementation(() => {});
	const anchorClick = vi
		.spyOn(HTMLAnchorElement.prototype, "click")
		.mockImplementation(function (this: HTMLAnchorElement) {
			expect(this.href).toBe("blob:test-url");
			expect(this.download).toBe("file.json");
		});

	downloadText("file.json", '{"hello":"world"}');

	expect(createObjectURL).toHaveBeenCalledTimes(1);
	const blob = createObjectURL.mock.calls[0]![0] as Blob;
	expect(blob.type).toBe("application/json");
	expect(await blob.text()).toBe('{"hello":"world"}');
	expect(anchorClick).toHaveBeenCalledTimes(1);
	expect(revokeObjectURL).toHaveBeenCalledWith("blob:test-url");
});
