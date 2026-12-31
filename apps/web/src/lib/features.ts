import * as v from "valibot";

export interface FeatureFlags {
	readonly joinMode: boolean;
	readonly graphView: boolean;
}

const featureFlagSchema = v.pipe(
	v.picklist(["true", "1", "false", "0"]),
	v.transform((value) => value === "true" || value === "1"),
);

export function parseFeatureFlag(value: string | undefined): boolean {
	const parsed = v.safeParse(featureFlagSchema, value);
	return parsed.success ? parsed.output : false;
}

export const featureFlags: FeatureFlags = {
	joinMode: parseFeatureFlag(import.meta.env.VITE_FEATURE_JOIN_MODE),
	graphView: parseFeatureFlag(import.meta.env.VITE_FEATURE_GRAPH_VIEW),
};
