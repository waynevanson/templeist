import { expect, test } from "vitest";
import { safeFilename } from "./download";

test("safeFilename slugifies names with a fallback", () => {
	expect(safeFilename("Release a version!")).toBe("release-a-version");
	expect(safeFilename("  --- ")).toBe("export");
});
