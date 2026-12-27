import { DragDropManager, Draggable, Droppable, Feedback } from "@dnd-kit/dom";
import { For, onCleanup, onSettled } from "solid-js";
import {
	type Availability,
	deriveAvailability,
	type TaskActionType,
} from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";

const STATUS_LABEL: Record<TaskStatus, string> = {
	todo: "To do",
	in_progress: "In progress",
	done: "Done",
	skipped: "Skipped",
};

export interface TaskListProps {
	tasks: Task[];
	allTasks: Task[];
	onAction: (taskId: string, type: TaskActionType) => void;
	onReorder: (taskId: string, targetId: string) => void;
}

interface TaskRowProps {
	task: Task;
	availability: Record<string, Availability>;
	manager: DragDropManager;
	onAction: (taskId: string, type: TaskActionType) => void;
}

function TaskRow(props: TaskRowProps) {
	let rowEl: HTMLLIElement | undefined;
	let handleEl: HTMLButtonElement | undefined;

	const isTodo = () => props.task.status === "todo";
	const isActive = () => props.task.status === "in_progress";
	const ready = () => props.availability[props.task.id] === "ready";
	const canAct = () => (isTodo() ? ready() : isActive());
	const label = () =>
		props.task.status === "todo"
			? ready()
				? "Ready"
				: "Locked"
			: STATUS_LABEL[props.task.status];

	onSettled(() => {
		const draggable = new Draggable(
			{ id: props.task.id, element: rowEl!, handle: handleEl! },
			props.manager,
		);
		const droppable = new Droppable(
			{ id: props.task.id, element: rowEl! },
			props.manager,
		);
		return () => {
			draggable.destroy();
			droppable.destroy();
		};
	});

	return (
		<li
			ref={(element) => {
				rowEl = element;
			}}
			class="rounded-lg border border-slate-200 bg-white p-3 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
		>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<button
						type="button"
						ref={(element) => {
							handleEl = element;
						}}
						class="cursor-grab select-none border-0 bg-transparent p-0 text-slate-400"
						aria-label={`Drag ${props.task.title}`}
						title="Drag to reorder"
					>
						⠿
					</button>
					<a class="font-medium underline" href={appPaths.task(props.task.id)}>
						{props.task.title}
					</a>
					<span class="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
						{label()}
					</span>
				</div>
				<div class="flex gap-1">
					<button
						type="button"
						class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
						disabled={!isTodo() || !ready()}
						onClick={() => props.onAction(props.task.id, "start")}
					>
						Start
					</button>
					<button
						type="button"
						class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
						disabled={!canAct()}
						onClick={() => props.onAction(props.task.id, "complete")}
					>
						Complete
					</button>
					<button
						type="button"
						class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
						disabled={!canAct()}
						onClick={() => props.onAction(props.task.id, "skip")}
					>
						Skip
					</button>
				</div>
			</div>
		</li>
	);
}

export default function TaskList(props: TaskListProps) {
	const availability = () => deriveAvailability(props.allTasks);
	const manager = new DragDropManager();
	const overlay = document.createElement("div");
	overlay.className = "dnd-overlay";
	overlay.setAttribute("aria-hidden", "true");
	document.body.appendChild(overlay);
	const feedback = manager.registry.plugins.get(Feedback) as Feedback;
	feedback.overlay = overlay;
	feedback.dropAnimation = null;
	const stopDragStart = manager.monitor.addEventListener(
		"dragstart",
		(event) => {
			const source = event.operation.source!;
			overlay.replaceChildren(source.element!.cloneNode(true));
		},
	);
	const stopDragEnd = manager.monitor.addEventListener("dragend", (event) => {
		if (event.canceled) return;
		const { source, target } = event.operation;
		if (target && source!.id !== target.id) {
			props.onReorder(String(source!.id), String(target.id));
		}
	});
	onCleanup(() => {
		stopDragStart();
		stopDragEnd();
		manager.destroy();
		overlay.remove();
	});

	return (
		<ul class="space-y-2">
			<For each={props.tasks}>
				{(task) => (
					<TaskRow
						task={task}
						availability={availability()}
						manager={manager}
						onAction={props.onAction}
					/>
				)}
			</For>
		</ul>
	);
}
