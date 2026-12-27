import { type DragOperation, Modifier } from "@dnd-kit/abstract";
import { DragDropManager, Draggable, Droppable, Feedback } from "@dnd-kit/dom";
import { createSignal, For, onCleanup, onSettled, Show } from "solid-js";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import StatusButtonGroup from "./StatusButtonGroup";

class VerticalAxisModifier extends Modifier<DragDropManager> {
	apply(operation: DragOperation): { x: number; y: number } {
		return { x: 0, y: operation.transform.y };
	}
}

export type JoinMode = "left" | "right";

export interface JoinSelection {
	mode: JoinMode;
	taskId: string;
}

export interface TaskListProps {
	tasks: Task[];
	allTasks: Task[];
	onStatusChange: (taskId: string, status: TaskStatus) => void;
	onReorder: (taskId: string, targetId: string) => void;
	joinSelection: JoinSelection | null;
	onToggleJoin: (mode: JoinMode, taskId: string) => void;
	onJoinClick: (taskId: string) => void;
}

interface TaskRowProps {
	task: Task;
	allTasks: Task[];
	manager: DragDropManager;
	onStatusChange: (taskId: string, status: TaskStatus) => void;
	joinSelection: JoinSelection | null;
	onToggleJoin: (mode: JoinMode, taskId: string) => void;
	onJoinClick: (taskId: string) => void;
	offset: number;
	hidden: boolean;
	animated: boolean;
}

const JOIN_BUTTON_ACTIVE_CLASS =
	"inline-flex items-center justify-center bg-indigo-600 px-3 py-3 text-xs text-white transition-colors hover:bg-indigo-700 active:bg-indigo-800 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:focus-visible:ring-sky-300";
const JOIN_BUTTON_CLASS =
	"inline-flex items-center justify-center px-3 py-3 text-xs transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:hover:bg-slate-800 dark:active:bg-slate-700 dark:focus-visible:ring-sky-300";

function TaskRow(props: TaskRowProps) {
	let rowEl: HTMLLIElement | undefined;
	let handleEl: HTMLButtonElement | undefined;

	const joinSourceId = () => props.joinSelection?.taskId ?? null;
	const isJoinSource = () => joinSourceId() === props.task.id;
	const isLeftJoinSource = () =>
		isJoinSource() && props.joinSelection!.mode === "left";
	const isRightJoinSource = () =>
		isJoinSource() && props.joinSelection!.mode === "right";
	const canJoin = () => props.joinSelection !== null && !isJoinSource();
	const leftJoinCount = () => props.task.dependsOn.length;
	const rightJoinCount = () =>
		props.allTasks.filter((task) => task.dependsOn.includes(props.task.id))
			.length;
	const isJoinSelected = () => {
		const selection = props.joinSelection;
		if (!selection || selection.taskId === props.task.id) return false;
		if (selection.mode === "right") {
			return props.task.dependsOn.includes(selection.taskId);
		}
		const source = props.allTasks.find((task) => task.id === selection.taskId);
		return source?.dependsOn.includes(props.task.id) ?? false;
	};

	const handleCardClick = (event: MouseEvent) => {
		if (!canJoin()) return;
		if ((event.target as Element).closest("button, a")) return;
		props.onJoinClick(props.task.id);
	};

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
			class="-mt-px first:mt-0"
		>
			<div
				class={`border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
					props.animated ? "transition-transform duration-150" : ""
				} ${props.hidden ? "invisible" : ""} ${
					isJoinSource() ? "ring-2 ring-inset ring-indigo-500" : ""
				} ${
					canJoin()
						? "cursor-pointer transition-colors hover:bg-slate-50 active:bg-slate-100 dark:hover:bg-slate-800 dark:active:bg-slate-700"
						: ""
				} ${isJoinSelected() ? "ring-2 ring-inset ring-sky-400" : ""}`}
				style={
					props.offset === 0
						? undefined
						: { transform: `translateY(${props.offset}px)` }
				}
				onClick={handleCardClick}
			>
				<div class="flex min-h-12 flex-wrap items-stretch justify-between">
					<div class="flex flex-1 items-stretch">
						<button
							type="button"
							ref={(element) => {
								handleEl = element;
							}}
							class="inline-flex cursor-grab select-none items-center justify-center border-0 bg-transparent px-3 py-3 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:active:bg-slate-700 dark:focus-visible:ring-sky-300"
							aria-label={`Drag ${props.task.title}`}
							title="Drag to reorder"
						>
							⠿
						</button>
						<Show
							when={canJoin()}
							fallback={
								<a
									class="flex flex-1 items-center border-l border-slate-300 px-3 py-3 font-medium transition-colors hover:bg-slate-100 hover:text-slate-950 active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white dark:active:bg-slate-700 dark:focus-visible:ring-sky-300"
									href={appPaths.task(props.task.id)}
								>
									{props.task.title}
								</a>
							}
						>
							<button
								type="button"
								class="flex flex-1 cursor-pointer items-center border-y-0 border-r-0 border-l border-slate-300 bg-transparent px-3 py-3 text-left font-medium transition-colors hover:bg-slate-100 hover:text-slate-950 active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white dark:active:bg-slate-700 dark:focus-visible:ring-sky-300"
								aria-pressed={isJoinSelected() ? "true" : "false"}
								onClick={() => props.onJoinClick(props.task.id)}
							>
								{props.task.title}
							</button>
						</Show>
					</div>
					<div class="flex flex-wrap items-stretch">
						<div
							role="group"
							aria-label="Join mode"
							class="inline-flex divide-x divide-slate-300 overflow-hidden border-l border-slate-300 dark:divide-slate-600 dark:border-slate-600"
						>
							<span
								class="inline-flex w-10 shrink-0 items-center justify-center whitespace-nowrap px-1 py-3 text-xs tabular-nums text-slate-500"
								title="Left joins"
							>
								{leftJoinCount()}
							</span>
							<button
								type="button"
								class={
									isLeftJoinSource()
										? JOIN_BUTTON_ACTIVE_CLASS
										: JOIN_BUTTON_CLASS
								}
								aria-label={`Left join ${props.task.title}`}
								aria-pressed={isLeftJoinSource() ? "true" : "false"}
								title="Left join"
								onClick={() => props.onToggleJoin("left", props.task.id)}
							>
								<svg
									class="h-3 w-5"
									viewBox="0 0 20 12"
									fill="none"
									aria-hidden="true"
								>
									<circle cx="2" cy="6" r="1.5" fill="currentColor" />
									<path
										d="M9.5 6h9M15 3l3.5 3-3.5 3"
										stroke="currentColor"
										stroke-width="1.5"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
								</svg>
							</button>
							<button
								type="button"
								class={
									isRightJoinSource()
										? JOIN_BUTTON_ACTIVE_CLASS
										: JOIN_BUTTON_CLASS
								}
								aria-label={`Right join ${props.task.title}`}
								aria-pressed={isRightJoinSource() ? "true" : "false"}
								title="Right join"
								onClick={() => props.onToggleJoin("right", props.task.id)}
							>
								<svg
									class="h-3 w-5"
									viewBox="0 0 20 12"
									fill="none"
									aria-hidden="true"
								>
									<path
										d="M1.5 6h9M7 3l3.5 3-3.5 3"
										stroke="currentColor"
										stroke-width="1.5"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
									<circle cx="18" cy="6" r="1.5" fill="currentColor" />
								</svg>
							</button>
							<span
								class="inline-flex w-10 shrink-0 items-center justify-center whitespace-nowrap px-1 py-3 text-xs tabular-nums text-slate-500"
								title="Right joins"
							>
								{rightJoinCount()}
							</span>
						</div>
						<div class="flex border-l border-slate-300 dark:border-slate-600">
							<StatusButtonGroup
								task={props.task}
								allTasks={props.allTasks}
								onStatusChange={(status) =>
									props.onStatusChange(props.task.id, status)
								}
							/>
						</div>
					</div>
				</div>
			</div>
		</li>
	);
}

interface DragPreview {
	sourceId: string;
	sourceIndex: number;
	targetIndex: number;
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
	let listEl: HTMLUListElement | undefined;
	const [dragPreview, setDragPreview] = createSignal<DragPreview | null>(null);

	const indexOfTask = (taskId: string) =>
		props.tasks.findIndex((task) => task.id === taskId);

	const rowOffset = (index: number): number => {
		const preview = dragPreview();
		if (!preview) return 0;
		const { sourceIndex, targetIndex } = preview;
		if (sourceIndex < targetIndex) {
			const sourceRow = listEl!.children[sourceIndex] as HTMLElement;
			const nextRow = listEl!.children[sourceIndex + 1] as HTMLElement;
			const distance = nextRow.offsetTop - sourceRow.offsetTop;
			return index > sourceIndex && index <= targetIndex ? -distance : 0;
		}
		if (sourceIndex > targetIndex) {
			const sourceRow = listEl!.children[sourceIndex] as HTMLElement;
			const previousRow = listEl!.children[sourceIndex - 1] as HTMLElement;
			const distance =
				sourceRow.offsetHeight +
				(sourceRow.offsetTop -
					previousRow.offsetTop -
					previousRow.offsetHeight);
			return index >= targetIndex && index < sourceIndex ? distance : 0;
		}
		return 0;
	};

	const stopDragStart = manager.monitor.addEventListener(
		"dragstart",
		(event) => {
			const source = event.operation.source!;
			overlay.replaceChildren(source.element!.cloneNode(true));
			const sourceIndex = indexOfTask(String(source.id));
			setDragPreview({
				sourceId: String(source.id),
				sourceIndex,
				targetIndex: sourceIndex,
			});
		},
	);
	const stopDragOver = manager.monitor.addEventListener("dragover", (event) => {
		const { source, target } = event.operation;
		const sourceId = String(source!.id);
		const sourceIndex = indexOfTask(sourceId);
		setDragPreview({
			sourceId,
			sourceIndex,
			targetIndex: target ? indexOfTask(String(target.id)) : sourceIndex,
		});
	});
	const stopDragEnd = manager.monitor.addEventListener("dragend", (event) => {
		setDragPreview(null);
		if (event.canceled) return;
		const { source, target } = event.operation;
		if (target && source!.id !== target.id) {
			props.onReorder(String(source!.id), String(target.id));
		}
	});
	onCleanup(() => {
		stopDragStart();
		stopDragOver();
		stopDragEnd();
		manager.destroy();
		overlay.remove();
	});

	return (
		<ul
			ref={(element) => {
				listEl = element;
			}}
			class="flex flex-col"
		>
			<For each={props.tasks}>
				{(task, index) => (
					<TaskRow
						task={task}
						allTasks={props.allTasks}
						manager={manager}
						onStatusChange={props.onStatusChange}
						joinSelection={props.joinSelection}
						onToggleJoin={props.onToggleJoin}
						onJoinClick={props.onJoinClick}
						offset={rowOffset(index())}
						hidden={dragPreview()?.sourceId === task.id}
						animated={dragPreview() !== null}
					/>
				)}
			</For>
		</ul>
	);
}
