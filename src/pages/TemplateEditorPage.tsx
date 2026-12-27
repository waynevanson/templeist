import { useNavigate } from "@solidjs/router";
import { type Accessor, createSignal, For, Show, untrack } from "solid-js";
import { createId } from "../domain/ids";
import {
	addTemplate,
	addTemplateItem,
	createEmptyTemplate,
	moveTemplateItem,
	removeTemplateItem,
	replaceTemplateItem,
	setTemplateProject,
	updateTemplate,
} from "../domain/templates";
import type { ChecklistTemplate, TemplateItem } from "../domain/types";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const inputClass =
	"rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900";

interface ItemEditorProps {
	item: Accessor<TemplateItem>;
	allItems: Accessor<TemplateItem[]>;
	onChange: (updated: TemplateItem) => void;
	onRemove: () => void;
	onMove: (delta: -1 | 1) => void;
	onDragStart: () => void;
	onDragOver: (event: DragEvent) => void;
	onDrop: (event: DragEvent) => void;
}

function ItemEditor(props: ItemEditorProps) {
	const toggleDependency = (otherId: string, checked: boolean) => {
		const current = props.item();
		const dependsOn = checked
			? [...current.dependsOn, otherId]
			: current.dependsOn.filter((id) => id !== otherId);
		props.onChange({ ...current, dependsOn });
	};

	return (
		<li
			class="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
			draggable="true"
			onDragStart={props.onDragStart}
			onDragOver={props.onDragOver}
			onDrop={props.onDrop}
		>
			<div class="flex flex-wrap items-center gap-2">
				<input
					class={`${inputClass} min-w-40 flex-1`}
					aria-label="Item title"
					placeholder="Item title"
					value={props.item().title}
					onInput={(event) =>
						props.onChange({
							...props.item(),
							title: event.currentTarget.value,
						})
					}
				/>
				<input
					class={`${inputClass} min-w-40 flex-1`}
					aria-label="Item description"
					placeholder="Description"
					value={props.item().description}
					onInput={(event) =>
						props.onChange({
							...props.item(),
							description: event.currentTarget.value,
						})
					}
				/>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-600"
					onClick={() => props.onMove(-1)}
				>
					Move up
				</button>
				<button
					type="button"
					class="rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-600"
					onClick={() => props.onMove(1)}
				>
					Move down
				</button>
				<button
					type="button"
					class="rounded-md border border-rose-300 px-2 py-1 text-xs text-rose-700 dark:border-rose-700 dark:text-rose-300"
					onClick={props.onRemove}
				>
					Remove
				</button>
			</div>
			<fieldset class="flex flex-wrap gap-3 text-xs">
				<legend class="text-slate-500">Depends on</legend>
				<For
					each={props
						.allItems()
						.filter((other) => other.id !== props.item().id)}
				>
					{(other) => (
						<label class="flex items-center gap-1">
							<input
								type="checkbox"
								checked={props.item().dependsOn.includes(other.id)}
								onChange={(event) =>
									toggleDependency(other.id, event.currentTarget.checked)
								}
							/>
							{other.title}
						</label>
					)}
				</For>
			</fieldset>
		</li>
	);
}

export default function TemplateEditorPage(props: { templateId: string }) {
	const app = useAppState();
	const navigate = useNavigate();
	const isNew = () => props.templateId === "new";
	const existing = () =>
		app.state().templates.find((template) => template.id === props.templateId);
	const initial = () => (isNew() ? undefined : existing());
	const initialTemplate = (): ChecklistTemplate =>
		initial() ?? createEmptyTemplate(new Date().toISOString(), createId);
	// The editor edits a local draft seeded once from the matching template.
	const startingTemplate = untrack(() => initialTemplate());
	const [draft, setDraft] = createSignal<ChecklistTemplate>(startingTemplate);
	const [saveError, setSaveError] = createSignal("");
	const [draggingItemId, setDraggingItemId] = createSignal<string | null>(null);

	const notFound = () => !isNew() && existing() === undefined;

	const dropItem = (targetIndex: number) => {
		const id = draggingItemId();
		setDraggingItemId(null);
		if (id === null) return;
		setDraft((prev) => moveTemplateItem(prev, id, targetIndex));
	};

	const save = (event: Event) => {
		event.preventDefault();
		const candidate = draft();
		const result = isNew()
			? app.apply((state) => addTemplate(state, candidate))
			: app.apply((state, ctx) => updateTemplate(state, candidate, ctx.now));
		if (result.ok) navigate(appPaths.templates());
		else setSaveError(result.error);
	};

	const itemEditor = (item: Accessor<TemplateItem>, index: number) => (
		<ItemEditor
			item={item}
			allItems={() => draft().items}
			onChange={(updated) =>
				setDraft((prev) => replaceTemplateItem(prev, updated))
			}
			onRemove={() => setDraft((prev) => removeTemplateItem(prev, item().id))}
			onMove={(delta) =>
				setDraft((prev) => moveTemplateItem(prev, item().id, index + delta))
			}
			onDragStart={() => setDraggingItemId(item().id)}
			onDragOver={(event) => event.preventDefault()}
			onDrop={(event) => {
				event.preventDefault();
				dropItem(index);
			}}
		/>
	);

	return (
		<Show
			when={notFound()}
			fallback={
				<section class="space-y-5">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<h1 class="text-2xl font-semibold">
							{isNew() ? "New template" : "Edit template"}
						</h1>
						<a class="text-sm underline" href={appPaths.templates()}>
							Back to templates
						</a>
					</div>

					<form class="space-y-4" onSubmit={save}>
						<div class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
							<label class="block text-sm">
								Name
								<input
									class={`${inputClass} mt-1 w-full`}
									aria-label="Template name"
									value={draft().name}
									onInput={(event) =>
										setDraft((prev) => ({
											...prev,
											name: event.currentTarget.value,
										}))
									}
								/>
							</label>
							<label class="block text-sm">
								Description
								<textarea
									class={`${inputClass} mt-1 w-full`}
									aria-label="Template description"
									value={draft().description}
									onInput={(event) =>
										setDraft((prev) => ({
											...prev,
											description: event.currentTarget.value,
										}))
									}
								/>
							</label>
							<label class="block text-sm">
								Project
								<select
									class={`${inputClass} mt-1 w-full`}
									aria-label="Template project"
									value={draft().projectId ?? ""}
									onChange={(event) =>
										setDraft((prev) =>
											setTemplateProject(prev, event.currentTarget.value),
										)
									}
								>
									<option value="">No project</option>
									<For each={app.state().projects}>
										{(project) => (
											<option value={project.id}>{project.name}</option>
										)}
									</For>
								</select>
							</label>
						</div>

						<div class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
							<h2 class="font-semibold">Items</h2>
							<ul class="space-y-2">
								<For each={draft().items} keyed={false}>
									{(item, index) => itemEditor(item, index)}
								</For>
							</ul>
							<button
								type="button"
								class="rounded-md border border-slate-300 px-3 py-1 text-sm dark:border-slate-600"
								onClick={() =>
									setDraft((prev) =>
										addTemplateItem(prev, {
											id: createId(),
											title: "",
											description: "",
											dependsOn: [],
										}),
									)
								}
							>
								Add item
							</button>
						</div>

						<div class="flex flex-wrap items-center gap-3">
							<button
								type="submit"
								class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white"
							>
								Save template
							</button>
							<a class="text-sm underline" href={appPaths.templates()}>
								Cancel
							</a>
							<Show when={saveError() !== ""}>
								<p
									role="alert"
									class="text-sm text-rose-600 dark:text-rose-400"
								>
									{saveError()}
								</p>
							</Show>
						</div>
					</form>
				</section>
			}
		>
			<section class="space-y-3">
				<h1 class="text-2xl font-semibold">Template not found</h1>
				<a class="underline" href={appPaths.templates()}>
					Back to templates
				</a>
			</section>
		</Show>
	);
}
