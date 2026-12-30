import {
	type CollisionDetector,
	type DragOperation,
	Modifier,
} from "@dnd-kit/abstract";
import {
	DragDropManager,
	Draggable,
	Droppable,
	Feedback,
	PointerSensor,
} from "@dnd-kit/dom";
import { createMemo, createSignal, For, onCleanup, onSettled } from "solid-js";
import { sortRanks, type TaskSort } from "../domain/sorting";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import { pointerCollisionDetection, reorderOnDragEnd } from "./drag";
import StatusCheckbox from "./StatusCheckbox";

interface BoundsModifierOptions {
	getContainer: () => HTMLElement;
	getBounds: (sourceId: string) => { top: number; bottom: number } | null;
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
		const bounds = this.options!.getBounds(String(source.id));
		const top = bounds === null ? containerRect.top : bounds.top;
		const bottom = bounds === null ? containerRect.bottom : bounds.bottom;
		const minY = top - sourceRect.top;
		const maxY = bottom - sourceRect.bottom;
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
	sort?: TaskSort;
}

interface TaskRowProps {
	task: Task;
	allTasks: Task[];
	manager: DragDropManager;
	collisionDetector: CollisionDetector;
	onStatusChange: (taskId: string, status: TaskStatus) => void;
	joinSelection: JoinSelection | null;
	onToggleJoin: (mode: JoinMode, taskId: string) => void;
	onJoinClick: (taskId: string) => void;
	onToggleJoinSelection: (mode: JoinMode, taskId: string) => void;
	selected: boolean;
	offset: number;
	hidden: boolean;
	animated: boolean;
}

const JOIN_HOLD_MS = 500;
const JOIN_BUTTON_CLASS =
	"inline-flex aspect-square h-9 w-9 items-center justify-center gap-0.5 transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:ring-sky-300";
const JOIN_SOURCE_CLASS =
	"bg-indigo-600 text-white enabled:hover:bg-indigo-700 enabled:active:bg-indigo-800";
const JOIN_TARGET_CLASS =
	"bg-sky-600 text-white enabled:hover:bg-sky-700 enabled:active:bg-sky-800";
const JOIN_BUTTON_IDLE_CLASS =
	"enabled:hover:bg-slate-100 enabled:active:bg-slate-200 dark:enabled:hover:bg-slate-800 dark:enabled:active:bg-slate-700";

function JoinArrowIcon() {
	return (
		<svg
			class="h-3 w-4 shrink-0"
			viewBox="0 0 16 12"
			fill="none"
			aria-hidden="true"
		>
			<path
				d="M1 6h13M10 2.5 14 6l-4 3.5"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
	);
}

function TaskRow(props: TaskRowProps) {
	let rowEl: HTMLLIElement | undefined;
	let handleEl: HTMLButtonElement | undefined;

	const isJoinSource = () => props.joinSelection?.taskId === props.task.id;
	const isLeftJoinSource = () =>
		isJoinSource() && props.joinSelection!.mode === "left";
	const isRightJoinSource = () =>
		isJoinSource() && props.joinSelection!.mode === "right";
	const joinModeActive = () => props.joinSelection !== null;
	const canJoin = () => joinModeActive() && !isJoinSource();
	// Targets toggle through the opposite join button: left in right join mode,
	// and right in left join mode.
	const canToggleLeftJoin = () =>
		canJoin() && props.joinSelection!.mode === "right";
	const canToggleRightJoin = () =>
		canJoin() && props.joinSelection!.mode === "left";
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
		return Boolean(source?.dependsOn.includes(props.task.id));
	};
	const isLeftJoinTarget = () => canToggleLeftJoin() && isJoinSelected();
	const isRightJoinTarget = () => canToggleRightJoin() && isJoinSelected();
	const isLeftJoinActive = () => isLeftJoinSource() || isLeftJoinTarget();
	const isRightJoinActive = () => isRightJoinSource() || isRightJoinTarget();

	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	let holdTriggered = false;
	const startHold = (mode: JoinMode) => {
		holdTriggered = false;
		if (joinModeActive()) return;
		holdTimer = setTimeout(() => {
			holdTimer = undefined;
			holdTriggered = true;
			props.onToggleJoinSelection(mode, props.task.id);
		}, JOIN_HOLD_MS);
	};
	const clearHold = () => {
		if (holdTimer !== undefined) {
			clearTimeout(holdTimer);
			holdTimer = undefined;
		}
	};
	const handleJoinClick = (mode: JoinMode) => {
		if (holdTriggered) {
			holdTriggered = false;
			return;
		}
		if (mode === "left" ? canToggleLeftJoin() : canToggleRightJoin()) {
			props.onJoinClick(props.task.id);
			return;
		}
		props.onToggleJoin(mode, props.task.id);
	};
	onCleanup(clearHold);

	onSettled(() => {
		const draggable = new Draggable(
			{ id: props.task.id, element: rowEl!, handle: handleEl! },
			props.manager,
		);
		const droppable = new Droppable(
			{
				id: props.task.id,
				element: rowEl!,
				collisionDetector: props.collisionDetector,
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
					<div class="flex flex-1 items-stretch">
						<button
							type="button"
							ref={(element) => {
								handleEl = element;
							}}
							class="inline-flex aspect-square h-9 w-9 touch-none cursor-grab select-none items-center justify-center border-0 bg-transparent text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing active:bg-slate-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:active:bg-transparent dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:active:bg-slate-700 dark:focus-visible:ring-sky-300"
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
							<button
								type="button"
								class={[
									JOIN_BUTTON_CLASS,
									{
										[JOIN_SOURCE_CLASS]: isLeftJoinSource(),
										[JOIN_TARGET_CLASS]: isLeftJoinTarget(),
										[JOIN_BUTTON_IDLE_CLASS]: !isLeftJoinActive(),
									},
								]}
								aria-label={`Left join ${props.task.title}`}
								aria-pressed={isLeftJoinActive() ? "true" : "false"}
								disabled={canJoin() && !canToggleLeftJoin()}
								title="Left join"
								onPointerDown={() => startHold("left")}
								onPointerUp={clearHold}
								onPointerLeave={clearHold}
								onPointerCancel={clearHold}
								onClick={() => handleJoinClick("left")}
							>
								<span class="text-xs leading-none tabular-nums">
									{leftJoinCount()}
								</span>
								<JoinArrowIcon />
							</button>
							<button
								type="button"
								class={[
									JOIN_BUTTON_CLASS,
									{
										[JOIN_SOURCE_CLASS]: isRightJoinSource(),
										[JOIN_TARGET_CLASS]: isRightJoinTarget(),
										[JOIN_BUTTON_IDLE_CLASS]: !isRightJoinActive(),
									},
								]}
								aria-label={`Right join ${props.task.title}`}
								aria-pressed={isRightJoinActive() ? "true" : "false"}
								disabled={canJoin() && !canToggleRightJoin()}
								title="Right join"
								onPointerDown={() => startHold("right")}
								onPointerUp={clearHold}
								onPointerLeave={clearHold}
								onPointerCancel={clearHold}
								onClick={() => handleJoinClick("right")}
							>
								<JoinArrowIcon />
								<span class="text-xs leading-none tabular-nums">
									{rightJoinCount()}
								</span>
							</button>
						</div>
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
	const sortMode = () => props.sort ?? "manual";
	const groupRanks = createMemo(() => {
		const mode = sortMode();
		return mode === "manual" ? null : sortRanks(props.allTasks, mode);
	});
	const sameSortGroup = (sourceId: string, targetId: string) => {
		const ranks = groupRanks();
		if (!ranks) return true;
		return ranks.get(sourceId) === ranks.get(targetId);
	};
	const rowCollisionDetection: CollisionDetector = (args) => {
		const sourceId = String(args.dragOperation.source!.id);
		const targetId = String(args.droppable.id);
		if (!sameSortGroup(sourceId, targetId)) return null;
		return pointerCollisionDetection(args);
	};
	const sortGroupBounds = (sourceId: string) => {
		const ranks = groupRanks();
		if (!ranks) return null;
		const sourceRank = ranks.get(sourceId)!;
		let first = -1;
		let last = -1;
		props.tasks.forEach((task, index) => {
			if (ranks.get(task.id) === sourceRank) {
				if (first < 0) first = index;
				last = index;
			}
		});
		const firstRow = listEl!.children[first] as HTMLElement;
		const lastRow = listEl!.children[last] as HTMLElement;
		return {
			top: firstRow.getBoundingClientRect().top,
			bottom: lastRow.getBoundingClientRect().bottom,
		};
	};
	const manager = new DragDropManager({
		modifiers: [
			{
				plugin: VerticalAxisModifier,
				options: {
					getContainer: () => listEl!,
					getBounds: sortGroupBounds,
				},
			},
		],
		sensors: [
			PointerSensor.configure({ activationConstraints: () => undefined }),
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
		reorderOnDragEnd(event, props.onReorder);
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
						collisionDetector={rowCollisionDetection}
						onStatusChange={props.onStatusChange}
						joinSelection={props.joinSelection}
						onToggleJoin={props.onToggleJoin}
						onJoinClick={props.onJoinClick}
						onToggleJoinSelection={props.onToggleJoinSelection}
						selected={props.selectedIds.includes(task.id)}
						offset={rowOffset(index())}
						hidden={dragPreview()?.sourceId === task.id}
						animated={dragPreview() !== null}
					/>
				)}
			</For>
		</ul>
	);
}
