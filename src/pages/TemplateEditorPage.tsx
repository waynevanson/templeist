import { useNavigate } from "@solidjs/router";
import { type Accessor, createSignal, For, Show, untrack } from "solid-js";
import { createId } from "../domain/ids";
import { parseTags } from "../domain/tags";
import {
	addStage,
	addTemplate,
	addTemplateItem,
	createEmptyTemplate,
	moveStage,
	moveTemplateItem,
	removeStage,
	removeTemplateItem,
	renameStage,
	replaceTemplateItem,
	setTemplateProject,
	setTemplateRecurrence,
	setTemplateSequenceMode,
	updateTemplate,
	withEstimate,
} from "../domain/templates";
import type {
	ChecklistTemplate,
	RecurrenceRule,
	SequenceMode,
	TemplateItem,
} from "../domain/types";
import { formatLocalDate, parseOptionalNumber } from "../domain/validation";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

const inputClass =
	"rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-900";

interface ItemEditorProps {
	item: Accessor<TemplateItem>;
	sequenceMode: Accessor<SequenceMode>;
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
				<input
					class={`${inputClass} w-24`}
					type="number"
					min="1"
					aria-label="Item estimate"
					placeholder="Minutes"
					value={props.item().estimateMinutes ?? ""}
					onInput={(event) =>
						props.onChange(
							withEstimate(
								props.item(),
								parseOptionalNumber(event.currentTarget.value),
							),
						)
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
			<Show when={props.sequenceMode() === "dag"}>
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
			</Show>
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
	const [tagsText, setTagsText] = createSignal(
		startingTemplate.tags.join(", "),
	);
	const [saveError, setSaveError] = createSignal("");
	const [draggingItemId, setDraggingItemId] = createSignal<string | null>(null);

	const notFound = () => !isNew() && existing() === undefined;

	const dropItem = (targetStageId: string | undefined, targetIndex: number) => {
		const id = draggingItemId();
		setDraggingItemId(null);
		if (id === null) return;
		setDraft((prev) => moveTemplateItem(prev, id, targetStageId, targetIndex));
	};

	const save = (event: Event) => {
		event.preventDefault();
		const candidate: ChecklistTemplate = {
			...draft(),
			tags: parseTags(tagsText()),
		};
		const result = isNew()
			? app.apply((state) => addTemplate(state, candidate))
			: app.apply((state, ctx) => updateTemplate(state, candidate, ctx.now));
		if (result.ok) navigate(appPaths.templates());
		else setSaveError(result.error);
	};

	const itemEditor = (
		item: Accessor<TemplateItem>,
		index: number,
		stageId: Accessor<string | undefined>,
	) => (
		<ItemEditor
			item={item}
			sequenceMode={() => draft().sequenceMode}
			allItems={() => draft().items}
			onChange={(updated) =>
				setDraft((prev) => replaceTemplateItem(prev, updated))
			}
			onRemove={() => setDraft((prev) => removeTemplateItem(prev, item().id))}
			onMove={(delta) =>
				setDraft((prev) =>
					moveTemplateItem(prev, item().id, stageId(), index + delta),
				)
			}
			onDragStart={() => setDraggingItemId(item().id)}
			onDragOver={(event) => event.preventDefault()}
			onDrop={(event) => {
				event.preventDefault();
				dropItem(stageId(), index);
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
							<div class="grid gap-3 sm:grid-cols-3">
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
								<label class="block text-sm">
									Tags
									<input
										class={`${inputClass} mt-1 w-full`}
										aria-label="Template tags"
										placeholder="comma, separated"
										value={tagsText()}
										onInput={(event) => setTagsText(event.currentTarget.value)}
									/>
								</label>
								<label class="block text-sm">
									Sequencing
									<select
										class={`${inputClass} mt-1 w-full`}
										aria-label="Sequence mode"
										value={draft().sequenceMode}
										onChange={(event) =>
											setDraft((prev) =>
												setTemplateSequenceMode(
													prev,
													event.currentTarget.value as SequenceMode,
													createId,
												),
											)
										}
									>
										<option value="stages">Stages</option>
										<option value="queue">Queue</option>
										<option value="dag">DAG</option>
									</select>
								</label>
							</div>
							<div class="space-y-2">
								<label class="flex items-center gap-2 text-sm">
									<input
										type="checkbox"
										aria-label="Repeat this template"
										checked={draft().recurrence !== undefined}
										onChange={(event) =>
											setDraft((prev) =>
												setTemplateRecurrence(
													prev,
													event.currentTarget.checked
														? {
																frequency: "daily",
																startDate: formatLocalDate(new Date()),
																timeOfDay: "09:00",
															}
														: undefined,
												),
											)
										}
									/>
									Repeat this template
								</label>
								<Show when={draft().recurrence}>
									{(rule) => (
										<div class="flex flex-wrap gap-3">
											<label class="text-sm">
												Frequency
												<select
													class={`${inputClass} ml-2`}
													aria-label="Repeat frequency"
													value={rule().frequency}
													onChange={(event) =>
														setDraft((prev) =>
															setTemplateRecurrence(prev, {
																...rule(),
																frequency: event.currentTarget
																	.value as RecurrenceRule["frequency"],
															}),
														)
													}
												>
													<option value="daily">Daily</option>
													<option value="weekly">Weekly</option>
													<option value="monthly">Monthly</option>
												</select>
											</label>
											<label class="text-sm">
												Start date
												<input
													class={`${inputClass} ml-2`}
													type="date"
													aria-label="Repeat start date"
													value={rule().startDate}
													onInput={(event) =>
														setDraft((prev) =>
															setTemplateRecurrence(prev, {
																...rule(),
																startDate: event.currentTarget.value,
															}),
														)
													}
												/>
											</label>
											<label class="text-sm">
												Time
												<input
													class={`${inputClass} ml-2`}
													type="time"
													aria-label="Repeat time"
													value={rule().timeOfDay}
													onInput={(event) =>
														setDraft((prev) =>
															setTemplateRecurrence(prev, {
																...rule(),
																timeOfDay: event.currentTarget.value,
															}),
														)
													}
												/>
											</label>
										</div>
									)}
								</Show>
							</div>
						</div>

						<div class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
							<h2 class="font-semibold">Items</h2>
							<Show
								when={draft().sequenceMode === "stages"}
								fallback={
									<div class="space-y-3">
										<ul class="space-y-2">
											<For each={draft().items} keyed={false}>
												{(item, index) =>
													itemEditor(item, index, () => undefined)
												}
											</For>
										</ul>
										<button
											type="button"
											class="rounded-md border border-slate-300 px-3 py-1 text-sm dark:border-slate-600"
											onClick={() =>
												setDraft((prev) =>
													addTemplateItem(
														prev,
														{
															id: createId(),
															title: "",
															description: "",
															dependsOn: [],
														},
														undefined,
													),
												)
											}
										>
											Add item
										</button>
									</div>
								}
							>
								<div class="space-y-4">
									<For each={draft().stages} keyed={false}>
										{(stage) => (
											<fieldset class="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
												<div class="flex flex-wrap items-center gap-2">
													<input
														class={`${inputClass} flex-1`}
														aria-label="Stage name"
														value={stage().name}
														onInput={(event) =>
															setDraft((prev) =>
																renameStage(
																	prev,
																	stage().id,
																	event.currentTarget.value,
																),
															)
														}
													/>
													<button
														type="button"
														class="rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-600"
														onClick={() =>
															setDraft((prev) =>
																moveStage(prev, stage().id, -1),
															)
														}
													>
														Move stage up
													</button>
													<button
														type="button"
														class="rounded-md border border-slate-300 px-2 py-1 text-xs dark:border-slate-600"
														onClick={() =>
															setDraft((prev) => moveStage(prev, stage().id, 1))
														}
													>
														Move stage down
													</button>
													<button
														type="button"
														class="rounded-md border border-rose-300 px-2 py-1 text-xs text-rose-700 dark:border-rose-700 dark:text-rose-300"
														onClick={() =>
															setDraft((prev) => removeStage(prev, stage().id))
														}
													>
														Remove stage
													</button>
												</div>
												<ul class="space-y-2">
													<For
														each={draft().items.filter(
															(item) => item.stageId === stage().id,
														)}
														keyed={false}
													>
														{(item, index) =>
															itemEditor(item, index, () => stage().id)
														}
													</For>
												</ul>
												<button
													type="button"
													class="rounded-md border border-slate-300 px-3 py-1 text-sm dark:border-slate-600"
													onClick={() =>
														setDraft((prev) =>
															addTemplateItem(
																prev,
																{
																	id: createId(),
																	title: "",
																	description: "",
																	dependsOn: [],
																},
																stage().id,
															),
														)
													}
												>
													Add item
												</button>
											</fieldset>
										)}
									</For>
									<button
										type="button"
										class="rounded-md border border-slate-300 px-3 py-1 text-sm dark:border-slate-600"
										onClick={() =>
											setDraft((prev) =>
												addStage(prev, {
													id: createId(),
													name: `Stage ${prev.stages.length + 1}`,
												}),
											)
										}
									>
										Add stage
									</button>
								</div>
							</Show>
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
