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
