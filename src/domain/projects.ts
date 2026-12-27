import { err, ok, type Result } from "./result";
import type { AppData, Project } from "./types";
import { isNonEmptyString } from "./validation";

function clearProjectId<T extends { projectId?: string }>(
	entity: T,
	projectId: string,
): T {
	if (entity.projectId !== projectId) return entity;
	const next = { ...entity };
	delete next.projectId;
	return next;
}

export function addProject(state: AppData, project: Project): Result<AppData> {
	if (!isNonEmptyString(project.name)) return err("Project name is required.");
	const name = project.name.trim();
	if (state.projects.some((candidate) => candidate.id === project.id)) {
		return err("A project with this id already exists.");
	}
	if (
		state.projects.some(
			(candidate) => candidate.name.trim().toLowerCase() === name.toLowerCase(),
		)
	) {
		return err("A project with this name already exists.");
	}
	return ok({ ...state, projects: [...state.projects, { ...project, name }] });
}

export function renameProject(
	state: AppData,
	projectId: string,
	name: string,
): Result<AppData> {
	if (!isNonEmptyString(name)) return err("Project name is required.");
	const index = state.projects.findIndex((project) => project.id === projectId);
	if (index < 0) return err("Project not found.");
	const trimmed = name.trim();
	const duplicate = state.projects.some(
		(project) =>
			project.id !== projectId &&
			project.name.trim().toLowerCase() === trimmed.toLowerCase(),
	);
	if (duplicate) return err("A project with this name already exists.");
	const projects = [...state.projects];
	projects[index] = { ...projects[index]!, name: trimmed };
	return ok({ ...state, projects });
}

export function deleteProject(state: AppData, projectId: string): AppData {
	if (!state.projects.some((project) => project.id === projectId)) return state;
	return {
		...state,
		projects: state.projects.filter((project) => project.id !== projectId),
		templates: state.templates.map((template) =>
			clearProjectId(template, projectId),
		),
		tasks: state.tasks.map((task) => clearProjectId(task, projectId)),
		runs: state.runs.map((run) => clearProjectId(run, projectId)),
	};
}
