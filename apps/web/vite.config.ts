import { copyFileSync } from "node:fs";
import { resolve } from "node:path";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const basePath = process.env.BASE_PATH ?? "/";

function spaFallback404(): Plugin {
	let outDir = "dist";
	return {
		name: "spa-fallback-404",
		apply: "build",
		configResolved(config) {
			outDir = config.build.outDir;
		},
		closeBundle() {
			copyFileSync(resolve(outDir, "index.html"), resolve(outDir, "404.html"));
		},
	};
}

export default defineConfig({
	base: basePath,
	plugins: [solid(), tailwindcss(), spaFallback404()],
	server: {
		port: 3000,
	},
	build: {
		target: "esnext",
		assetsInlineLimit: 0,
	},
	test: {
		globals: false,
		projects: [
			{
				extends: true,
				test: {
					name: "node",
					environment: "node",
					include: ["src/**/*.test.ts"],
					exclude: ["src/**/*.browser.test.ts"],
				},
			},
			{
				extends: true,
				test: {
					name: "browser",
					include: ["src/**/*.test.tsx", "src/**/*.browser.test.ts"],
					setupFiles: ["./vitest-setup.ts"],
					browser: {
						enabled: true,
						provider: playwright(),
						headless: true,
						instances: [{ browser: "chromium" }],
					},
				},
			},
		],
		coverage: {
			provider: "v8",
			// Solid 2 compiles reactive `value={...}` bindings into grouped effects
			// with compiler-generated guards: `setStatefulProperty(el, "value",
			// v ?? "")` and `(v !== prev || !heldRead())`. Those propagation
			// details are not application branches; our own `??` expressions use
			// member/call expressions (not bare identifiers), so they stay counted.
			ignoreNode: (node, type) => {
				if (type !== "branch" || node.type !== "LogicalExpression") {
					return false;
				}
				if (
					node.operator === "??" &&
					node.left.type === "Identifier" &&
					node.right.type === "Literal" &&
					node.right.value === ""
				) {
					return true;
				}
				return (
					node.operator === "&&" &&
					node.left.type === "LogicalExpression" &&
					node.left.operator === "||" &&
					node.left.left.type === "BinaryExpression" &&
					node.left.left.operator === "!==" &&
					node.left.left.right.type === "ChainExpression" &&
					node.left.left.right.expression.type === "MemberExpression" &&
					node.left.left.right.expression.object.type === "Identifier" &&
					node.left.left.right.expression.object.name === "_p$" &&
					node.left.right.type === "UnaryExpression" &&
					node.left.right.operator === "!" &&
					node.left.right.argument.type === "Identifier"
				);
			},
			include: ["src/**/*.{ts,tsx}"],
			exclude: [
				"src/index.tsx",
				"src/domain/types.ts",
				"src/**/*.test.{ts,tsx}",
				"src/test/**",
				"src/**/*.d.ts",
			],
			reporter: ["text", "html", "lcov"],
			thresholds: {
				lines: 100,
				functions: 100,
				branches: 100,
				statements: 100,
				perFile: true,
			},
		},
	},
});
