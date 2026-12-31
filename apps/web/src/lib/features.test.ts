import { describe, expect, test } from "vitest";
import { parseFeatureFlag } from "./features";

describe("parseFeatureFlag", () => {
	test("disables missing, empty, false, and unrecognized values", () => {
		expect(parseFeatureFlag(undefined)).toBe(false);
		expect(parseFeatureFlag("")).toBe(false);
		expect(parseFeatureFlag("false")).toBe(false);
		expect(parseFeatureFlag("0")).toBe(false);
		expect(parseFeatureFlag("yes")).toBe(false);
	});

	test("enables true and 1 values", () => {
		expect(parseFeatureFlag("true")).toBe(true);
		expect(parseFeatureFlag("1")).toBe(true);
	});
});
