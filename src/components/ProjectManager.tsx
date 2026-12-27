import { createSignal, For, Show } from "solid-js";
import { addProject, deleteProject, renameProject } from "../domain/projects";
import { ok } from "../domain/result";
import type { Project } from "../domain/types";
import { useAppState } from "../state/app-state";
import ConfirmDialog from "./ConfirmDialog";

export default function ProjectManager() {
	const app = useAppState();
	const [newName, setNewName] = createSignal("");
	const [error, setError] = createSignal("");
	const [editingId, setEditingId] = createSignal<string | null>(null);
	const [editName, setEditName] = createSignal("");
	const [deleteTarget, setDeleteTarget] = createSignal<Project | undefined>(
		undefined,
	);

	const create = (event: Event) => {
		event.preventDefault();
		const result = app.apply((state, ctx) =>
			addProject(state, {
				id: ctx.nextId(),
				name: newName(),
				createdAt: ctx.now,
			}),
		);
		if (result.ok) {
			setNewName("");
			setError("");
		} else {
			setError(result.error);
		}
	};

	const startEdit = (project: Project) => {
		setEditingId(project.id);
		setEditName(project.name);
	};

	const saveEdit = (projectId: string) => {
		const result = app.apply((state) =>
			renameProject(state, projectId, editName()),
		);
		if (result.ok) {
			setEditingId(null);
			setError("");
		} else {
			setError(result.error);
		}
	};

	return (
		<div class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
			<h2 class="font-semibold">Projects</h2>
			<form class="flex flex-wrap gap-2" onSubmit={create}>
				<input
					class="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900"
					aria-label="New project name"
					placeholder="New project"
					value={newName()}
					onInput={(event) => setNewName(event.currentTarget.value)}
				/>
				<button
					type="submit"
					class="rounded-md border border-slate-300 px-3 py-1 text-sm dark:border-slate-600"
				>
					Add project
				</button>
			</form>
			<Show when={error() !== ""}>
				<p role="alert" class="text-sm text-rose-600 dark:text-rose-400">
					{error()}
				</p>
			</Show>
			<ul class="space-y-2">
				<For each={app.state().projects}>
					{(project) => (
						<li class="flex flex-wrap items-center gap-2">
							<Show
								when={editingId() === project.id}
								fallback={
									<>
										<span class="text-sm">{project.name}</span>
										<button
											type="button"
											class="rounded-md border border-slate-300 px-2 py-0.5 text-xs dark:border-slate-600"
											onClick={() => startEdit(project)}
										>
											Rename
										</button>
										<button
											type="button"
											class="rounded-md border border-rose-300 px-2 py-0.5 text-xs text-rose-700 dark:border-rose-700 dark:text-rose-300"
											onClick={() => setDeleteTarget(project)}
										>
											Delete
										</button>
									</>
								}
							>
								<input
									class="rounded-md border border-slate-300 px-2 py-0.5 text-sm dark:border-slate-600 dark:bg-slate-900"
									aria-label={`Rename ${project.name}`}
									value={editName()}
									onInput={(event) => setEditName(event.currentTarget.value)}
								/>
								<button
									type="button"
									class="rounded-md border border-slate-300 px-2 py-0.5 text-xs dark:border-slate-600"
									onClick={() => saveEdit(project.id)}
								>
									Save project
								</button>
								<button
									type="button"
									class="rounded-md border border-slate-300 px-2 py-0.5 text-xs dark:border-slate-600"
									onClick={() => setEditingId(null)}
								>
									Cancel rename
								</button>
							</Show>
						</li>
					)}
				</For>
			</ul>
			<Show when={deleteTarget()}>
				{(target) => (
					<ConfirmDialog
						title="Delete project"
						message={`Delete project “${target().name}”? Tasks, templates, and runs keep their data but lose the project.`}
						confirmLabel="Delete project"
						onCancel={() => setDeleteTarget(undefined)}
						onConfirm={() => {
							app.apply((state) => ok(deleteProject(state, target().id)));
							setDeleteTarget(undefined);
						}}
					/>
				)}
			</Show>
		</div>
	);
}
