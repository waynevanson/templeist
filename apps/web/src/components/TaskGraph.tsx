import { createMemo, For, Show } from "solid-js";
import { layoutTaskGraph } from "../domain/graph";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";
import StatusCheckbox from "./StatusCheckbox";

const GRID_SIZE = 16;
const NODE_WIDTH = 192;
const NODE_HEIGHT = 48;
const COLUMN_GAP = 64;
const PADDING = 32;

export interface TaskGraphProps {
	tasks: Task[];
	onStatusChange: (taskId: string, status: TaskStatus) => void;
}

export default function TaskGraph(props: TaskGraphProps) {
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
								<div
									class={[
										"absolute flex items-stretch border text-sm font-medium text-slate-900 shadow-sm transition-colors hover:z-10 hover:border-sky-400 focus-within:z-10 dark:text-slate-100 dark:hover:border-sky-500",
										{
											"border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900":
												node.task.status === "todo",
											"border-sky-500 bg-sky-50 dark:border-sky-400 dark:bg-sky-950/40":
												node.task.status === "done",
										},
									]}
									style={{
										left: `${nodeLeft(node.column)}px`,
										top: `${nodeTop(node.row)}px`,
										width: `${NODE_WIDTH}px`,
										height: `${NODE_HEIGHT}px`,
									}}
								>
									<a
										href={appPaths.task(node.task.id)}
										class="flex min-w-0 flex-1 items-center px-3 transition-colors hover:bg-slate-100 hover:text-slate-950 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500 dark:hover:bg-slate-800 dark:hover:text-white dark:active:bg-slate-700 dark:focus-visible:ring-sky-300"
									>
										<span class="min-w-0 flex-1 truncate">
											{node.task.title}
										</span>
									</a>
									<StatusCheckbox
										stretch
										task={node.task}
										allTasks={props.tasks}
										onStatusChange={(status) =>
											props.onStatusChange(node.task.id, status)
										}
									/>
								</div>
							)}
						</For>
					</div>
				</div>
			</Show>
		</section>
	);
}
