import { expect, test } from "vitest";
import { appPaths, withBase } from "./paths";

test("withBase joins base and path", () => {
	expect(withBase("/", "/tasks")).toBe("/tasks");
	expect(withBase("/templeist/", "/tasks")).toBe("/templeist/tasks");
	expect(withBase("/templeist", "tasks")).toBe("/templeist/tasks");
	expect(withBase("", "tasks")).toBe("/tasks");
});

test("appPaths builds base-relative routes", () => {
	expect(appPaths.home()).toBe("/");
	expect(appPaths.tasks()).toBe("/tasks");
	expect(appPaths.task("a b")).toBe("/tasks/a%20b");
	expect(appPaths.templates()).toBe("/templates");
	expect(appPaths.template("tpl-1")).toBe("/templates/tpl-1");
	expect(appPaths.runs()).toBe("/runs");
	expect(appPaths.run("run-1")).toBe("/runs/run-1");
	expect(appPaths.settings()).toBe("/settings");
});
