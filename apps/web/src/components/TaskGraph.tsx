import {
	DragDropManager,
	Draggable,
	Droppable,
	PointerSensor,
} from "@dnd-kit/dom";
import { createMemo, For, onCleanup, onSettled, Show } from "solid-js";
import { type GraphNode, layoutTaskGraph } from "../domain/graph";
import { requiredDependencyCount } from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";
import { pointerCollisionDetection, reorderOnDragEnd } from "./drag";
import EditableTaskTitle from "./EditableTaskTitle";
import StatusCheckbox from "./StatusCheckbox";

const GRID_SIZE = 16;
const NODE_WIDTH = 224;
const NODE_HEIGHT = 48;
const COLUMN_GAP = 64;
const PADDING = 32;

export interface TaskGraphProps {
	tasks: Task[];
	onStatusChange: (taskId: string, status: TaskStatus) => void;
	onReorder: (taskId: string, targetId: string) => void;
	onTitleChange: (taskId: string, title: string) => void;
}

interface GraphNodeProps {
	node: GraphNode;
	allTasks: Task[];
	manager: DragDropManager;
	left: number;
	top: number;
	onStatusChange: (taskId: string, status: TaskStatus) => void;
	onTitleChange: (taskId: string, title: string) => void;
}

function GraphNode(props: GraphNodeProps) {
	let nodeEl: HTMLDivElement | undefined;
	let handleEl: HTMLButtonElement | undefined;
	const requiredDependencies = createMemo(() =>
		requiredDependencyCount(props.allTasks, props.node.task),
	);

	onSettled(() => {
		const draggable = new Draggable(
			{ id: props.node.task.id, element: nodeEl!, handle: handleEl! },
			props.manager,
		);
		const droppable = new Droppable(
			{
				id: props.node.task.id,
				element: nodeEl!,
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
		<div
			ref={(element) => {
				nodeEl = element;
			}}
			class={[
				"absolute flex items-stretch border text-sm font-medium text-slate-900 shadow-sm transition-colors hover:z-10 hover:border-sky-400 focus-within:z-10 dark:text-slate-100 dark:hover:border-sky-500",
				{
					"border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900":
						props.node.task.status === "todo",
					"border-sky-500 bg-sky-50 duration-0 dark:border-sky-400 dark:bg-sky-950/40":
						props.node.task.status === "done",
				},
			]}
			style={{
				left: `${props.left}px`,
				top: `${props.top}px`,
				width: `${NODE_WIDTH}px`,
				height: `${NODE_HEIGHT}px`,
			}}
		>
			<button
				type="button"
				ref={(element) => {
					handleEl = element;
				}}
				class="inline-flex aspect-square h-full shrink-0 touch-none cursor-grab select-none items-center justify-center bg-transparent text-xl leading-none text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing active:bg-slate-200 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-solid focus-visible:outline-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:active:bg-slate-700 dark:focus-visible:outline-sky-300"
				aria-label={`Drag ${props.node.task.title}`}
				title="Drag to reorder"
			>
				⠿
			</button>
			<EditableTaskTitle
				title={props.node.task.title}
				done={props.node.task.status === "done"}
				requiredDependencyCount={requiredDependencies()}
				onTitleChange={(title) =>
					props.onTitleChange(props.node.task.id, title)
				}
				truncate
				class="flex min-w-0 flex-1 items-center px-3"
			/>
			<StatusCheckbox
				stretch
				task={props.node.task}
				allTasks={props.allTasks}
				onStatusChange={(status) =>
					props.onStatusChange(props.node.task.id, status)
				}
			/>
		</div>
	);
}

export default function TaskGraph(props: TaskGraphProps) {
	const manager = new DragDropManager({
		sensors: [
			PointerSensor.configure({ activationConstraints: () => undefined }),
		],
	});
	const stopDragEnd = manager.monitor.addEventListener("dragend", (event) => {
		reorderOnDragEnd(event, props.onReorder);
	});
	onCleanup(() => {
		stopDragEnd();
		manager.destroy();
	});

	const layout = createMemo(() => layoutTaskGraph(props.tasks));
	const nodesById = createMemo(
		() => new Map(layout().nodes.map((node) => [node.task.id, node])),
	);
	const nodeLeft = (column: number) =>
		PADDING + column * (NODE_WIDTH + COLUMN_GAP);
	const nodeTop = (row: number) => PADDING + row * (NODE_HEIGHT - 1);
	const width = () => {
		const columns = layout().columns;
		return (
			PADDING * 2 + columns * NODE_WIDTH + Math.max(0, columns - 1) * COLUMN_GAP
		);
	};
	const height = () => {
		const rows = layout().rows;
		return PADDING * 2 + rows * NODE_HEIGHT - Math.max(0, rows - 1);
	};
	const edgePath = (fromId: string, toId: string) => {
		const nodes = nodesById();
		const from = nodes.get(fromId)!;
		const to = nodes.get(toId)!;
		const x1 = nodeLeft(from.column) + NODE_WIDTH;
		const y1 = nodeTop(from.row) + NODE_HEIGHT / 2;
		const x2 = nodeLeft(to.column);
		const y2 = nodeTop(to.row) + NODE_HEIGHT / 2;
		const midX = x1 + (x2 - x1) / 2;
		return `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
	};

	return (
		<section aria-label="Task graph">
			<Show
				when={props.tasks.length > 0}
				fallback={<p class="text-sm text-slate-500">No tasks to graph.</p>}
			>
				<div class="overflow-auto border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
					<div
						class="relative"
						style={{ width: `${width()}px`, height: `${height()}px` }}
					>
						<svg
							class="absolute inset-0 h-full w-full"
							width={width()}
							height={height()}
							viewBox={`0 0 ${width()} ${height()}`}
							aria-hidden="true"
						>
							<defs>
								<pattern
									id="task-graph-grid"
									width={GRID_SIZE}
									height={GRID_SIZE}
									patternUnits="userSpaceOnUse"
								>
									<path
										d={`M ${GRID_SIZE} 0 H 0 V ${GRID_SIZE}`}
										fill="none"
										class="stroke-slate-200 dark:stroke-slate-800"
										stroke-width="1"
									/>
								</pattern>
								<marker
									id="task-graph-arrow"
									viewBox="0 0 8 8"
									refX="7"
									refY="4"
									markerWidth="6"
									markerHeight="6"
									orient="auto"
								>
									<path
										d="M 1 1 L 7 4 L 1 7 z"
										class="fill-slate-400 dark:fill-slate-600"
									/>
								</marker>
							</defs>
							<rect width="100%" height="100%" fill="url(#task-graph-grid)" />
							<For each={layout().edges}>
								{(edge) => (
									<path
										d={edgePath(edge.from, edge.to)}
										fill="none"
										class="stroke-slate-400 dark:stroke-slate-600"
										stroke-width="1.5"
										stroke-linecap="round"
										stroke-linejoin="round"
										marker-end="url(#task-graph-arrow)"
										data-edge={`${edge.from}->${edge.to}`}
									/>
								)}
							</For>
						</svg>
						<For each={layout().nodes}>
							{(node) => (
								<GraphNode
									node={node}
									allTasks={props.tasks}
									manager={manager}
									left={nodeLeft(node.column)}
									top={nodeTop(node.row)}
									onStatusChange={props.onStatusChange}
									onTitleChange={props.onTitleChange}
								/>
							)}
						</For>
					</div>
				</div>
			</Show>
		</section>
	);
}
