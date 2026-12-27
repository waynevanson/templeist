import {
	type CollisionDetector,
	CollisionPriority,
	CollisionType,
	type DragOperation,
	Modifier,
} from "@dnd-kit/abstract";
import { DragDropManager, Draggable, Droppable, Feedback } from "@dnd-kit/dom";
import { createSignal, For, onCleanup, onSettled, Show } from "solid-js";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import StatusCheckbox from "./StatusCheckbox";

const pointerCollisionDetection: CollisionDetector = ({
	dragOperation,
	droppable,
}) => {
	const shape = droppable.shape;
	if (!shape || !shape.containsPoint(dragOperation.position.current)) {
		return null;
	}
	return {
		id: droppable.id,
		priority: CollisionPriority.High,
		type: CollisionType.PointerIntersection,
		value: 1,
	};
};

interface BoundsModifierOptions {
	getContainer: () => HTMLElement;
}

class VerticalAxisModifier extends Modifier<
	DragDropManager,
	BoundsModifierOptions
> {
	apply(operation: DragOperation): { x: number; y: number } {
		const y = operation.transform.y;
		const source = operation.source as Draggable | null;
		if (!source?.element) return { x: 0, y };
		const sourceRect = source.element.getBoundingClientRect();
		const containerRect = this.options!.getContainer().getBoundingClientRect();
		const minY = containerRect.top - sourceRect.top;
		const maxY = containerRect.bottom - sourceRect.bottom;
		return {
			x: 0,
			y: Math.max(minY, Math.min(y, maxY)),
		};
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
	onToggleJoinSelection: (mode: JoinMode, taskId: string) => void;
	selectedIds: string[];
	onSelectedChange: (taskId: string, selected: boolean) => void;
}

interface TaskRowProps {
	task: Task;
	allTasks: Task[];
	manager: DragDropManager;
	onStatusChange: (taskId: string, status: TaskStatus) => void;
	joinSelection: JoinSelection | null;
	onToggleJoin: (mode: JoinMode, taskId: string) => void;
	onJoinClick: (taskId: string) => void;
	onToggleJoinSelection: (mode: JoinMode, taskId: string) => void;
	selected: boolean;
	onSelectedChange: (taskId: string, selected: boolean) => void;
	offset: number;
	hidden: boolean;
	animated: boolean;
}

const JOIN_BUTTON_CLASS =
	"inline-flex aspect-square h-9 w-9 items-center justify-center transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:ring-sky-300";
const JOIN_BUTTON_ACTIVE_CLASS =
	"bg-indigo-600 text-white enabled:hover:bg-indigo-700 enabled:active:bg-indigo-800";
const JOIN_BUTTON_IDLE_CLASS =
	"enabled:hover:bg-slate-100 enabled:active:bg-slate-200 dark:enabled:hover:bg-slate-800 dark:enabled:active:bg-slate-700";
const COUNT_CELL_CLASS =
	"inline-flex w-10 shrink-0 items-center justify-center whitespace-nowrap px-1 py-1.5 text-xs tabular-nums";
const COUNT_BUTTON_CLASS =
	"transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:hover:bg-slate-800 dark:active:bg-slate-700 dark:focus-visible:ring-sky-300";

function TaskRow(props: TaskRowProps) {
	let rowEl: HTMLLIElement | undefined;
	let handleEl: HTMLButtonElement | undefined;

	const joinSourceId = () => props.joinSelection?.taskId ?? null;
	const isJoinSource = () => joinSourceId() === props.task.id;
	const isLeftJoinSource = () =>
		isJoinSource() && props.joinSelection!.mode === "left";
	const isRightJoinSource = () =>
		isJoinSource() && props.joinSelection!.mode === "right";
	const joinModeActive = () => props.joinSelection !== null;
	const canJoin = () => joinModeActive() && !isJoinSource();
	const joinControlsDisabled = () => joinModeActive() && !isJoinSource();
	const canToggleLeftJoin = () =>
		canJoin() && props.joinSelection!.mode === "left";
	const canToggleRightJoin = () =>
		canJoin() && props.joinSelection!.mode === "right";
	const leftJoinCount = () => props.task.dependsOn.length;
	const rightJoinCount = () =>
		props.allTasks.filter((task) => task.dependsOn.includes(props.task.id))
			.length;
	const isJoinSelected = () => {
		const selection = props.joinSelection!;
		if (selection.mode === "right") {
			return props.task.dependsOn.includes(selection.taskId);
		}
		const source = props.allTasks.find((task) => task.id === selection.taskId);
		return source?.dependsOn.includes(props.task.id) ?? false;
	};

	onSettled(() => {
		const draggable = new Draggable(
			{ id: props.task.id, element: rowEl!, handle: handleEl! },
			props.manager,
		);
		const droppable = new Droppable(
			{
				id: props.task.id,
				element: rowEl!,
				collisionDetector: pointerCollisionDetection,
			},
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
				class={[
					"border border-slate-200 text-slate-900 dark:border-slate-700 dark:text-slate-100",
					{
						"transition-transform duration-150": props.animated,
						invisible: props.hidden,
						"bg-white dark:bg-slate-900": !props.selected,
						"bg-sky-50 dark:bg-sky-950/30": props.selected,
					},
				]}
				style={
					props.offset === 0
						? undefined
						: { transform: `translateY(${props.offset}px)` }
				}
			>
				<div class="flex min-h-9 flex-wrap items-stretch justify-between">
					<label
						class={[
							"flex items-center justify-center border-r border-slate-300 px-3 dark:border-slate-600",
							{
								"cursor-pointer": !joinModeActive(),
								"cursor-not-allowed": joinModeActive(),
							},
						]}
					>
						<input
							type="checkbox"
							class="h-4 w-4 cursor-pointer accent-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
							aria-label={`Select ${props.task.title}`}
							checked={props.selected}
							disabled={joinModeActive()}
							onChange={(event) =>
								props.onSelectedChange(
									props.task.id,
									event.currentTarget.checked,
								)
							}
						/>
					</label>
					<div class="flex flex-1 items-stretch">
						<button
							type="button"
							ref={(element) => {
								handleEl = element;
							}}
							class="inline-flex aspect-square h-9 w-9 cursor-grab select-none items-center justify-center border-0 bg-transparent text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:active:bg-transparent dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:active:bg-slate-700 dark:focus-visible:ring-sky-300"
							disabled={joinModeActive()}
							aria-label={`Drag ${props.task.title}`}
							title="Drag to reorder"
						>
							⠿
						</button>
						<a
							class={[
								"flex flex-1 items-center border-l border-slate-300 px-3 py-1.5 font-medium transition-colors hover:bg-slate-100 hover:text-slate-950 active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white dark:active:bg-slate-700 dark:focus-visible:ring-sky-300",
								{ "pointer-events-none opacity-40": joinModeActive() },
							]}
							aria-disabled={joinModeActive() ? "true" : "false"}
							tabindex={joinModeActive() ? -1 : undefined}
							href={appPaths.task(props.task.id)}
						>
							{props.task.title}
						</a>
					</div>
					<div class="flex flex-wrap items-stretch">
						<div
							role="group"
							aria-label="Join mode"
							class="inline-flex divide-x divide-slate-300 overflow-hidden border-l border-slate-300 dark:divide-slate-600 dark:border-slate-600"
						>
							<Show
								when={canToggleLeftJoin()}
								fallback={
									<Show
										when={joinModeActive()}
										fallback={
											<button
												type="button"
												class={[
													COUNT_CELL_CLASS,
													COUNT_BUTTON_CLASS,
													"text-slate-500",
												]}
												title="Left joins"
												aria-label={`Select left joined tasks for ${props.task.title}`}
												onClick={() =>
													props.onToggleJoinSelection("left", props.task.id)
												}
											>
												{leftJoinCount()}
											</button>
										}
									>
										<span
											class={[COUNT_CELL_CLASS, "text-slate-500"]}
											title="Left joins"
										>
											{leftJoinCount()}
										</span>
									</Show>
								}
							>
								<button
									type="button"
									class={[
										COUNT_CELL_CLASS,
										{
											[JOIN_BUTTON_ACTIVE_CLASS]: isJoinSelected(),
											[COUNT_BUTTON_CLASS]: !isJoinSelected(),
											"text-slate-500": !isJoinSelected(),
										},
									]}
									title="Left joins"
									aria-label={`Toggle left join for ${props.task.title}`}
									aria-pressed={isJoinSelected() ? "true" : "false"}
									onClick={() => props.onJoinClick(props.task.id)}
								>
									{leftJoinCount()}
								</button>
							</Show>
							<button
								type="button"
								class={[
									JOIN_BUTTON_CLASS,
									{
										[JOIN_BUTTON_ACTIVE_CLASS]: isLeftJoinSource(),
										[JOIN_BUTTON_IDLE_CLASS]: !isLeftJoinSource(),
									},
								]}
								aria-label={`Left join ${props.task.title}`}
								aria-pressed={isLeftJoinSource() ? "true" : "false"}
								disabled={joinControlsDisabled()}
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
								class={[
									JOIN_BUTTON_CLASS,
									{
										[JOIN_BUTTON_ACTIVE_CLASS]: isRightJoinSource(),
										[JOIN_BUTTON_IDLE_CLASS]: !isRightJoinSource(),
									},
								]}
								aria-label={`Right join ${props.task.title}`}
								aria-pressed={isRightJoinSource() ? "true" : "false"}
								disabled={joinControlsDisabled()}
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
							<Show
								when={canToggleRightJoin()}
								fallback={
									<Show
										when={joinModeActive()}
										fallback={
											<button
												type="button"
												class={[
													COUNT_CELL_CLASS,
													COUNT_BUTTON_CLASS,
													"text-slate-500",
												]}
												title="Right joins"
												aria-label={`Select right joined tasks for ${props.task.title}`}
												onClick={() =>
													props.onToggleJoinSelection("right", props.task.id)
												}
											>
												{rightJoinCount()}
											</button>
										}
									>
										<span
											class={[COUNT_CELL_CLASS, "text-slate-500"]}
											title="Right joins"
										>
											{rightJoinCount()}
										</span>
									</Show>
								}
							>
								<button
									type="button"
									class={[
										COUNT_CELL_CLASS,
										{
											[JOIN_BUTTON_ACTIVE_CLASS]: isJoinSelected(),
											[COUNT_BUTTON_CLASS]: !isJoinSelected(),
											"text-slate-500": !isJoinSelected(),
										},
									]}
									title="Right joins"
									aria-label={`Toggle right join for ${props.task.title}`}
									aria-pressed={isJoinSelected() ? "true" : "false"}
									onClick={() => props.onJoinClick(props.task.id)}
								>
									{rightJoinCount()}
								</button>
							</Show>
						</div>
						<div class="flex border-l border-slate-300 dark:border-slate-600">
							<StatusCheckbox
								task={props.task}
								allTasks={props.allTasks}
								disabled={joinModeActive()}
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
	let listEl: HTMLUListElement | undefined;
	const manager = new DragDropManager({
		modifiers: [
			{
				plugin: VerticalAxisModifier,
				options: { getContainer: () => listEl! },
			},
		],
	});
	const overlay = document.createElement("div");
	overlay.className = "dnd-overlay";
	overlay.setAttribute("aria-hidden", "true");
	document.body.appendChild(overlay);
	const feedback = manager.registry.plugins.get(Feedback) as Feedback;
	feedback.overlay = overlay;
	feedback.dropAnimation = null;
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
		const targetIndex = target ? indexOfTask(String(target.id)) : sourceIndex;
		setDragPreview({
			sourceId,
			sourceIndex,
			targetIndex,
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
						onToggleJoinSelection={props.onToggleJoinSelection}
						selected={props.selectedIds.includes(task.id)}
						onSelectedChange={props.onSelectedChange}
						offset={rowOffset(index())}
						hidden={dragPreview()?.sourceId === task.id}
						animated={dragPreview() !== null}
					/>
				)}
			</For>
		</ul>
	);
}
