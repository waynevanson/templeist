import { type DragOperation, Modifier } from "@dnd-kit/abstract";
import { DragDropManager, Draggable, Droppable, Feedback } from "@dnd-kit/dom";
import { For, onCleanup, onSettled } from "solid-js";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import StatusButtonGroup from "./StatusButtonGroup";

class VerticalAxisModifier extends Modifier<DragDropManager> {
	apply(operation: DragOperation): { x: number; y: number } {
		return { x: 0, y: operation.transform.y };
	}
}

export interface TaskListProps {
	tasks: Task[];
	allTasks: Task[];
	onStatusChange: (taskId: string, status: TaskStatus) => void;
	onReorder: (taskId: string, targetId: string) => void;
}

interface TaskRowProps {
	task: Task;
	allTasks: Task[];
	manager: DragDropManager;
	onStatusChange: (taskId: string, status: TaskStatus) => void;
}

function TaskRow(props: TaskRowProps) {
	let rowEl: HTMLLIElement | undefined;
	let handleEl: HTMLButtonElement | undefined;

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
				</div>
				<StatusButtonGroup
					task={props.task}
					allTasks={props.allTasks}
					onStatusChange={(status) =>
						props.onStatusChange(props.task.id, status)
					}
				/>
			</div>
		</li>
	);
}

export default function TaskList(props: TaskListProps) {
	const manager = new DragDropManager({ modifiers: [VerticalAxisModifier] });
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
						allTasks={props.allTasks}
						manager={manager}
						onStatusChange={props.onStatusChange}
					/>
				)}
			</For>
		</ul>
	);
}
