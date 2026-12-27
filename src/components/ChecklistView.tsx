import { For, Show } from "solid-js";
import {
	checklistProgress,
	deriveAvailability,
	type ItemAction,
} from "../domain/checklists";
import type { Checklist, ChecklistItem, ItemStatus } from "../domain/types";

const STATUS_LABEL: Record<ItemStatus, string> = {
	todo: "To do",
	in_progress: "In progress",
	done: "Done",
	skipped: "Skipped",
};

export interface ChecklistViewProps {
	checklist: Checklist;
	onAction: (action: ItemAction) => void;
}

function ChecklistItemRow(props: {
	item: ChecklistItem;
	ready: boolean;
	onAction: (action: ItemAction) => void;
}) {
	const isTodo = () => props.item.status === "todo";
	const isActive = () => props.item.status === "in_progress";
	const canAct = () => (isTodo() ? props.ready : isActive());
	const label = () => {
		if (props.item.status === "todo") return props.ready ? "Ready" : "Locked";
		return STATUS_LABEL[props.item.status];
	};

	return (
		<li class="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<span class="font-medium">{props.item.title}</span>
					<span class="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
						{label()}
					</span>
					<Show when={props.item.estimateMinutes !== undefined}>
						<span class="ml-2 text-xs text-slate-500">
							{props.item.estimateMinutes} min
						</span>
					</Show>
				</div>
				<div class="flex gap-1">
					<button
						type="button"
						class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
						disabled={!isTodo() || !props.ready}
						onClick={() =>
							props.onAction({ type: "start", itemId: props.item.id })
						}
					>
						Start
					</button>
					<button
						type="button"
						class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
						disabled={!isActive()}
						onClick={() =>
							props.onAction({ type: "pause", itemId: props.item.id })
						}
					>
						Pause
					</button>
					<button
						type="button"
						class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
						disabled={!canAct()}
						onClick={() =>
							props.onAction({ type: "complete", itemId: props.item.id })
						}
					>
						Complete
					</button>
					<button
						type="button"
						class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
						disabled={!canAct()}
						onClick={() =>
							props.onAction({ type: "skip", itemId: props.item.id })
						}
					>
						Skip
					</button>
				</div>
			</div>
			<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
				{props.item.description}
			</p>
		</li>
	);
}

export default function ChecklistView(props: ChecklistViewProps) {
	const progress = () => checklistProgress(props.checklist);
	const availability = () => deriveAvailability(props.checklist);

	return (
		<div class="space-y-3">
			<p class="text-sm text-slate-600 dark:text-slate-300">
				{progress().resolved} / {progress().total} completed
			</p>
			<Show
				when={props.checklist.sequenceMode === "stages"}
				fallback={
					<ul class="space-y-2">
						<For each={props.checklist.items}>
							{(item) => (
								<ChecklistItemRow
									item={item}
									ready={availability()[item.id] === "ready"}
									onAction={props.onAction}
								/>
							)}
						</For>
					</ul>
				}
			>
				<div class="space-y-4">
					<For each={props.checklist.stages}>
						{(stage) => (
							<section class="space-y-2">
								<h3 class="text-sm font-semibold uppercase tracking-wide text-slate-500">
									{stage.name}
								</h3>
								<ul class="space-y-2">
									<For
										each={props.checklist.items.filter(
											(item) => item.stageId === stage.id,
										)}
									>
										{(item) => (
											<ChecklistItemRow
												item={item}
												ready={availability()[item.id] === "ready"}
												onAction={props.onAction}
											/>
										)}
									</For>
								</ul>
							</section>
						)}
					</For>
				</div>
			</Show>
		</div>
	);
}
